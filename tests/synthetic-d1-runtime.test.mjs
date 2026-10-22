// Local workerd/D1 SQLite only. This never contacts Cloudflare or authenticates a user.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import miniflare from 'miniflare';
const {Miniflare,convertV4MiniflareOptions}=miniflare;
const source=await readFile(new URL('../.test-build/synthetic-memory.js',import.meta.url),'utf8');
const cid='TEST-FABLE-001',sid='TEST-STATE-001';
function open(root){return new Miniflare(convertV4MiniflareOptions({
 modules:true,compatibilityDate:'2026-10-01',cf:false,resourcePersistencePath:root,
 script:source+'\nexport default {fetch:syntheticMemory};',
 bindings:{ENABLE_SYNTHETIC_TESTS:'true'},d1Databases:{FABLE_DB:'local-test-db'},
 outboundService:async()=>{throw Error('External network forbidden');}
}));}
async function request(mf,value,version=0){return mf.dispatchFetch('https://synthetic.invalid/api/tests/synthetic-memory',{
 method:'POST',body:JSON.stringify({case_id:cid,state_id:sid,value,expected_version:version})});}
const read=mf=>mf.dispatchFetch(`https://synthetic.invalid/api/tests/synthetic-memory?case_id=${cid}&state_id=${sid}`);
test('local SQLite survives runtime replacement, rejects stale writer and records one atomic event',async()=>{
 const root=await mkdtemp(join(tmpdir(),'fable-synthetic-'));let mf=open(root);
 try{
  const db=await mf.getD1Database('FABLE_DB');
  for(const name of (await readdir(new URL('../migrations/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort()){
   const sql=(await readFile(new URL('../migrations/'+name,import.meta.url),'utf8')).replace(/--[^\n]*/g,'').replace(/\n/g,' ');
   await db.exec(sql);
  }
  await db.prepare("INSERT INTO cases(case_id) VALUES(?)").bind(cid).run();
  assert.equal((await request(mf,'synthetic:first')).status,200);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit_events').first()).n,1);
  await mf.dispose();mf=open(root);
  assert.equal((await (await read(mf)).json()).value,'synthetic:first');
  const writes=await Promise.all([request(mf,'synthetic:A',1),request(mf,'synthetic:B',1)]);
  assert.deepEqual(writes.map(x=>x.status).sort(),[200,409]);
  const db2=await mf.getD1Database('FABLE_DB');
  assert.equal((await db2.prepare('SELECT COUNT(*) AS n FROM audit_events').first()).n,2);
  assert.equal((await db2.prepare('SELECT DISTINCT actor_sub FROM audit_events').first()).actor_sub,'SYSTEM_TRIGGER');
  await assert.rejects(db2.prepare("UPDATE case_states SET payload_json='\"synthetic:tampered\"' WHERE case_id=?").bind(cid).run(),/STATE_REVISION_CONFLICT/);
  assert.equal((await db2.prepare('SELECT COUNT(*) AS n FROM audit_events').first()).n,2);
  assert.equal((await read(mf)).status,200);
  // A privileged writer can still corrupt content while advancing the revision;
  // the independent read checksum must detect this too.
  await db2.prepare("UPDATE case_states SET version=version+1,payload_json='\"synthetic:tampered\"' WHERE case_id=?").bind(cid).run();
  assert.equal((await read(mf)).status,409);
 }finally{await mf.dispose();await rm(root,{recursive:true,force:true});}
});
test('null, array and unsafe revisions fail closed',async()=>{
 const root=await mkdtemp(join(tmpdir(),'fable-invalid-'));const mf=open(root);
 try{
  for(const body of ['null','[]'])assert.equal((await mf.dispatchFetch('https://synthetic.invalid/',{method:'POST',body})).status,400);
  assert.equal((await request(mf,'synthetic:test',Number.MAX_SAFE_INTEGER)).status,400);
 }finally{await mf.dispose();await rm(root,{recursive:true,force:true});}
});

test('revision guard rejects identity changes and audit failure rolls back state',async()=>{
 const root=await mkdtemp(join(tmpdir(),'fable-atomic-'));const mf=open(root);
 try{
  const db=await mf.getD1Database('FABLE_DB');
  for(const name of (await readdir(new URL('../migrations/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort()){
   await db.exec((await readFile(new URL('../migrations/'+name,import.meta.url),'utf8')).replace(/--[^\n]*/g,'').replace(/\n/g,' '));
  }
  await db.prepare('INSERT INTO cases(case_id) VALUES(?)').bind(cid).run();
  await request(mf,'synthetic:original');
  for(const sql of [
   'UPDATE case_states SET version=version',
   'UPDATE case_states SET version=version+2',
   "UPDATE case_states SET version=version+1,state_id='TEST-RENAMED'",
  ])await assert.rejects(db.prepare(sql).run(),/STATE_REVISION_CONFLICT/);
  await db.exec("CREATE TRIGGER test_fail_audit BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'TEST_AUDIT_FAILURE'); END;");
  assert.equal((await request(mf,'synthetic:must-rollback',1)).status,500);
  const row=await db.prepare('SELECT version,payload_json FROM case_states').first();
  assert.equal(row.version,1);assert.equal(row.payload_json,'"synthetic:original"');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit_events').first()).n,1);
 }finally{await mf.dispose();await rm(root,{recursive:true,force:true});}
});
