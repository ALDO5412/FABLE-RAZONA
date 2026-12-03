#!/usr/bin/env node
// FASE 7: synthetic-only D07 Drive contract harness. NO traffic without --execute.
// D06 v2 attestations must be minted privately and freshly for EACH exact HTTP request.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const BASE='https://fable-razona-prod.aldofloresp.workers.dev';
const ENDPOINT=BASE+'/api/d07/memory';
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)):v);
const digest=value=>createHash('sha256').update(canonical(value),'utf8').digest('hex');
const fail=reason=>{console.error('FAIL: '+reason);process.exitCode=1;};
const mode=process.argv[2];
if(mode==='--plan'){
  console.log(JSON.stringify({mode:'PLAN_ONLY',endpoint:ENDPOINT,
    contract:'D07 production policy PRODUCTION_SYNTHETIC_DRIVE_V1; two separately signed D06 v2 requests; isolated TEST-PROD case/state and precreated authorized new production Drive Doc',
    required:'private JSON with {post:{url,headers,body},get:{url,headers}}; fresh tokens x-fable-verification, authenticated Access identity',
    write_gate:'requires dedicated production synthetic Doc/ACL/principal/receipt key and an explicit FABLE_FASE7_E2E_APPROVED phrase; no D1 synthetic endpoint',
    checksum:'SHA-256 of canonical JSON content, compared with receipt.payload.content_sha256 and Chat B GET content',
    limitation:'does not verify receipt HMAC or encrypted-at-rest bytes; these require independent trusted checks'}));
  process.exit(0);
}
if(mode!=='--execute'||!process.argv[3]){
  console.error('Usage: node scripts/e2e-production-synthetic.js --plan | --execute /private/fase7-requests.json');
  process.exit(2);
}
if(process.env.FABLE_FASE7_E2E_APPROVED!=='SYNTHETIC_DRIVE_TEST_ONLY'){
  console.error('DENIED: independent FASE7 synthetic-only approval required');process.exit(3);
}
let cfg;
try{cfg=JSON.parse(await readFile(process.argv[3],'utf8'));}catch{console.error('DENIED: unreadable request input');process.exit(3);}
const p=cfg?.post,g=cfg?.get;
const id=x=>typeof x==='string'&&/^TEST-PROD-[A-Za-z0-9_-]{4,100}$/.test(x);
const operationId=x=>typeof x==='string'&&/^TEST-[A-Za-z0-9_-]{8,100}$/.test(x);
if(!p||!g||p.url!==ENDPOINT||!g.url?.startsWith(ENDPOINT+'?')||!id(p.body?.case_id)||!id(p.body?.state_id)||
   !operationId(p.body?.operation_id)||p.body?.storage_kind!=='GOOGLE_DRIVE'||
   !Number.isSafeInteger(p.body?.expected_revision)||p.body.expected_revision<0||
   typeof p.body.expected_native_revision!=='string'||!p.body.expected_native_revision||
   p.body?.content?.marker!=='Prueba de producción FASE 7'||
   JSON.stringify(p.body.content).length>4096||
   g.url!==ENDPOINT+'?'+new URLSearchParams({case_id:p.body.case_id,state_id:p.body.state_id}).toString()){
  console.error('DENIED: fixture not isolated or request contract mismatch');process.exit(3);
}
function validHeaders(headers){
 if(!headers||typeof headers!=='object'||Array.isArray(headers))return false;
 const keys=Object.keys(headers).map(k=>k.toLowerCase());
 return keys.includes('x-fable-verification') &&
  (keys.includes('cookie')||keys.includes('cf-access-jwt-assertion')||keys.includes('cf-access-client-id'));
}
if(!validHeaders(p.headers)||!validHeaders(g.headers)||
 p.headers['x-fable-verification']===g.headers['x-fable-verification']){
 console.error('DENIED: independent signed D06 attestations and authorized Access session required');process.exit(3);
}
const send=async(method,url,headers,body)=>{
 const res=await fetch(url,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(20000)});
 let parsed=null;try{parsed=await res.json();}catch{}
 if(res.status!==200||parsed?.ok!==true)throw Error(method+' status='+res.status+' code='+(parsed?.error||'UNKNOWN'));
 return parsed;
};
try{
 const wr=await send('POST',p.url,p.headers,p.body);
 const rd=await send('GET',g.url,g.headers);
 if(wr.storage_kind!=='GOOGLE_DRIVE'||rd.storage_kind!=='GOOGLE_DRIVE'||
    wr.readyForCases!==false||rd.readyForCases!==false)
  throw Error('storage type or case lock mismatch');
 const h=digest(p.body.content),got=digest(rd.content),received=wr.receipt?.payload?.content_sha256;
 if(!/^[a-f0-9]{64}$/.test(received||'')||received!==h||got!==received)
  throw Error('content/receipt hash mismatch');
 if(wr.receipt?.payload?.operation_id!==p.body.operation_id||
    wr.receipt?.payload?.case_id!==p.body.case_id||
    wr.receipt?.payload?.state_id!==p.body.state_id||
    wr.receipt?.payload?.status!=='PASS_READBACK')throw Error('receipt binding/status mismatch');
 console.log(JSON.stringify({status:'PASS_CONTENT_HASH_ONLY',sha256:h,operation_id:p.body.operation_id,
   receipt_hmac_verified:false,at_rest_encryption_verified:false,independent_chat_sessions_verified:false,
   note:'Separate validation required for HMAC, independent sessions, Access policy and ciphertext'}));
}catch(e){fail(e.message);}
