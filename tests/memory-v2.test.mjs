import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {getPlatformProxy} from 'wrangler';
import {save,load,loadRevision,recoverContext,searchSemantic,cosine,saveProviderEmbedding} from '../.test-build/memory-v2/service.js';
import {authorizedRequest} from '../.test-build/memory-v2/worker.js';
import {memoryScope} from '../.test-build/memory-v2/mediation.js';
// Explicit local contract fixture, never a real D06 attestation.
async function fixtureRequest(req,e,p){
 if(req.headers.has('x-fable-verification')){
  const scope=await memoryScope(req);
  if(scope){const headers=new Headers(req.headers);headers.set('x-fable-verification',JSON.stringify(scope));req=new Request(req,{headers});}
 }
 return authorizedRequest(req,e,p);
}
function fixtureDecision(x){
 const scope=JSON.parse(x.token);const now=Date.now()/1000;
 return Response.json({status:'PASS',...Object.fromEntries(Object.entries(x).filter(([k])=>k!=='token')),memory_authorization:{...scope,issued_at:now-1,expires_at:now+30}});
}

const principal={sub:'verified-sub-001'};
const second={sub:'verified-sub-002'};
const secret='LOCAL_TEST_SECRET_NOT_FOR_PRODUCTION_0123456789';
const command={case_id:'TEST-CASE-0001',state_id:'TEST-STATE-0001',operation_id:'TEST-OP-000010',expected_revision:0,value:'synthetic:persistent one'};
const proxy=path=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path},remoteBindings:false});
const env=p=>({DB:p.env.DB,RECEIPT_SECRET:secret,MEMORY_V2_TEST_ONLY:'true',D06_BRIDGE_TOKEN:'LOCAL_ONLY_D06_TRANSPORT_FIXTURE_0123456789'});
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
  const absent=await fixtureRequest(new Request(url,{headers:{'x-fable-verification':'synthetic-token'}}),env(p),principal);
  assert.equal(absent.status,403);
  const noToken=await fixtureRequest(new Request(url),{...env(p),D06_VERIFIER:{fetch:async()=>{throw Error('SHOULD_NOT_RUN')}}},principal);
  assert.equal(noToken.status,403);
  const valid=await fixtureRequest(new Request(url,{headers:{'x-fable-verification':'synthetic-token'}}),{...env(p),D06_VERIFIER:{fetch:async r=>{
   const x=await r.json();
   return fixtureDecision(x);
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
  const e={...env(p),D06_VERIFIER:{fetch:async r=>{const x=await r.json();return fixtureDecision(x);}}};
  const url='https://test.invalid/v2/memory?case_id='+command.case_id+'&state_id='+command.state_id+'&revision=1';
  const req=u=>new Request(u,{headers:{'x-fable-verification':'synthetic-token'}});
  const ok=await fixtureRequest(req(url),e,principal);
  assert.equal(ok.status,200);assert.equal((await ok.json()).value,command.value);
  assert.equal((await fixtureRequest(req(url),e,second)).status,403);
  assert.equal((await fixtureRequest(req(url+'&revision=2'),e,principal)).status,400);
  assert.equal((await fixtureRequest(req(url),env(p),principal)).status,403);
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
  const e={...env(p),D06_VERIFIER:{fetch:async r=>{const x=await r.json();return fixtureDecision(x);}}};
  const req=()=>new Request('https://test.invalid/v2/memory',{method:'POST',headers:{'content-type':'application/json','x-fable-verification':'synthetic-token'},body:JSON.stringify({action:'semantic_search',case_id:command.case_id,model:'fixture-v1',vector:[1,0],limit:1})});
  const response=await fixtureRequest(req(),e,principal);assert.equal(response.status,200);assert.equal((await response.json()).records[0].score,1);
  assert.equal((await fixtureRequest(req(),e,second)).status,403);
  assert.equal((await fixtureRequest(req(),env(p),principal)).status,403);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});

test('real embedding adapter fails closed without binding and denies access before inference',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-embedding-guard-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  const e={...env(p),D06_VERIFIER:{fetch:async r=>{const x=await r.json();return fixtureDecision(x);}}};
  const req=()=>new Request('https://test.invalid/v2/memory',{method:'POST',headers:{'content-type':'application/json','x-fable-verification':'synthetic-token'},body:JSON.stringify({action:'semantic_text_search',case_id:command.case_id,text:'synthetic:medical research',limit:1})});
  const missing=await fixtureRequest(req(),e,principal);assert.equal(missing.status,503);assert.equal((await missing.json()).error,'EMBEDDING_PROVIDER_UNAVAILABLE');
  let calls=0;const guarded={...e,AI:{run:async()=>{calls++;throw Error('must not invoke')}}};
  assert.equal((await fixtureRequest(req(),guarded,second)).status,403);
  assert.equal((await fixtureRequest(req(),{...guarded,D06_VERIFIER:undefined},principal)).status,403);
  assert.equal(calls,0);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});

const provHash=value=>createHash('sha256').update(value).digest('hex');
const provVector=()=>Array.from({length:384},(_,i)=>i===0?1:0);
const provModel='bge-small-en-v1.5';
const provValue=x=>'synthetic:embedding:'+JSON.stringify(x);
const provBody=value=>JSON.parse(value.slice('synthetic:embedding:'.length));
const provD06={fetch:async r=>{const x=await r.json();return fixtureDecision(x);}};
const provRequest=body=>new Request('https://test.invalid/v2/memory',{method:'POST',headers:{'content-type':'application/json','x-fable-verification':'synthetic-token'},body:JSON.stringify(body)});
test('PROV-01/05/07: external model claims never become provider observations; one canonical write path',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-provenance-external-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  const vector=provVector(),state_id='TEST-SEM-EXT1',raw=provValue({model:provModel,vector,provenance:{provenance_type:'PROVIDER_OBSERVED'}});
  const cmd={...command,state_id,value:raw};
  const saved=await save(env(p),principal,cmd);
  const record=await load(env(p),principal,command.case_id,state_id);
  const payload=provBody(record.value);
  assert.equal(record.provenance_type,'EXTERNAL_UNVERIFIED');
  assert.equal(payload.provenance.provider_id,null);
  assert.equal(payload.provenance.input_sha256,provHash(raw));
  assert.equal(payload.provenance.vector_sha256,provHash(JSON.stringify(vector)));
  assert.equal((await save(env(p),principal,cmd)).replayed,true);
  await assert.rejects(save(env(p),principal,{...cmd,value:provValue({model:provModel,vector,extra:'changed'})}),/OPERATION_CONFLICT/);
  const forged={...payload,provenance:{...payload.provenance,provenance_type:'PROVIDER_OBSERVED',provider_id:'cloudflare-workers-ai',observed_at:new Date().toISOString()}};
  const attempt={...cmd,operation_id:'TEST-OP-FORGED-001',expected_revision:1,value:provValue(forged)};
  await assert.rejects(save(env(p),principal,attempt),/UNTRUSTED_PROVENANCE/);
  const http=await fixtureRequest(provRequest(attempt),{...env(p),D06_VERIFIER:provD06},principal);
  assert.equal(http.status,400);
  const rawSearch=await fixtureRequest(provRequest({action:'semantic_search',case_id:command.case_id,model:provModel,vector,limit:10}),{...env(p),D06_VERIFIER:provD06},principal);
  const hits=await rawSearch.json();assert.equal(hits.query_provenance,'EXTERNAL_UNVERIFIED');
  assert.equal(hits.records[0].provenance_type,'EXTERNAL_UNVERIFIED');
  assert.equal((await searchSemantic(env(p),principal,command.case_id,vector,provModel,10,'PROVIDER_OBSERVED')).length,0);
  assert.equal((await p.env.DB.prepare('SELECT count(*) AS n FROM operations').first()).n,1);
  assert.deepEqual((await load(env(p),principal,command.case_id,state_id)).receipt,saved.receipt);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});
test('PROV-03 LOCAL ONLY / PROV-06: explicit host fixture, input/vector binding, replay and trusted search separation',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-provenance-fixture-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  let calls=0;const vector=provVector();
  const e={...env(p),D06_VERIFIER:provD06,EMBEDDING_FIXTURE_ONLY:'true',AI:{run:async(model,input)=>{
   calls++;assert.equal(model,'@cf/baai/bge-small-en-v1.5');assert.deepEqual(input.text,['medical research']);return {data:[vector]};
  }}};
  const body={action:'semantic_embed',case_id:command.case_id,state_id:'TEST-SEM-FIX1',operation_id:'TEST-OP-PROV-FIXTURE1',expected_revision:0,text:'synthetic:medical research'};
  const denied=await fixtureRequest(provRequest(body),e,second);assert.equal(denied.status,403);assert.equal(calls,0);
  const res=await fixtureRequest(provRequest(body),e,principal);assert.equal(res.status,200);
  const first=await res.json();
  const record=await load(e,principal,body.case_id,body.state_id),payload=provBody(record.value);
  assert.equal(record.provenance_type,'SYNTHETIC_FIXTURE');
  assert.equal(payload.provenance.provider_id,null);assert.equal(payload.provenance.model_id,provModel);
  assert.equal(payload.provenance.input_sha256,provHash('medical research'));
  assert.equal(payload.provenance.vector_sha256,provHash(JSON.stringify(vector)));
  assert.equal(record.receipt.payload_sha256,provHash(JSON.stringify(record.value)));
  assert.deepEqual(record.receipt,first.receipt);
  const replay=await fixtureRequest(provRequest(body),e,principal);assert.equal(replay.status,200);
  const replayBody=await replay.json();assert.equal(replayBody.replayed,true);assert.deepEqual(replayBody.receipt,first.receipt);assert.equal(calls,1);
  const conflict=await fixtureRequest(provRequest({...body,text:'synthetic:different'}),e,principal);assert.equal(conflict.status,409);assert.equal(calls,1);
  await save(e,principal,{...command,state_id:'TEST-SEM-EXT2',operation_id:'TEST-OP-PROV-EXT2',value:provValue({model:provModel,vector})});
  const search=await fixtureRequest(provRequest({action:'semantic_text_search',case_id:body.case_id,text:body.text,limit:10}),e,principal);
  assert.equal(search.status,200);const results=await search.json();assert.equal(results.query_provenance,'SYNTHETIC_FIXTURE');
  assert.deepEqual(results.records.map(x=>x.receipt.state_id),[body.state_id]);
  assert.equal(results.records[0].provenance_type,'SYNTHETIC_FIXTURE');
  assert.equal((await p.env.DB.prepare('SELECT count(*) AS n FROM operations').first()).n,2);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});
test('PROV-08: missing, failed and malformed provider cannot create fallback records',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-provenance-failure-'));let p;
 try{
  p=await proxy(path);await seed(p.env.DB);
  const cmd={case_id:command.case_id,state_id:'TEST-SEM-FAIL1',operation_id:'TEST-OP-PROV-FAIL1',expected_revision:0};
  await assert.rejects(saveProviderEmbedding(env(p),principal,cmd,'synthetic:medical research'),/EMBEDDING_PROVIDER_UNAVAILABLE/);
  await assert.rejects(saveProviderEmbedding({...env(p),EMBEDDING_FIXTURE_ONLY:'true',AI:{run:async()=>{throw Error('fixture failure');}}},principal,cmd,'synthetic:medical research'),/EMBEDDING_PROVIDER_UNAVAILABLE/);
  await assert.rejects(saveProviderEmbedding({...env(p),EMBEDDING_FIXTURE_ONLY:'true',AI:{run:async()=>({data:[[1,0]]})}},principal,cmd,'synthetic:medical research'),/INVALID_PROVIDER_RESPONSE/);
  let calls=0;await assert.rejects(saveProviderEmbedding({...env(p),EMBEDDING_FIXTURE_ONLY:'true',AI:{run:async()=>{calls++;throw Error('must not call');}}},second,cmd,'synthetic:medical research'),/ACCESS_DENIED/);
  assert.equal(calls,0);
  for(const table of ['heads','operations','audit'])assert.equal((await p.env.DB.prepare('SELECT count(*) AS n FROM '+table).first()).n,0);
 }finally{if(p)await p.dispose();await rm(path,{recursive:true,force:true})}
});

test('legal D06 transaction: persisted PASS and FAIL, restart, replay, ACL and rollback (synthetic transport)',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-legal-'));let a,b;
 const make=(i)=>({action:'legal_validate',case_id:command.case_id,state_id:'TEST-LEGAL-000'+i,operation_id:'TEST-OP-LEGAL-000'+i,expected_revision:0});
 const request=body=>new Request('https://test.invalid/v2/memory',{method:'POST',headers:{'content-type':'application/json','x-fable-verification':'fixture'},body:JSON.stringify(body)});
 const config=(p,outcome)=>({...env(p),D06_VERIFIER:{fetch:async r=>{
  const input=await r.json(), base=await fixtureDecision(input).json();
  return Response.json({...base,legal_decision:{outcome,envelope_sha256:'a'.repeat(64),output_sha256:'b'.repeat(64),sources_sha256:'c'.repeat(64)}});
 }}});
 try{
  a=await proxy(path);await seed(a.env.DB);
  const pass=await fixtureRequest(request(make(1)),config(a,'PASS'),principal);
  assert.equal(pass.status,200);const positive=await pass.json();assert.equal(positive.receipt.revision,1);
  const fail=await fixtureRequest(request(make(2)),config(a,'FAIL'),principal);
  assert.equal(fail.status,422);const negative=await fail.json();assert.equal(negative.receipt.revision,1);
  assert.equal((await fixtureRequest(request(make(3)),config(a,'PASS'),second)).status,403);
  await assert.rejects(save(env(a),principal,{...command,state_id:'TEST-LEGAL-0004'}),/INVALID_COMMAND/);
  await a.dispose();a=null;b=await proxy(path);
  for(const [i,expected] of [[1,positive],[2,negative]]){
   const loaded=await load(env(b),principal,command.case_id,make(i).state_id);
   assert.deepEqual(loaded.receipt,expected.receipt);
   assert.deepEqual(JSON.parse(loaded.value),{schema:'FABLE_LEGAL_DECISION_V1',...expected.legal_decision});
  }
  const replay=await fixtureRequest(request(make(1)),config(b,'PASS'),principal);
  assert.equal(replay.status,200);assert.equal((await replay.json()).replayed,true);
  assert.equal((await fixtureRequest(request(make(1)),config(b,'FAIL'),principal)).status,409);
  const race=await Promise.all([fixtureRequest(request(make(3)),config(b,'PASS'),principal),fixtureRequest(request({...make(3),operation_id:'TEST-OP-LEGAL-RACE'}),config(b,'PASS'),principal)]);
  assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);
  await b.env.DB.prepare("CREATE TRIGGER block_legal_audit BEFORE INSERT ON audit WHEN NEW.action='WRITE' BEGIN SELECT RAISE(ABORT,'AUDIT_BLOCKED'); END").run();
  const blocked=await fixtureRequest(request(make(4)),config(b,'PASS'),principal);
  assert.ok(blocked.status>=400);assert.equal((await b.env.DB.prepare('SELECT COUNT(*) AS n FROM operations').first()).n,3);
  console.log('LEGAL_PERSISTENCE_LOCAL_EVIDENCE',JSON.stringify({positive:positive.receipt.payload_sha256,negative:negative.receipt.payload_sha256,restart:true,replay:true,concurrency:true,rollback:true,transport:'SYNTHETIC'}));
 }finally{if(a)await a.dispose();if(b)await b.dispose();await rm(path,{recursive:true,force:true})}
});


test('AGENT canonical checkpoint: D06 mediated local D1 write, restart, read and isolation',async()=>{
 const {checkpointCommand,recoverCheckpoint}=await import('../.test-build/memory-v2/agent-checkpoint.js');
 const task={case_id:command.case_id,task_id:'TEST-TASK-0001',domains:['SUMARIOS'],max_attempts:2};
 const cmd=await checkpointCommand(task,['PASS','RETRY'],'TEST-OP-AGENT-0001',0);
 const path=await mkdtemp(join(tmpdir(),'fable-agent-restart-'));let a,b;
 const guarded=p=>({...env(p),D06_VERIFIER:{fetch:async r=>fixtureDecision(await r.json())}});
 const post=()=>new Request('https://test.invalid/v2/memory',{method:'POST',headers:{'content-type':'application/json','x-fable-verification':'fixture'},body:JSON.stringify(cmd)});
 const get=()=>new Request('https://test.invalid/v2/memory?case_id='+cmd.case_id+'&state_id='+cmd.state_id,{headers:{'x-fable-verification':'fixture'}});
 try{
  a=await proxy(path);await seed(a.env.DB);
  assert.equal((await fixtureRequest(post(),env(a),principal)).status,403);
  assert.equal((await fixtureRequest(post(),guarded(a),second)).status,403);
  const write=await fixtureRequest(post(),guarded(a),principal);assert.equal(write.status,200);
  const written=await write.json();assert.equal(written.receipt.revision,1);
  await a.dispose();a=null;b=await proxy(path);
  assert.equal((await fixtureRequest(get(),env(b),principal)).status,403);
  assert.equal((await fixtureRequest(get(),guarded(b),second)).status,403);
  const read=await fixtureRequest(get(),guarded(b),principal);assert.equal(read.status,200);
  const record=await read.json();assert.deepEqual(record.receipt,written.receipt);
  const recovered=await recoverCheckpoint(task,record.value);assert.equal(recovered.phase,'ANALYZE');assert.equal(recovered.attempts,1);assert.equal(recovered.execution_authorized,false);
  const replay=await fixtureRequest(post(),guarded(b),principal);assert.equal(replay.status,200);assert.equal((await replay.json()).replayed,true);
 }finally{if(a)await a.dispose();if(b)await b.dispose();await rm(path,{recursive:true,force:true})}
});
