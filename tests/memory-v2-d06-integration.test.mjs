import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {issueD06,canonical} from '../scripts/issue_d06.js';
import {mediate} from '../.test-build/memory-v2/mediation.js';
const key='LOCAL_TEST_D06_SIGNING_KEY_0123456789';
const transport='LOCAL_TEST_D06_TRANSPORT_0123456789';
const principal='fixture-sub',case_id='TEST-CASE-0001';
const url='https://test.invalid/v2/memory?case_id='+case_id;
const output={claims:[]};
const envelope={case_id,action_type:'ANALISIS',release_status:'CANDIDATE',product_hash:'a'.repeat(64),output,output_sha256:createHash('sha256').update(canonical(output)).digest('hex')};
const grant={principal_sub:principal,case_id,permissions:['MEMORY_READ']};
const opts={principalSub:principal,envelope,memoryGrant:grant,signingKey:key};
const verify=x=>{const p=spawnSync('python3',['-m','fable_runtime.mediation'],{cwd:'plugin-candidate/runtime',input:JSON.stringify(x),encoding:'utf8',env:{...process.env,D06_SIGNING_KEY:key,PYTHONDONTWRITEBYTECODE:'1'}});assert.equal(p.status,0,p.stderr);return JSON.parse(p.stdout)};
test('D06 signed issuer and actual Python verifier local integration',async()=>{
 const request=new Request(url);const signed=await issueD06(request,opts);
 const req=new Request(url,{headers:{'x-fable-verification':JSON.stringify(signed)}});
 const env={D06_BRIDGE_TOKEN:transport,D06_VERIFIER:{fetch:async r=>Response.json(verify(await r.json()))}};
 assert.equal(await mediate(req,env,principal),null);
 assert.equal((await mediate(req,env,'different'))?.status,403);
 assert.equal((await mediate(new Request(url+'&state_id=TEST-STATE-0001',{headers:req.headers}),env,principal))?.status,403);
 await assert.rejects(issueD06(request,{...opts,memoryGrant:undefined}),/MEMORY_GRANT_REQUIRED/);
 await assert.rejects(issueD06(request,{...opts,memoryGrant:{...grant,permissions:['MEMORY_WRITE']}}),/MEMORY_GRANT_REQUIRED/);
 const tampered=structuredClone(signed);tampered.payload.memory_authorization.permissions=['MEMORY_WRITE'];
 assert.equal((await mediate(new Request(url,{headers:{'x-fable-verification':JSON.stringify(tampered)}}),env,principal))?.status,403);
});

import bridge from '../.bridge-build/d06-bridge-worker/src/index.js';
const upstream='https://python.fixture.invalid/verify';
const upstreamKey='LOCAL_ONLY_PYTHON_TRANSPORT_0123456789';
const bridgeEnv={D06_BRIDGE_TOKEN:transport,PYTHON_VERIFIER_URL:upstream,PYTHON_VERIFIER_TOKEN:upstreamKey};
test('D06 bridge: actual issuer-consumer-bridge-Python chain, local transport boundary',async()=>{
 const original=globalThis.fetch;let calls=0,mode='actual';
 try{
  globalThis.fetch=async (target,init)=>{
   calls++;assert.equal(target,upstream);assert.equal(init.redirect,'manual');
   assert.equal(new Headers(init.headers).get('authorization'),'Bearer '+upstreamKey);
   const input=JSON.parse(init.body);
   const result=verify(input);
   if(mode==='binary')delete result.memory_authorization;
   if(mode==='expired')result.memory_authorization.expires_at=0;
   if(mode==='nonce')result.nonce='wrong';
   if(mode==='timeout')return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}));
   return Response.json(result,{status:result.status==='PASS'?200:403});
  };
  const signed=await issueD06(new Request(url),opts);
  const req=()=>new Request(url,{headers:{'x-fable-verification':JSON.stringify(signed)}});
  const env={D06_BRIDGE_TOKEN:transport,D06_VERIFIER:{fetch:r=>bridge.fetch(r,bridgeEnv)}};
  assert.equal((await bridge.fetch(new Request('https://d06.internal/verify',{method:'POST'}),bridgeEnv)).status,401);
  assert.equal(calls,0);
  assert.equal(await mediate(req(),env,principal),null);assert.equal(calls,1);
  for(const m of ['binary','expired','nonce','timeout']){mode=m;assert.equal((await mediate(req(),env,principal))?.status,403,m)}
  mode='actual';assert.equal((await mediate(req(),env,'different'))?.status,403);
 }finally{globalThis.fetch=original}
});

test('dedicated legal scope carries authenticated rejection and cannot be used without a decision consumer',async()=>{
 const body=JSON.stringify({action:'legal_validate',case_id,state_id:'TEST-LEGAL-0001',operation_id:'TEST-OP-LEGAL-0001',expected_revision:0});
 const target='https://test.invalid/v2/memory';
 const make=()=>new Request(target,{method:'POST',headers:{'content-type':'application/json'},body});
 const signed=await issueD06(make(),{...opts,memoryGrant:{...grant,permissions:['LEGAL_VALIDATE']}});
 const req=()=>new Request(target,{method:'POST',headers:{'content-type':'application/json','x-fable-verification':JSON.stringify(signed)},body});
 const env={D06_BRIDGE_TOKEN:transport,D06_VERIFIER:{fetch:async r=>Response.json(verify(await r.json()))}};
 let decision;
 assert.equal(await mediate(req(),env,principal,d=>{decision=d}),null);
 assert.equal(decision.outcome,'FAIL');
 assert.match(decision.envelope_sha256,/^[0-9a-f]{64}$/);
 assert.equal((await mediate(req(),env,principal))?.status,403);
 assert.equal((await mediate(req(),env,'other',()=>{}))?.status,403);
});
