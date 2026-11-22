import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {getPlatformProxy} from 'wrangler';
import {ensureMemoryReady, readSyntheticState, writeSyntheticState} from '../.test-build/memory-guard.js';

const configPath='tests/fixtures/wrangler.memory-test.toml';
const schema=readFileSync(new URL('../migrations/0001_initial.sql',import.meta.url),'utf8');
const actorA={id:'principal-synthetic-a',authorizedCaseId:'TEST-INF-A001'};
const actorB={id:'principal-synthetic-b',authorizedCaseId:'TEST-INF-B001'};
const name='TEST-STATE-001';
const envFor=(proxy)=>({FABLE_DB:proxy.env.FABLE_DB,ENABLE_SYNTHETIC_TESTS:'true'});
async function open(path){return await getPlatformProxy({configPath,persist:{path},remoteBindings:false})}
async function seed(db){
 for(const statement of schema.split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n').split(';').map(s=>s.trim()).filter(s=>s&&!s.startsWith('PRAGMA'))){
  await db.prepare(statement).run();
 }
 await db.prepare("INSERT OR IGNORE INTO cases(case_id,status) VALUES('TEST-INF-A001','synthetic'),('TEST-INF-B001','synthetic')").run();
}
async function sha256(value){
 const bytes=new TextEncoder().encode(value);
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
}
test('D1 workerd local: durable Chat A -> dispose -> fresh Chat B, integrity and isolation',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'fable-d1-e2e-'));
 let a,b;
 try{
  a=await open(dir);
  const db=a.env.FABLE_DB;
  await seed(db);
  await ensureMemoryReady(envFor(a));
  const write=await writeSyntheticState(envFor(a),actorA,'TEST-INF-A001',name,'synthetic:chat a persisted',0);
  assert.equal(write.version,1);
  const snapshot=await db.prepare("SELECT payload_json,payload_sha256,version FROM case_states WHERE case_id=? AND state_id=?").bind('TEST-INF-A001',name).first();
  assert.equal(snapshot.payload_sha256,await sha256(snapshot.payload_json));
  await a.dispose();a=undefined;
  b=await open(dir);
  const fresh=await readSyntheticState(envFor(b),actorA,'TEST-INF-A001',name);
  assert.deepEqual(fresh,{caseId:'TEST-INF-A001',stateId:name,version:1,value:'synthetic:chat a persisted'});
  const after=await b.env.FABLE_DB.prepare("SELECT payload_json,payload_sha256,version FROM case_states WHERE case_id=? AND state_id=?").bind('TEST-INF-A001',name).first();
  assert.deepEqual(after,snapshot);
  await assert.rejects(readSyntheticState(envFor(b),actorB,'TEST-INF-A001',name),/CROSS_CASE_ACCESS_DENIED/);
  await assert.rejects(readSyntheticState(envFor(b),actorA,'TEST-INF-B001',name),/CROSS_CASE_ACCESS_DENIED/);
  const audit=await b.env.FABLE_DB.prepare("SELECT action,result FROM audit_events WHERE case_id=? ORDER BY occurred_at").bind('TEST-INF-A001').all();
  assert.equal(audit.results.filter(e=>e.action==='MEMORY_CREATE').length,1);
  assert.equal(audit.results.filter(e=>e.action==='MEMORY_READ'&&e.result==='FOUND').length,1);
  console.log('D1_MEMORY_EVIDENCE',JSON.stringify({mode:'LOCAL_WORKERD',case_id:'TEST-INF-A001',version:1,sha256:snapshot.payload_sha256,bytes:new TextEncoder().encode(snapshot.payload_json).length,restarted:true,readback:true,access_cross_denied:true}));
 }finally{
  if(a)await a.dispose();
  if(b)await b.dispose();
  rmSync(dir,{recursive:true,force:true});
 }
});
test('D1 workerd local: stale revision and corrupted payload rejected, no silent disclosure',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'fable-d1-deny-'));let p;
 try{
  p=await open(dir);const db=p.env.FABLE_DB;await seed(db);
  await writeSyntheticState(envFor(p),actorA,'TEST-INF-A001',name,'synthetic:original',0);
  await assert.rejects(writeSyntheticState(envFor(p),actorA,'TEST-INF-A001',name,'synthetic:stale',0),/VERSION_CONFLICT/);
  await db.prepare('UPDATE case_states SET payload_json=? WHERE case_id=? AND state_id=?').bind('"synthetic:tampered"','TEST-INF-A001',name).run();
  await assert.rejects(readSyntheticState(envFor(p),actorA,'TEST-INF-A001',name),/MEMORY_INTEGRITY_FAILED/);
  const audit=await db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE case_id=? AND result='INTEGRITY_REJECTED'").bind('TEST-INF-A001').first();
  assert.equal(audit.n,1);
 }finally{if(p)await p.dispose();rmSync(dir,{recursive:true,force:true})}
});
test('D1 workerd local: audit insertion failure aborts entire state batch',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'fable-d1-atomic-'));let p;
 try{
  p=await open(dir);const db=p.env.FABLE_DB;await seed(db);
  await db.prepare("CREATE TRIGGER fail_audit BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT,'SYNTHETIC_AUDIT_FAILURE'); END").run();
  await assert.rejects(writeSyntheticState(envFor(p),actorA,'TEST-INF-A001',name,'synthetic:rollback',0));
  const n=await db.prepare('SELECT count(*) AS n FROM case_states').first();
  assert.equal(n.n,0);
 }finally{if(p)await p.dispose();rmSync(dir,{recursive:true,force:true})}
});
test('D1 workerd local: same-version simultaneous writers cannot both commit',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'fable-d1-race-'));let p;
 try{
  p=await open(dir);const db=p.env.FABLE_DB;await seed(db);
  const results=await Promise.allSettled([
    writeSyntheticState(envFor(p),actorA,'TEST-INF-A001',name,'synthetic:writer one',0),
    writeSyntheticState(envFor(p),actorA,'TEST-INF-A001',name,'synthetic:writer two',0)
  ]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(results.filter(x=>x.status==='rejected').length,1);
  const rows=await db.prepare("SELECT count(*) AS n FROM case_states WHERE case_id=?").bind('TEST-INF-A001').first();
  assert.equal(rows.n,1);
  const log=await db.prepare("SELECT count(*) AS n FROM audit_events WHERE action='MEMORY_CREATE' AND case_id=?").bind('TEST-INF-A001').first();
  assert.equal(log.n,1);
 }finally{if(p)await p.dispose();rmSync(dir,{recursive:true,force:true})}
});
