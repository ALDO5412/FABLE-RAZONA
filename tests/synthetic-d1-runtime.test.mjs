import {build} from "esbuild";
import {openAtRest} from "../src/at-rest.js";
// Local workerd/D1 SQLite only. This never contacts Cloudflare or authenticates a user.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import miniflare from 'miniflare';
const {Miniflare,convertV4MiniflareOptions}=miniflare;
const source=(await build({entryPoints:["src/synthetic-memory.ts"],bundle:true,write:false,format:"esm",platform:"browser",target:"es2022"})).outputFiles[0].text;
const cid='TEST-FABLE-001',sid='TEST-STATE-001';
function open(root,master="11".repeat(32)){return new Miniflare(convertV4MiniflareOptions({
 modules:true,compatibilityDate:'2026-10-01',cf:false,resourcePersistencePath:root,
 script:source+'\nexport default {fetch:(request,env)=>syntheticMemory(request,env,"TEST-AUTHENTICATED-SUBJECT")};',
 bindings:{ENCRYPTION_MASTER_KEY:master,ENABLE_SYNTHETIC_TESTS:'true'},d1Databases:{FABLE_DB:'local-test-db'},
 outboundService:async()=>{throw Error('External network forbidden');}
}));}
let operationCounter=0;
async function request(mf,value,version=0,operation_id=`TEST-OP-${String(++operationCounter).padStart(12,"0")}`){return mf.dispatchFetch('https://synthetic.invalid/api/tests/synthetic-memory',{
 method:'POST',body:JSON.stringify({case_id:cid,state_id:sid,value,expected_version:version,operation_id})});}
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
  assert.ok(!(await db2.prepare('SELECT DISTINCT actor_sub FROM audit_events').first()).actor_sub.includes('TEST-AUTHENTICATED-SUBJECT'));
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
  assert.equal((await request(mf,'synthetic:must-rollback',1)).status,503);
  const row=await db.prepare('SELECT version,payload_json FROM case_states').first();
  assert.equal(row.version,1);assert.equal(await openAtRest(row.payload_json,"11".repeat(32),"D1:state:"+cid+":"+sid+":1"),"synthetic:original");
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit_events').first()).n,1);
 }finally{await mf.dispose();await rm(root,{recursive:true,force:true});}
});


test('durable operations replay original receipt after lost response and runtime replacement',async()=>{
 const root=await mkdtemp(join(tmpdir(),'fable-idempotent-'));let mf=open(root);
 try{
  let db=await mf.getD1Database('FABLE_DB');
  for(const name of (await readdir(new URL('../migrations/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort())await db.exec((await readFile(new URL('../migrations/'+name,import.meta.url),'utf8')).replace(/--[^\n]*/g,'').replace(/\n/g,' '));
  await db.prepare('INSERT INTO cases(case_id) VALUES(?)').bind(cid).run();
  const op='TEST-DURABLE-OPERATION-001';
  const responses=await Promise.all([request(mf,'synthetic:once',0,op),request(mf,'synthetic:once',0,op)]);
  assert.deepEqual(responses.map(r=>r.status),[200,200]);
  const original=await responses[0].text();assert.equal(await responses[1].text(),original);
  assert.equal((await request(mf,'synthetic:different',0,op)).status,409);
  assert.equal((await request(mf,'synthetic:next',1,'TEST-DURABLE-OPERATION-002')).status,200);
  // Response is deliberately discarded after successful commit, then runtime replaced.
  await request(mf,'synthetic:third',2,'TEST-DURABLE-OPERATION-003');
  await mf.dispose();mf=open(root);db=await mf.getD1Database('FABLE_DB');
  assert.equal(await (await request(mf,'synthetic:once',0,op)).text(),original);
  assert.equal((await request(mf,'synthetic:third',2,'TEST-DURABLE-OPERATION-003')).status,200);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit_events').first()).n,3);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM synthetic_operations').first()).n,3);
  const events=await db.prepare('SELECT actor_sub,metadata_json FROM audit_events').all();
  for(const e of events.results){assert.equal(await openAtRest(e.actor_sub,"11".repeat(32),"D1:actor:"+JSON.parse(e.metadata_json).operation_id),'TEST-AUTHENTICATED-SUBJECT');assert.match(JSON.parse(e.metadata_json).operation_id,/^TEST-DURABLE-/);}

  assert.equal((await read(mf)).status,200);
  for(const sql of ["INSERT OR REPLACE INTO case_states SELECT * FROM case_states",'DELETE FROM case_states',"INSERT INTO case_states(case_id,state_id,version,payload_json,payload_sha256) VALUES('TEST-FABLE-001','TEST-FRACTION',1.5,'null','x')"])
   await assert.rejects(db.prepare(sql).run());
  await assert.rejects(db.prepare("UPDATE synthetic_operations SET result_json='{}'").run(),/IMMUTABLE_OPERATION/);
  await assert.rejects(db.prepare('INSERT OR REPLACE INTO synthetic_operations SELECT * FROM synthetic_operations').run(),/IMMUTABLE_OPERATION/);
  for(const sql of ['UPDATE audit_events SET result=\'OTHER\'','DELETE FROM audit_events','INSERT OR REPLACE INTO audit_events SELECT * FROM audit_events'])await assert.rejects(db.prepare(sql).run(),/IMMUTABLE_AUDIT/);
  await db.exec("CREATE TRIGGER fail_receipt_audit BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT,'INJECTED_AUDIT_FAILURE'); END;");
  assert.equal((await request(mf,'synthetic:rollback',3,'TEST-DURABLE-OPERATION-004')).status,503);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM synthetic_operations').first()).n,3);


  assert.equal((await db.prepare('SELECT version FROM case_states').first()).version,3);
  await db.exec('DROP TRIGGER fail_receipt_audit');
  assert.equal((await request(mf,'synthetic:rollback',3,'TEST-DURABLE-OPERATION-004')).status,200);
 }finally{await mf.dispose();await rm(root,{recursive:true,force:true});}
});

test("D1 encrypted storage rejects SQL injection and wrong master without mutation",async()=>{
 const root=await mkdtemp(join(tmpdir(),"fable-encrypted-"));let mf=open(root);
 try{
  let db=await mf.getD1Database("FABLE_DB");
  for(const name of (await readdir("migrations")).filter(x=>x.endsWith(".sql")).sort())
   await db.exec((await readFile("migrations/"+name,"utf8")).replace(/--[^\n]*/g,"").replace(/\n/g," "));
  await db.prepare("INSERT INTO cases(case_id) VALUES(?)").bind(cid).run();
  assert.equal((await request(mf,"synthetic:private",0,"TEST-ENCRYPTED-OPERATION")).status,200);
  const row=await db.prepare("SELECT * FROM synthetic_operations").first();
  assert.ok(!row.payload_json.includes("synthetic:private"));
  assert.ok(!row.result_json.includes("TEST-AUTHENTICATED-SUBJECT"));
  assert.ok(!row.actor_sub.includes("TEST-AUTHENTICATED-SUBJECT"));
  for(const injection of ["' OR 1=1 --","TEST-X'; DROP TABLE cases;--","TEST-X UNION SELECT * FROM cases","TEST-X\u0000"]){
   const response=await mf.dispatchFetch("https://synthetic.invalid/api/tests/synthetic-memory?"+new URLSearchParams({case_id:injection,state_id:sid}));
   assert.equal(response.status,400);
  }
  assert.equal((await db.prepare("SELECT COUNT(*) n FROM synthetic_operations").first()).n,1);
  await mf.dispose();mf=open(root,"22".repeat(32));db=await mf.getD1Database("FABLE_DB");
  assert.equal((await read(mf)).status,403);
  assert.equal((await request(mf,"synthetic:wrongkey",1)).status,403);
  assert.equal((await db.prepare("SELECT COUNT(*) n FROM synthetic_operations").first()).n,1);
 }finally{await mf.dispose();await rm(root,{recursive:true,force:true});}
});
