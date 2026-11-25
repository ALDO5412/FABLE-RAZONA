import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {getPlatformProxy} from 'wrangler';
import {syntheticMemory} from '../.test-build/synthetic-memory.js';
import {save,load,loadRevision} from '../.test-build/memory-v2/service.js';
const caseId='TEST-CASE-PARITY',stateId='TEST-STATE-PARITY',p={sub:'parity-owner'};
const open=path=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path},remoteBindings:false});
const env=x=>({DB:x.env.DB,RECEIPT_SECRET:'SYNTHETIC_PARITY_SECRET_0000000000000000',MEMORY_V2_TEST_ONLY:'true'});
const legacyEnv=x=>({FABLE_DB:x.env.DB,ENABLE_SYNTHETIC_TESTS:'true'});
const url='https://test.invalid/api/tests/synthetic-memory';
const post=(x,v,n)=>syntheticMemory(new Request(url,{method:'POST',body:JSON.stringify({case_id:caseId,state_id:stateId,value:v,expected_version:n})}),legacyEnv(x));
const get=x=>syntheticMemory(new Request(url+'?case_id='+caseId+'&state_id='+stateId),legacyEnv(x));
test('historical and canonical persistence: same values, revisions, stale-write rejection and restart',async()=>{
 const root=await mkdtemp(join(tmpdir(),'fable-parity-'));let a,b;
 try{
  a=await open(join(root,'legacy'));b=await open(join(root,'canonical'));
  // Minimal historical storage contract for the actual historical handler; not a production migration.
  await a.env.DB.prepare('CREATE TABLE cases(case_id TEXT PRIMARY KEY,status TEXT)').run();
  await a.env.DB.prepare("CREATE TABLE case_states(case_id TEXT,state_id TEXT,version INTEGER,payload_json TEXT,payload_sha256 TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(case_id,state_id))").run();
  const sql=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(x=>!x.trimStart().startsWith('--')).join('\n');
  for(const statement of sql.split(/;\s*\n/).map(x=>x.trim()).filter(Boolean))await b.env.DB.prepare(statement.replace(/;$/,'')).run();
  for(const x of [a,b])await x.env.DB.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(caseId).run();
  await b.env.DB.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(caseId,p.sub).run();
  const cmd=(n,v)=>({case_id:caseId,state_id:stateId,operation_id:'TEST-OP-PARITY-000'+n,expected_revision:n,value:v});
  for(const [n,v] of ['synthetic:first','synthetic:second'].entries()){
   const old=await post(a,v,n);assert.equal(old.status,200);
   const next=await save(env(b),p,cmd(n,v));
   assert.equal((await old.json()).version,next.receipt.revision);
   assert.equal((await (await get(a)).json()).value,(await load(env(b),p,caseId,stateId)).value);
  }
  assert.equal((await post(a,'synthetic:stale',0)).status,409);
  await assert.rejects(save(env(b),p,{...cmd(0,'synthetic:stale'),operation_id:'TEST-OP-PARITY-STALE'}),/REVISION_CONFLICT/);
  await a.dispose();a=null;await b.dispose();b=null;
  a=await open(join(root,'legacy'));b=await open(join(root,'canonical'));
  assert.equal((await (await get(a)).json()).value,(await load(env(b),p,caseId,stateId)).value);
  assert.equal((await loadRevision(env(b),p,caseId,stateId,1)).value,'synthetic:first');
  await assert.rejects(load(env(b),{sub:'other'},caseId,stateId),/ACCESS_DENIED/);
  assert.equal((await syntheticMemory(new Request(url),{})).status,503);
 }finally{if(a)await a.dispose();if(b)await b.dispose();await rm(root,{recursive:true,force:true})}
});

test('historical identifier compatibility: underscores and 60-character suffix',async()=>{
 const root=await mkdtemp(join(tmpdir(),'fable-parity-id-'));let b;
 try{
  b=await open(root);
  const sql=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(x=>!x.trimStart().startsWith('--')).join('\n');
  for(const statement of sql.split(/;\s*\n/).map(x=>x.trim()).filter(Boolean))await b.env.DB.prepare(statement.replace(/;$/,'')).run();
  const id='TEST-'+('A_'.repeat(30));
  await b.env.DB.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(id).run();
  await b.env.DB.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(id,p.sub).run();
  await save(env(b),p,{case_id:id,state_id:id,operation_id:'TEST-OP-COMPAT-0001',expected_revision:0,value:'synthetic:compatibility'});
  assert.equal((await load(env(b),p,id,id)).value,'synthetic:compatibility');
  const audit=await b.env.DB.prepare('SELECT action,outcome FROM audit WHERE case_id=? ORDER BY action').bind(id).all();
  assert.deepEqual(audit.results,[{action:'READ',outcome:'OK'},{action:'WRITE',outcome:'OK'}]);
  await assert.rejects(b.env.DB.prepare('DELETE FROM audit WHERE case_id=?').bind(id).run(),/IMMUTABLE_AUDIT/);
 }finally{if(b)await b.dispose();await rm(root,{recursive:true,force:true})}
});

test('canonical audit compatibility projection preserves historical field contract',async()=>{
 const root=await mkdtemp(join(tmpdir(),'fable-audit-contract-'));let a,b;
 try{
  a=await open(join(root,'old'));b=await open(join(root,'new'));
  for(const [x,file] of [[a,'migrations/0001_initial.sql'],[b,'src/memory-v2/schema.sql']]){
   const sql=(await readFile(file,'utf8')).split('\n').filter(x=>!x.trimStart().startsWith('--')).join('\n');
   for(const statement of sql.split(/;\s*\n/).map(x=>x.trim()).filter(Boolean))await x.env.DB.prepare(statement.replace(/;$/,'')).run();
   await x.env.DB.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(caseId).run();
  }
  const fields=['TEST-AUDIT-0001',caseId,'WRITE',p.sub,'2026-01-01T00:00:00.000Z','OK','{"version":1}'];
  await a.env.DB.prepare('INSERT INTO audit_events(event_id,case_id,action,actor_sub,occurred_at,result,metadata_json) VALUES(?,?,?,?,?,?,?)').bind(...fields).run();
  await b.env.DB.prepare('INSERT INTO audit(audit_id,case_id,action,principal_sub,created_at,outcome,metadata_json) VALUES(?,?,?,?,?,?,?)').bind(...fields).run();
  assert.deepEqual(await a.env.DB.prepare('SELECT * FROM audit_events').first(),await b.env.DB.prepare('SELECT * FROM audit_events_compat').first());
  const global=['TEST-AUDIT-0002',null,'SYSTEM',p.sub,'2026-01-01T00:00:01.000Z','OK','{"scope":"global"}'];
  await a.env.DB.prepare('INSERT INTO audit_events(event_id,case_id,action,actor_sub,occurred_at,result,metadata_json) VALUES(?,?,?,?,?,?,?)').bind(...global).run();
  await b.env.DB.prepare('INSERT INTO audit(audit_id,case_id,action,principal_sub,created_at,outcome,metadata_json) VALUES(?,?,?,?,?,?,?)').bind(...global).run();
  assert.deepEqual((await a.env.DB.prepare('SELECT * FROM audit_events ORDER BY event_id').all()).results,(await b.env.DB.prepare('SELECT * FROM audit_events_compat ORDER BY event_id').all()).results);
  await assert.rejects(b.env.DB.prepare("UPDATE audit SET metadata_json='{}'").run(),/IMMUTABLE_AUDIT/);
 }finally{if(a)await a.dispose();if(b)await b.dispose();await rm(root,{recursive:true,force:true})}
});

test('historical triggers and canonical atomic audit agree on insert update and rejected stale write',async()=>{
 const root=await mkdtemp(join(tmpdir(),'fable-trigger-parity-'));let a,b;
 try{
  a=await open(join(root,'old'));b=await open(join(root,'new'));
  for(const [x,file] of [[a,'migrations/0001_initial.sql'],[a,'migrations/0002_synthetic_audit_triggers.sql'],[b,'src/memory-v2/schema.sql']]){
   const sql=(await readFile(file,'utf8')).split('\n').filter(x=>!x.trimStart().startsWith('--')).join('\n');
   const statements=file.includes('0002_')?sql.split(/END;\s*/).filter(x=>x.trim()).map(x=>x+'END;'):sql.split(/;\s*\n/).map(x=>x.trim()).filter(Boolean);
   for(const statement of statements)await x.env.DB.prepare(statement.replace(/;$/,'')).run();
  }
  for(const x of [a,b])await x.env.DB.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(caseId).run();
  await b.env.DB.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(caseId,p.sub).run();
  for(const [n,v] of ['synthetic:first','synthetic:second'].entries()){
   assert.equal((await post(a,v,n)).status,200);
   await save(env(b),p,{case_id:caseId,state_id:stateId,operation_id:'TEST-OP-TRIGGER-000'+n,expected_revision:n,value:v});
  }
  assert.equal((await post(a,'synthetic:stale',0)).status,409);
  await assert.rejects(save(env(b),p,{case_id:caseId,state_id:stateId,operation_id:'TEST-OP-TRIGGER-STALE',expected_revision:0,value:'synthetic:stale'}),/REVISION_CONFLICT/);
  const old=(await a.env.DB.prepare('SELECT action,result,metadata_json FROM audit_events').all()).results.map(r=>({action:r.action,result:r.result, ...JSON.parse(r.metadata_json)})).sort((a,b)=>a.version-b.version);
  const next=(await b.env.DB.prepare("SELECT outcome,metadata_json FROM audit WHERE action='WRITE'").all()).results.map(r=>{const m=JSON.parse(r.metadata_json);return {action:m.legacy_action,result:r.outcome==='OK'?'SUCCESS':r.outcome,state_id:m.state_id,version:m.version}}).sort((a,b)=>a.version-b.version);
  assert.equal(old.length,2);assert.deepEqual(next,old);
 }finally{if(a)await a.dispose();if(b)await b.dispose();await rm(root,{recursive:true,force:true})}
});
