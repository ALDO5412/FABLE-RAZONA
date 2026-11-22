import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import miniflare from 'miniflare';
const {Miniflare,convertV4MiniflareOptions}=miniflare;
import {ensureMemoryReady,readSyntheticState,writeSyntheticState} from '../.test-build/memory-guard.js';

const actorA={id:'synthetic-principal-A',authorizedCaseId:'TEST-INF-A001'};
const actorB={id:'synthetic-principal-B',authorizedCaseId:'TEST-INF-B001'};
const state='TEST-STATE-001';
const sourceSql='migrations/0001_initial.sql';
const migration=(await readFile(sourceSql,'utf8')).split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n');
async function open(root){
 const mf=new Miniflare(convertV4MiniflareOptions({
  modules:true,script:'export default {fetch(){return Response.json({synthetic:true})}}',
  compatibilityDate:'2026-10-01',d1Databases:{FABLE_DB:'synthetic-memory-e2e'},
  d1Persist:root
 }));
 return {mf,db:await mf.getD1Database('FABLE_DB'),close:()=>mf.dispose()};
}
async function withFixture(fn){
 const root=await mkdtemp(join(tmpdir(),'fable-d1-memory-'));
 let f;
 try{
  f=await open(root);
  for(const statement of migration.split(';').map(x=>x.trim()).filter(x=>x&&!x.startsWith('PRAGMA'))) await f.db.prepare(statement).run();
  await f.db.prepare("INSERT INTO cases(case_id,status) VALUES(?,?),(?,?)").bind('TEST-INF-A001','synthetic','TEST-INF-B001','synthetic').run();
  await fn({root,first:f});
 }finally{if(f)try{await f.close();}catch{};await rm(root,{recursive:true,force:true});}
}
const env=db=>({FABLE_DB:db,ENABLE_SYNTHETIC_TESTS:'true'});

test('D1 local real engine: Chat A write -> destroy runtime -> Chat B read, same persisted bytes and audit',async()=>{
 await withFixture(async({root,first})=>{
  await ensureMemoryReady(env(first.db));
  const created=await writeSyntheticState(env(first.db),actorA,'TEST-INF-A001',state,'synthetic:continuity-persisted',0);
  assert.equal(created.version,1);
  const before=await first.db.prepare('SELECT payload_json,payload_sha256 FROM case_states WHERE case_id=? AND state_id=?').bind('TEST-INF-A001',state).first();
  assert.equal(before.payload_json,JSON.stringify('synthetic:continuity-persisted'));
  await first.close();
  const second=await open(root);
  try{
   const recovered=await readSyntheticState(env(second.db),actorA,'TEST-INF-A001',state);
   assert.deepEqual(recovered,{caseId:'TEST-INF-A001',stateId:state,version:1,value:'synthetic:continuity-persisted'});
   const after=await second.db.prepare('SELECT payload_json,payload_sha256 FROM case_states WHERE case_id=? AND state_id=?').bind('TEST-INF-A001',state).first();
   assert.deepEqual(after,before);
   const events=await second.db.prepare('SELECT action,result FROM audit_events WHERE case_id=? ORDER BY occurred_at').bind('TEST-INF-A001').all();
   assert.ok(events.results.some(e=>e.action==='MEMORY_CREATE'&&e.result==='OK'));
   assert.ok(events.results.some(e=>e.action==='MEMORY_READ'&&e.result==='FOUND'));
  }finally{await second.close();}
 });
});

test('D1 local: cross-case access rejected before any case-data read, independent state persists',async()=>{
 await withFixture(async({first})=>{
  await writeSyntheticState(env(first.db),actorA,'TEST-INF-A001',state,'synthetic:alpha',0);
  await writeSyntheticState(env(first.db),actorB,'TEST-INF-B001',state,'synthetic:beta',0);
  await assert.rejects(readSyntheticState(env(first.db),actorA,'TEST-INF-B001',state),/CROSS_CASE_ACCESS_DENIED/);
  const a=await readSyntheticState(env(first.db),actorA,'TEST-INF-A001',state);
  const b=await readSyntheticState(env(first.db),actorB,'TEST-INF-B001',state);
  assert.equal(a.value,'synthetic:alpha');assert.equal(b.value,'synthetic:beta');
 });
});

test('D1 local: stale writer cannot overwrite accepted version, audit remains consistent',async()=>{
 await withFixture(async({first})=>{
  await writeSyntheticState(env(first.db),actorA,'TEST-INF-A001',state,'synthetic:revision-one',0);
  const attempts=await Promise.allSettled([
   writeSyntheticState(env(first.db),actorA,'TEST-INF-A001',state,'synthetic:revision-two',1),
   writeSyntheticState(env(first.db),actorA,'TEST-INF-A001',state,'synthetic:revision-stale',1)
  ]);
  assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(attempts.filter(x=>x.status==='rejected').length,1);
  const row=await first.db.prepare('SELECT version,payload_json FROM case_states WHERE case_id=? AND state_id=?').bind('TEST-INF-A001',state).first();
  assert.equal(row.version,2);
  const audit=await first.db.prepare("SELECT count(*) AS n FROM audit_events WHERE case_id=? AND action='MEMORY_UPDATE'").bind('TEST-INF-A001').first();
  assert.equal(audit.n,1);
 });
});

test('D1 local: corrupted payload rejected and integrity-denial audited',async()=>{
 await withFixture(async({first})=>{
  await writeSyntheticState(env(first.db),actorA,'TEST-INF-A001',state,'synthetic:unaltered',0);
  await first.db.prepare('UPDATE case_states SET payload_json=? WHERE case_id=? AND state_id=?').bind(JSON.stringify('synthetic:tampered'),'TEST-INF-A001',state).run();
  await assert.rejects(readSyntheticState(env(first.db),actorA,'TEST-INF-A001',state),/MEMORY_INTEGRITY_FAILED/);
  const denial=await first.db.prepare("SELECT count(*) AS n FROM audit_events WHERE case_id=? AND result='INTEGRITY_REJECTED'").bind('TEST-INF-A001').first();
  assert.equal(denial.n,1);
 });
});

test('D1 local: audit-trigger failure must roll back case state and reject acknowledgement',async()=>{
 await withFixture(async({first})=>{
  await first.db.prepare("CREATE TRIGGER fail_memory_audit BEFORE INSERT ON audit_events WHEN NEW.action='MEMORY_CREATE' BEGIN SELECT RAISE(ABORT, 'synthetic audit rejection'); END").run();
  await assert.rejects(writeSyntheticState(env(first.db),actorA,'TEST-INF-A001',state,'synthetic:no-unlogged-state',0));
  const row=await first.db.prepare('SELECT count(*) AS n FROM case_states WHERE case_id=? AND state_id=?').bind('TEST-INF-A001',state).first();
  assert.equal(row.n,0,'no unlogged state may persist if audit insertion fails');
 });
});
