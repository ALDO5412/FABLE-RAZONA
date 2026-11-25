import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {getPlatformProxy} from 'wrangler';
import {save,load,loadRevision,recoverContext,searchSemantic,cosine} from '../.test-build/memory-v2/service.js';
import {authorizedRequest} from '../.test-build/memory-v2/worker.js';

const principal={sub:'verified-sub-001'};
const second={sub:'verified-sub-002'};
const secret='LOCAL_TEST_SECRET_NOT_FOR_PRODUCTION_0123456789';
const command={case_id:'TEST-CASE-0001',state_id:'TEST-STATE-0001',operation_id:'TEST-OP-000010',expected_revision:0,value:'synthetic:persistent one'};
const proxy=path=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path},remoteBindings:false});
const env=p=>({DB:p.env.DB,RECEIPT_SECRET:secret,MEMORY_V2_TEST_ONLY:'true'});
async function seed(db){
 const sql=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(x=>!x.trimStart().startsWith('--')).join('\n');
 for(const statement of sql.split(/;\s*\n/).map(s=>s.trim()).filter(Boolean)){
  await db.prepare(statement.replace(/;$/,'')).run();
 }
 await db.prepare("INSERT INTO cases(case_id,status) VALUES('TEST-CASE-0001','synthetic'),('TEST-CASE-0002','synthetic')").run();
 await db.prepare("INSERT INTO grants(case_id,principal_sub) VALUES('TEST-CASE-0001',?),('TEST-CASE-0002',?)").bind(principal.sub,second.sub).run();
}
test('v2: restart, exact hash and idempotent receipts with one storage contract',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-v2-'));let a,b;
 try{
  a=await proxy(path);await seed(a.env.DB);
  const first=await save(env(a),principal,command);
  assert.equal(first.receipt.revision,1);assert.equal(first.replayed,false);
  const snapshot=await a.env.DB.prepare('SELECT payload_json,payload_sha256,revision FROM heads WHERE case_id=? AND state_id=?').bind(command.case_id,command.state_id).first();
  await a.dispose();a=null;
  b=await proxy(path);
  const recovered=await load(env(b),principal,command.case_id,command.state_id);
  assert.equal(recovered.value,command.value);
  assert.deepEqual(recovered.receipt,first.receipt);
  assert.deepEqual(await b.env.DB.prepare('SELECT payload_json,payload_sha256,revision FROM heads WHERE case_id=? AND state_id=?').bind(command.case_id,command.state_id).first(),snapshot);
  const replay=await save(env(b),principal,command);
  assert.equal(replay.replayed,true);assert.deepEqual(replay.receipt,first.receipt);
  const rows=await b.env.DB.prepare('SELECT count(*) AS n FROM operations').first();
  assert.equal(rows.n,1);
  console.log('MEMORY_V2_EVIDENCE',JSON.stringify({isolated:true,mode:'LOCAL_WORKERD',restart:true,version:1,sha256:first.receipt.payload_sha256,idempotent:true}));
 }finally{if(a)await a.dispose();if(b)await b.dispose();await rm(path,{recursive:true,force:true})}
});
test('v2: denies cross-case access, revision collision, payload tampering and duplicate-op mutation',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-v2-deny-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  await assert.rejects(load(env(p),second,command.case_id,command.state_id),/ACCESS_DENIED/);
  await save(env(p),principal,command);
  await assert.rejects(save(env(p),principal,{...command,value:'synthetic:changed'}),/OPERATION_CONFLICT/);
  await assert.rejects(save(env(p),principal,{...command,operation_id:'TEST-OP-000011'}),/REVISION_CONFLICT/);
  await p.env.DB.prepare('UPDATE heads SET payload_json=? WHERE case_id=?').bind('"synthetic:tampered"',command.case_id).run();
  await assert.rejects(load(env(p),principal,command.case_id,command.state_id),/MEMORY_INTEGRITY_FAILED/);
  await assert.rejects(p.env.DB.prepare("DELETE FROM operations").run(),/IMMUTABLE_OPERATIONS/);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});
test('v2: mandatory D06 denies absent verifier/token before memory access',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-v2-d06-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  const url='https://test.invalid/v2/memory?case_id=TEST-CASE-0001&state_id=TEST-STATE-0001';
  const absent=await authorizedRequest(new Request(url,{headers:{'x-fable-verification':'synthetic-token'}}),env(p),principal);
  assert.equal(absent.status,403);
  const noToken=await authorizedRequest(new Request(url),{...env(p),D06_VERIFIER:{fetch:async()=>{throw Error('SHOULD_NOT_RUN')}}},principal);
  assert.equal(noToken.status,403);
  const valid=await authorizedRequest(new Request(url,{headers:{'x-fable-verification':'synthetic-token'}}),{...env(p),D06_VERIFIER:{fetch:async r=>{
   const x=await r.json();
   return Response.json({status:'PASS',...Object.fromEntries(Object.entries(x).filter(([k])=>k!=='token'))});
  }}},principal);
  assert.equal(valid.status,404);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});
test('v2: concurrent initial writes produce at most one committed operation',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-v2-race-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  const outcomes=await Promise.allSettled([
   save(env(p),principal,command),
   save(env(p),principal,{...command,operation_id:'TEST-OP-000012',value:'synthetic:other writer'})
  ]);
  assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(outcomes.filter(x=>x.status==='rejected').length,1);
  const operations=await p.env.DB.prepare('SELECT count(*) AS n FROM operations').first();
  const audit=await p.env.DB.prepare("SELECT count(*) AS n FROM audit WHERE action='WRITE'").first();
  assert.equal(operations.n,1);assert.equal(audit.n,1);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});

test('v2: audit failure rolls back state and operation atomically',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-v2-rollback-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  await p.env.DB.prepare("CREATE TRIGGER block_audit BEFORE INSERT ON audit BEGIN SELECT RAISE(ABORT,'AUDIT_BLOCKED'); END").run();
  await assert.rejects(save(env(p),principal,command));
  const state=await p.env.DB.prepare('SELECT COUNT(*) AS n FROM heads').first();
  const ops=await p.env.DB.prepare('SELECT COUNT(*) AS n FROM operations').first();
  assert.equal(state.n,0);assert.equal(ops.n,0);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});
test('v2: default worker refuses unauthenticated requests without invoking storage',async()=>{
 const {default:worker}=await import('../.test-build/memory-v2/worker.js');
 const response=await worker.fetch(new Request('https://test.invalid/v2/memory?case_id=TEST-CASE-0001&state_id=TEST-STATE-0001'),{MEMORY_V2_TEST_ONLY:'true'});
 assert.equal(response.status,401);
});

test('v2: real case identifiers and non-synthetic content cannot be ingested',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-v2-no-real-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  await assert.rejects(save(env(p),principal,{...command,case_id:'RE-1221-2025'}),/INVALID_SCOPE/);
  await assert.rejects(save(env(p),principal,{...command,value:'Texto reservado de expediente real'}),/INVALID_COMMAND/);
  const ops=await p.env.DB.prepare('SELECT COUNT(*) AS n FROM operations').first();
  assert.equal(ops.n,0);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});

test('encrypted immutable revisions recover exact prior values and deny other principals',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-v2-history-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  await save(env(p),principal,command);
  await save(env(p),principal,{...command,operation_id:'TEST-OP-000099',expected_revision:1,value:'synthetic:second revision'});
  const old=await loadRevision(env(p),principal,command.case_id,command.state_id,1);
  assert.equal(old.value,command.value);
  assert.equal((await load(env(p),principal,command.case_id,command.state_id)).value,'synthetic:second revision');
  const rows=await p.env.DB.prepare('SELECT payload_json FROM operations').all();
  assert.equal(rows.results.length,2);
  for(const row of rows.results){assert.match(row.payload_json,/^v1:/);assert.ok(!row.payload_json.includes('synthetic:'));}
  await assert.rejects(loadRevision(env(p),second,command.case_id,command.state_id,1),/ACCESS_DENIED/);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});

test('historical HTTP reads pass through D06 and ACL, reject malformed revision',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-v2-http-history-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  await save(env(p),principal,command);
  await save(env(p),principal,{...command,operation_id:'TEST-OP-000098',expected_revision:1,value:'synthetic:next'});
  const e={...env(p),D06_VERIFIER:{fetch:async r=>{const x=await r.json();return Response.json({status:'PASS',...Object.fromEntries(Object.entries(x).filter(([k])=>k!=='token'))});}}};
  const url='https://test.invalid/v2/memory?case_id='+command.case_id+'&state_id='+command.state_id+'&revision=1';
  const req=u=>new Request(u,{headers:{'x-fable-verification':'synthetic-token'}});
  const ok=await authorizedRequest(req(url),e,principal);
  assert.equal(ok.status,200);assert.equal((await ok.json()).value,command.value);
  assert.equal((await authorizedRequest(req(url),e,second)).status,403);
  assert.equal((await authorizedRequest(req(url+'&revision=2'),e,principal)).status,400);
  assert.equal((await authorizedRequest(req(url),env(p),principal)).status,403);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});

test('unified context restores three memory categories from one encrypted history after restart',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-v3-context-'));let a,b;
 try{
  a=await proxy(path);await seed(a.env.DB);
  for(const [i,prefix] of ['SEM','EPI','OPS'].entries())await save(env(a),principal,{...command,state_id:'TEST-'+prefix+'-0001',operation_id:'TEST-OP-CONTEXT-000'+i,value:'synthetic:category '+prefix});
  await a.dispose();a=null;b=await proxy(path);
  const result=await recoverContext(env(b),principal,command.case_id);
  assert.deepEqual(result.map(r=>r.kind).sort(),['episodic','operational','semantic']);
  assert.equal(result.length,3);
  for(const view of ['memory_semantic','memory_episodic','memory_operational'])assert.equal((await b.env.DB.prepare('SELECT count(*) AS n FROM '+view).first()).n,1);
  await assert.rejects(recoverContext(env(b),second,command.case_id),/ACCESS_DENIED/);
 }finally{if(a)await a.dispose();if(b)await b.dispose();await rm(path,{recursive:true,force:true})}
});

test('semantic vectors share encrypted revisions, exact similarity and ACL',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-semantic-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  for(const [i,vector] of [[1,0],[0,1],[-1,0]].entries())await save(env(p),principal,{...command,state_id:'TEST-SEM-000'+i,operation_id:'TEST-OP-SEMANTIC-000'+i,value:'synthetic:embedding:'+JSON.stringify({model:'fixture-v1',vector})});
  const hits=await searchSemantic(env(p),principal,command.case_id,[1,0],'fixture-v1');
  assert.deepEqual(hits.map(x=>x.score),[1,0,-1]);
  assert.equal((await searchSemantic(env(p),principal,command.case_id,[1,0],'other')).length,0);
  await assert.rejects(searchSemantic(env(p),second,command.case_id,[1,0],'fixture-v1'),/ACCESS_DENIED/);
  assert.throws(()=>cosine([0,0],[1,0]),/INVALID_EMBEDDING/);
  assert.equal((await p.env.DB.prepare("SELECT count(*) AS n FROM operations WHERE payload_json LIKE 'v1:%'").first()).n,3);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});

test('semantic HTTP retrieval uses existing D06 mediation and case ACL',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-semantic-http-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  await save(env(p),principal,{...command,state_id:'TEST-SEM-0001',value:'synthetic:embedding:'+JSON.stringify({model:'fixture-v1',vector:[1,0]})});
  const e={...env(p),D06_VERIFIER:{fetch:async r=>{const x=await r.json();return Response.json({status:'PASS',...Object.fromEntries(Object.entries(x).filter(([k])=>k!=='token'))});}}};
  const req=()=>new Request('https://test.invalid/v2/memory',{method:'POST',headers:{'content-type':'application/json','x-fable-verification':'synthetic-token'},body:JSON.stringify({action:'semantic_search',case_id:command.case_id,model:'fixture-v1',vector:[1,0],limit:1})});
  const response=await authorizedRequest(req(),e,principal);assert.equal(response.status,200);assert.equal((await response.json()).records[0].score,1);
  assert.equal((await authorizedRequest(req(),e,second)).status,403);
  assert.equal((await authorizedRequest(req(),env(p),principal)).status,403);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});

test('real embedding adapter fails closed without binding and denies access before inference',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-embedding-guard-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  const e={...env(p),D06_VERIFIER:{fetch:async r=>{const x=await r.json();return Response.json({status:'PASS',...Object.fromEntries(Object.entries(x).filter(([k])=>k!=='token'))});}}};
  const req=()=>new Request('https://test.invalid/v2/memory',{method:'POST',headers:{'content-type':'application/json','x-fable-verification':'synthetic-token'},body:JSON.stringify({action:'semantic_text_search',case_id:command.case_id,text:'synthetic:medical research',limit:1})});
  const missing=await authorizedRequest(req(),e,principal);assert.equal(missing.status,503);assert.equal((await missing.json()).error,'EMBEDDING_PROVIDER_UNAVAILABLE');
  let calls=0;const guarded={...e,AI:{run:async()=>{calls++;throw Error('must not invoke')}}};
  assert.equal((await authorizedRequest(req(),guarded,second)).status,403);
  assert.equal((await authorizedRequest(req(),{...guarded,D06_VERIFIER:undefined},principal)).status,403);
  assert.equal(calls,0);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});
