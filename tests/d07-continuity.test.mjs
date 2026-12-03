import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {generateKeyPair,exportJWK,SignJWT} from 'jose';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import miniflare from 'miniflare';
import {FileMemoryGateway} from './fixtures/d07-file-store.mjs';
const {Miniflare,convertV4MiniflareOptions}=miniflare;
const origin='https://synthetic.invalid',route='/api/d07/memory';
const ref={case_id:'FABLE-TEST-D07-A-2026',state_id:'TEST-STATE-A'},file='TEST-D07-FILE-A';
const other={case_id:'FABLE-TEST-D07-B-2026',state_id:'TEST-STATE-B'};
const owner='TEST-PRINCIPAL-A',outsider='TEST-PRINCIPAL-B';
const receiptKey='synthetic-d07-receipt-key-at-least-32-bytes';
const {privateKey,publicKey}=await generateKeyPair('RS256');
const jwk={...await exportJWK(publicKey),kid:'d07-synthetic-key',alg:'RS256',use:'sig'};
const bundle=(await build({entryPoints:['src/d07-worker.ts'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'})).outputFiles[0].text;
async function auth(sub=owner){return new SignJWT({sub,email:'aldofloresp@gmail.com',iss:'https://test.cloudflareaccess.com',aud:'d07-audience',exp:Math.floor(Date.now()/1000)+300}).setProtectedHeader({alg:'RS256',kid:jwk.kid}).sign(privateKey);}
async function open(root,overrides={}){
 const storage=new FileMemoryGateway(root);
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,compatibilityDate:'2026-10-01',cf:false,script:bundle,
  bindings:{ACCESS_TEAM_DOMAIN:'test.cloudflareaccess.com',ACCESS_AUD:'d07-audience',D07_RECEIPT_KEY:receiptKey,
   D07_CASE_ACL:JSON.stringify([{...ref,file_id:file,principals:[owner]},{...other,file_id:'TEST-D07-FILE-B',principals:[outsider]}]),...overrides},
  serviceBindings:{D07_STORAGE:req=>storage.fetch(req),D06_VERIFIER:async req=>{
   const c=await req.json();return Response.json({status:c.token==='synthetic-d06-receipt'?'PASS':'FAIL',...c});
  }},
  outboundService:async req=>{assert.equal(req.url,'https://test.cloudflareaccess.com/cdn-cgi/access/certs');return Response.json({keys:[jwk]});}
 }));
 const request=async(method,data,{sub=owner,chat='Chat A',verification=true}={})=>{
  const headers={'cf-access-jwt-assertion':await auth(sub),'x-chat-id':chat};
  if(verification)headers['x-fable-verification']='synthetic-d06-receipt';
  let url=origin+route,body;
  if(method==='POST'){headers['content-type']='application/json';body=JSON.stringify(data);}
  else url+='?'+new URLSearchParams(data);
  return mf.dispatchFetch(url,{method,headers,body});
 };
 return {mf,storage,request,close:()=>mf.dispose()};
}
const write=(overrides={})=>({...ref,operation_id:'TEST-D07-OPERATION-001',expected_revision:0,expected_native_revision:null,content:{objective:'synthetic: Mediación y continuidad',pending:['synthetic: revisar fuente'],value:7},...overrides});
const read=receipt=>({...ref,operation_id:receipt.payload.operation_id,expected_revision:String(receipt.payload.logical_revision_after),native_revision:receipt.payload.native_revision_after});
async function fixture(){return mkdtemp(resolve('.test-build','d07-storage-'));}
async function save(f,input=write()){
 const response=await f.request('POST',input);const body=await response.json();assert.equal(response.status,200,JSON.stringify(body));return body.receipt;
}

test('D07 Chat A -> Worker entry -> durable storage -> fresh Chat B: SHA-256, identity, revision and receipt PASS',async()=>{
 const root=await fixture();let f=await open(root);
 try{
  const receipt=await save(f),raw=f.storage.load(file).current;
  const bytes=Buffer.from(raw.bytes_base64,'base64');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),receipt.payload.post_sha256);
  assert.equal(receipt.payload.post_sha256,receipt.payload.readback_sha256);
  assert.equal(receipt.payload.actor_sub,owner);assert.equal(receipt.payload.logical_revision_after,1);
  assert.equal(receipt.payload.native_revision_after,raw.native_revision);assert.equal(receipt.payload.status,'PASS_READBACK');
  assert.deepEqual(f.storage.load(file).receipts[receipt.payload.operation_id],receipt);
  // Destroy both the Worker and gateway instances. Only files survive into Chat B.
  await f.close();f=await open(root);
  // Chat B knows only the case/state reference, not a receipt retained from Chat A.
  const response=await f.request('GET',{...ref},{chat:'Chat B'}),body=await response.json();
  assert.equal(response.status,200,JSON.stringify(body));assert.deepEqual(body.content,write().content);
  assert.deepEqual(body.receipt,receipt);assert.equal(body.readback.sha256,receipt.payload.post_sha256);
  assert.equal(body.readback.native_revision,receipt.payload.native_revision_after);
  assert.equal(f.storage.writes,0); // A read never repairs/recreates data behind the caller's back.
  if(process.env.D07_EVIDENCE_PATH)await writeFile(process.env.D07_EVIDENCE_PATH,JSON.stringify({
   storage_kind:'LOCAL_SYNTHETIC',case_id:ref.case_id,state_id:ref.state_id,
   chat_a:{receipt,stored_snapshot:raw},chat_b:{request_reference:ref,content:body.content,receipt:body.receipt,readback:body.readback},
   worker_and_gateway_recreated:true
  },null,2)+'\n');
 }finally{await f.close();await rm(root,{recursive:true,force:true});}
});
test('D07 permissions: authenticated unauthorized identity and cross-case/state references are denied before storage',async()=>{
 const root=await fixture(),f=await open(root);
 try{
  const receipt=await save(f),calls=f.storage.calls;
  for(const [query,options] of [[read(receipt),{sub:outsider}],[{...read(receipt),case_id:other.case_id},{}],[{...read(receipt),state_id:other.state_id},{}]]){
   const response=await f.request('GET',query,options);assert.equal(response.status,403);assert.equal((await response.json()).error,'CASE_ACCESS_DENIED');
  }
  assert.equal(f.storage.calls,calls);
  assert.equal((await f.request('POST',write({operation_id:'TEST-D07-OPERATION-002'}),{sub:outsider})).status,403);
  assert.equal(f.storage.writes,1);
 }finally{await f.close();await rm(root,{recursive:true,force:true});}
});
test('D07 failed readback: corrupted stored bytes are rejected, never delivered as verified memory',async()=>{
 const root=await fixture(),f=await open(root);
 try{
  const receipt=await save(f);
  f.storage.corrupt(file,s=>{s.current.bytes_base64=Buffer.from(Buffer.from(s.current.bytes_base64,'base64').toString('utf8').replace('synthetic: Mediación','synthetic: CORRUPTED')).toString('base64');});
  const response=await f.request('GET',read(receipt)),body=await response.json();
  assert.equal(response.status,409);assert.equal(body.error,'READBACK_MISMATCH');assert.equal(body.content,undefined);
 }finally{await f.close();await rm(root,{recursive:true,force:true});}
});
test('D07 rejects forged receipt, changed native revision and stale revision references',async()=>{
 for(const mode of ['receipt','native','stale']){
  const root=await fixture(),f=await open(root);
  try{
   const receipt=await save(f);let query=read(receipt);
   if(mode==='receipt')f.storage.corrupt(file,s=>{s.receipts[receipt.payload.operation_id].payload.actor_sub=outsider;});
   if(mode==='native')f.storage.corrupt(file,s=>{s.current.native_revision+='-tampered';});
   if(mode==='stale')query.expected_revision='2';
   assert.equal((await f.request('GET',query)).status,409);
  }finally{await f.close();await rm(root,{recursive:true,force:true});}
 }
});
test('D07 conditional updates reject stale writers and preserve case/state/created_at',async()=>{
 const root=await fixture(),f=await open(root);
 try{
  const receipt=await save(f),created=JSON.parse(Buffer.from(f.storage.load(file).current.bytes_base64,'base64')).created_at;
  const update=op=>write({operation_id:op,expected_revision:1,expected_native_revision:receipt.payload.native_revision_after,content:{value:'synthetic:update'}});
  const responses=await Promise.all([f.request('POST',update('TEST-D07-CONCURRENT-001')),f.request('POST',update('TEST-D07-CONCURRENT-002'))]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  const current=JSON.parse(Buffer.from(f.storage.load(file).current.bytes_base64,'base64'));
  assert.equal(current.logical_revision,2);assert.equal(current.created_at,created);assert.equal(current.case_id,ref.case_id);assert.equal(current.state_id,ref.state_id);
  assert.equal((await f.request('GET',read(receipt))).status,409);
 }finally{await f.close();await rm(root,{recursive:true,force:true});}
});
test('D07 idempotent retry survives runtime replacement; changed operation content is rejected',async()=>{
 const root=await fixture();let f=await open(root);
 try{
  const receipt=await save(f);await f.close();f=await open(root);
  const response=await f.request('POST',write()),body=await response.json();
  assert.equal(response.status,200);assert.equal(body.replayed,true);assert.deepEqual(body.receipt,receipt);assert.equal(f.storage.writes,0);
  assert.equal((await f.request('POST',write({content:{value:'synthetic:changed'}}))).status,409);
 }finally{await f.close();await rm(root,{recursive:true,force:true});}
});
test('D07 receipt-save failure returns no PASS; retry reconciles the stored operation without rewriting',async()=>{
 const root=await fixture();let f=await open(root);
 try{
  f.storage.failReceiptOnce=true;
  const first=await f.request('POST',write());assert.equal(first.status,503);assert.equal((await first.json()).receipt,undefined);
  assert.equal(f.storage.writes,1);const native=f.storage.load(file).current.native_revision;
  await f.close();f=await open(root);
  const receipt=await save(f);assert.equal(f.storage.writes,0);assert.equal(receipt.payload.native_revision_after,native);
 }finally{await f.close();await rm(root,{recursive:true,force:true});}
});
test('D07 write readback mismatch cannot be repaired into a forged PASS on retry',async()=>{
 const root=await fixture(),f=await open(root);
 try{
  f.storage.corruptAfterWrite=true;
  assert.equal((await f.request('POST',write())).status,409);
  assert.deepEqual(f.storage.load(file).receipts,{});
  // An attacker changes the content while preserving operation metadata; the pre-write seal must reject it.
  f.storage.corrupt(file,s=>{const e=JSON.parse(Buffer.from(s.current.bytes_base64,'base64'));e.content={value:'synthetic:tampered'};s.current.bytes_base64=Buffer.from(JSON.stringify(e)).toString('base64');});
  assert.equal((await f.request('POST',write())).status,409);assert.deepEqual(f.storage.load(file).receipts,{});
 }finally{await f.close();await rm(root,{recursive:true,force:true});}
});
test('D07 inherits mandatory D06 and denies missing configuration or unavailable concurrency',async()=>{
 const root=await fixture(),f=await open(root);
 try{
  assert.equal((await f.request('POST',write(),{verification:false})).status,403);assert.equal(f.storage.calls,0);
  f.storage.capabilities.compareAndSwap=false;
  assert.equal((await f.request('POST',write())).status,503);assert.equal(f.storage.writes,0);
 }finally{await f.close();await rm(root,{recursive:true,force:true});}
 const secondRoot=await fixture(),missing=await open(secondRoot,{D07_RECEIPT_KEY:''});
 try{assert.equal((await missing.request('POST',write())).status,503);assert.equal(missing.storage.calls,0);}
 finally{await missing.close();await rm(secondRoot,{recursive:true,force:true});}
});
