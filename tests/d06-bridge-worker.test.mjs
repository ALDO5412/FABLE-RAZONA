import {createHmac} from "node:crypto";
import {canonical} from "../scripts/issue_d06.js";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import miniflare from 'miniflare';
import {pythonHost,attestation,transportKey,signingKey} from './fixtures/d06-python-host.mjs';
import {D06_POLICY_VERSION,D06_POLICY_SHA256,D06_VERIFIER_VERSION} from '../.test-build/d06-mediation.js';
const {Miniflare,convertV4MiniflareOptions}=miniflare;
const script=(await build({entryPoints:['d06-bridge-worker/src/index.ts'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'})).outputFiles[0].text;
const bridgeKey='synthetic-d06-bridge-token-at-least-32-bytes';
const context={request_sha256:'a'.repeat(64),principal_sub:'TEST-OWNER',nonce:'synthetic-test-nonce',policy_version:D06_POLICY_VERSION,policy_sha256:D06_POLICY_SHA256,verifier_version:D06_VERIFIER_VERSION};
const payload=()=>({...context,token:attestation(context)});
const rpc=(mf,input=payload(),secret=bridgeKey)=>mf.dispatchFetch('https://d06.internal/verify',{method:'POST',headers:{authorization:'Bearer '+secret},body:JSON.stringify(input)});
async function runtime(outboundService,overrides={},root){const mf=new Miniflare(convertV4MiniflareOptions({modules:true,cf:false,resourcePersistencePath:root,compatibilityDate:'2026-10-01',script,bindings:{D06_BRIDGE_TOKEN:bridgeKey,PYTHON_VERIFIER_URL:'https://verifier.synthetic.invalid/verify',PYTHON_VERIFIER_TOKEN:transportKey,...overrides},d1Databases:{D06_NONCES:"nonce-tests"},outboundService}));
 const db=await mf.getD1Database("D06_NONCES");await db.exec("CREATE TABLE IF NOT EXISTS d06_nonces(nonce_hash TEXT PRIMARY KEY,expires_at REAL NOT NULL)");return mf;}
test('D06 bridge calls the actual authenticated Python HTTP verifier and returns only bound PASS fields',async()=>{
 const host=await pythonHost();let calls=0;
 const mf=await runtime(async req=>{calls++;assert.equal(req.url,'https://verifier.synthetic.invalid/verify');assert.equal(req.headers.get('authorization'),'Bearer '+transportKey);return fetch(host.url,{method:'POST',headers:{authorization:req.headers.get('authorization'),'content-type':'application/json'},body:await req.text(),redirect:'manual'});});
 try{
  assert.equal((await fetch(host.url,{method:'POST',body:JSON.stringify(payload())})).status,401);
  const direct=await fetch(host.url,{method:'POST',headers:{authorization:'Bearer '+transportKey,'content-type':'application/json'},body:JSON.stringify(payload())});
  assert.equal(direct.status,200,await direct.text());
  const response=await rpc(mf);assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'PASS',...context});
  assert.equal((await rpc(mf,{...payload(),token:'forged'})).status,403);assert.equal(calls,2);
  assert.equal((await rpc(mf,payload(),'wrong')).status,401);assert.equal(calls,2);
 }finally{await mf.dispose();await host.close();}
});
test('D06 bridge fails closed for outage, redirects, timeout, malformed or mismatched verifier output',async()=>{
 let mode='error',calls=0;
 const mf=await runtime(async req=>{calls++;const input=await req.json();
  if(mode==='error')throw Error('synthetic offline');
  if(mode==='timeout')return new Promise(resolve=>setTimeout(()=>resolve(Response.json({status:'PASS',...input})),1800));
  if(mode==='redirect')return new Response('',{status:302,headers:{location:'https://untrusted.invalid/capture'}});
  if(mode==='bad-json')return new Response('invalid-json');
  if(mode==='http-error')return new Response('private error',{status:500});
  return Response.json({status:'PASS',...input,principal_sub:'wrong-subject',secret:'must not leak'});
 });
 try{
  for(mode of ['error','redirect','bad-json','http-error','wrong-binding','timeout']){
   const response=await rpc(mf);assert.equal(response.status,403,mode);assert.deepEqual(await response.json(),{status:'FAIL'});
  }
  assert.equal(calls,6);
  const response=await rpc(mf,{...payload(),policy_version:'old'});assert.equal(response.status,403);assert.equal(calls,6);
 }finally{await mf.dispose();}
 const unsafe=await runtime(async()=>{throw Error('must not call upstream');},{PYTHON_VERIFIER_URL:'http://verifier.synthetic.invalid/verify'});
 try{assert.equal((await rpc(unsafe)).status,503);}finally{await unsafe.dispose();}
});

test("D1 globally consumes signed nonces; altered nonce, timestamp, HMAC and hash never mutate nonce database",async()=>{
 const host=await pythonHost();
 const mf=await runtime(async req=>fetch(host.url,{method:"POST",headers:{authorization:"Bearer "+transportKey,"content-type":"application/json"},body:await req.text()}));
 try{
  const db=await mf.getD1Database("D06_NONCES");
  let attackIndex=0;
  for(const mutate of [
   t=>t.payload.attestation_nonce="forged-nonce-123456789",
   t=>t.payload.issued_at=Date.now()/1000+3600,
   t=>t.signature="0".repeat(64),
   t=>t.payload.request_sha256="f".repeat(64),
   t=>t.payload.envelope.output_sha256="0".repeat(64)
  ]){
   const input=payload(),token=JSON.parse(input.token);mutate(token);
   if(attackIndex>0)token.signature=createHmac("sha256",attackIndex===2?"synthetic-WRONG-key-at-least-32-bytes":signingKey).update(canonical(token.payload)).digest("hex");
   attackIndex++;input.token=JSON.stringify(token);
   assert.equal((await rpc(mf,input)).status,403);
   assert.equal((await db.prepare("SELECT COUNT(*) n FROM d06_nonces").first()).n,0);
  }
  const input=payload();
  const results=await Promise.all([rpc(mf,input),rpc(mf,input)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,403]);
  assert.equal((await db.prepare("SELECT COUNT(*) n FROM d06_nonces").first()).n,1);
  // A second Python process with its own SQLite would still hit this same D1 unique key.
  assert.equal((await rpc(mf,input)).status,403);
  assert.equal((await db.prepare("SELECT COUNT(*) n FROM d06_nonces").first()).n,1);
 }finally{await mf.dispose();await host.close();}
});

test("D1 replay guard survives replacement of a verifier instance accepting the same token",async()=>{
 const root=await mkdtemp(join(tmpdir(),"d06-d1-global-"));
 const upstream=async req=>Response.json({status:"PASS",...await req.json()});
 let mf=await runtime(upstream,{},root);const input=payload();
 try{
  assert.equal((await rpc(mf,input)).status,200);
  await mf.dispose();mf=await runtime(upstream,{},root);
  assert.equal((await rpc(mf,input)).status,403);
  const db=await mf.getD1Database("D06_NONCES");
  assert.equal((await db.prepare("SELECT COUNT(*) n FROM d06_nonces").first()).n,1);
 }finally{await mf.dispose();await rm(root,{recursive:true,force:true});}
});
