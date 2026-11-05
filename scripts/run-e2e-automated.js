#!/usr/bin/env node
/**
 * FABLE Fase 7 — fail-closed synthetic production E2E.
 * Reads the actual Google Docs native revision, signs two exact HTTP requests
 * with the trusted D06 v2 issuer, and checks POST receipt against GET.
 * All credentials come from the local private environment; never log them.
 * No real cases, no ACL changes, no deploys, no automatic retries after writes.
 */
import {createHmac, timingSafeEqual} from 'node:crypto';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {issueD06} from './issue_d06.js';

export const DOC_ID='1yRckAaH3vcFSzTJJm5yFrZnF_xqlMoiSfluEVoABVEc';
export const ORIGIN='https://fable-razona-prod.aldofloresp.workers.dev';
export const ENDPOINT=ORIGIN+'/api/d07/memory';
export const CASE='FABLE-TEST-PROD-2026';
export const STATE='FABLE-TEST-STATE-2026';
export const OPERATION='TEST-PROD-FASE7-OPERATION01';
const EXPECTED='Prueba de producción FASE 7';
const sha256=async value=>{
 const bytes=new TextEncoder().encode(value);
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
  b=>b.toString(16).padStart(2,'0')).join('');
};
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export const checkInitialDocument=(doc)=>{
 if(doc?.documentId!==DOC_ID||typeof doc.revisionId!=='string'||doc.revisionId.length<8||
  !Array.isArray(doc.tabs)||doc.tabs.length!==1||
  doc.tabs[0]?.tabProperties?.tabId!=='t.0'||doc.tabs[0]?.childTabs?.length)
  throw Error('DOC_ID_REVISION_OR_TAB_INVALID');
 const parts=doc.tabs[0]?.documentTab?.body?.content;
 if(!Array.isArray(parts))throw Error('DOC_BODY_UNAVAILABLE');
 let content='';
 for(const part of parts){
  if(part.sectionBreak&&(part.startIndex??0)===0)continue;
  if(!part.paragraph||!Array.isArray(part.paragraph.elements))throw Error('DOC_FORMAT_NOT_PLAIN_TEXT');
  for(const element of part.paragraph.elements){
   if(typeof element?.textRun?.content!=='string')throw Error('DOC_FORMAT_NOT_PLAIN_TEXT');
   content+=element.textRun.content;
  }
 }
 if(!content.endsWith('\n'))throw Error('DOC_FINAL_NEWLINE_REQUIRED');
 let state;try{state=JSON.parse(content);}catch{throw Error('DOC_INITIAL_JSON_INVALID');}
 if(!isObject(state)||state.schema_version!==2||state.case_id!==CASE||state.state_id!==STATE||
  state.logical_revision!==0||!isObject(state.content)||Object.keys(state.content).length!==0||
  !Array.isArray(state.operations)||state.operations.length!==0||
  typeof state.created_at!=='string'||typeof state.updated_at!=='string')
  throw Error('DOC_NOT_FRESH_SYNTHETIC_STATE');
 return {revisionId:doc.revisionId,tabId:doc.tabs[0].tabProperties.tabId};
};
export const checkReceipt=(receipt,content,caseId=CASE,stateId=STATE,operationId=OPERATION)=>{
 const p=receipt?.payload;
 if(!isObject(p)||p.case_id!==caseId||p.state_id!==stateId||
  p.operation_id!==operationId||p.storage_kind!=='GOOGLE_DRIVE'||
  p.status!=='PASS_READBACK'||p.schema_version!==2||
  !/^[a-f0-9]{64}$/.test(p.content_sha256||'')||
  !/^[a-f0-9]{64}$/.test(p.snapshot_sha256||''))
  throw Error('RECEIPT_IDENTITY_INVALID');
 return p;
};
export function verifyReceiptHmac(receipt,key){
 if(typeof key!=='string'||Buffer.byteLength(key,'utf8')<32)throw Error('RECEIPT_KEY_REQUIRED');
 if(!/^[a-f0-9]{64}$/.test(receipt?.signature||''))throw Error('RECEIPT_HMAC_FORMAT');
 // D07 signs JSON.stringify(payload), not sorted JSON.
 const expected=createHmac('sha256',Buffer.from(key,'utf8'))
  .update(JSON.stringify(receipt.payload),'utf8').digest();
 const provided=Buffer.from(receipt.signature,'hex');
 if(provided.length!==expected.length||!timingSafeEqual(provided,expected))
  throw Error('RECEIPT_HMAC_MISMATCH');
 return true;
}
const required=(env,name)=>{
 const v=env[name];
 if(typeof v!=='string'||!v.trim()||/[<>]/.test(v))throw Error('MISSING_OR_PLACEHOLDER_'+name);
 return v.trim();
};
const decodeAccessJwt=(token)=>{
 const parts=token.split('.');
 if(parts.length!==3)throw Error('ACCESS_JWT_FORMAT');
 let payload;try{payload=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));}
 catch{throw Error('ACCESS_JWT_PAYLOAD');}
 if(typeof payload.sub!=='string'||payload.sub.length<8||
  String(payload.email||'').toLowerCase()!=='aldofloresp@gmail.com'||
  !Number.isFinite(payload.exp)||payload.exp-Math.floor(Date.now()/1000)<120)
  throw Error('ACCESS_JWT_SUB_EMAIL_OR_EXP');
 // This client reads identity for binding only. The Worker verifies signature.
 return payload.sub;
};
const safeFetch=async(url,init)=>{
 const response=await fetch(url,{...init,redirect:'manual',signal:AbortSignal.timeout(20000)});
 if(response.status>=300&&response.status<400)throw Error('UNEXPECTED_REDIRECT');
 return response;
};
const readGoogleAccessToken=async(env)=>{
 if(env.GOOGLE_ACCESS_TOKEN)return required(env,'GOOGLE_ACCESS_TOKEN');
 const id=required(env,'GOOGLE_CLIENT_ID');
 const secret=required(env,'GOOGLE_CLIENT_SECRET');
 const refresh=required(env,'GOOGLE_REFRESH_TOKEN');
 const params=new URLSearchParams({client_id:id,client_secret:secret,
  refresh_token:refresh,grant_type:'refresh_token'});
 const res=await safeFetch('https://oauth2.googleapis.com/token',{
  method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
  body:params.toString()
 });
 if(res.status!==200)throw Error('GOOGLE_REFRESH_HTTP_'+res.status);
 let data;try{data=await res.json();}catch{throw Error('GOOGLE_REFRESH_RESPONSE');}
 if(typeof data.access_token!=='string'||!data.access_token)throw Error('GOOGLE_ACCESS_TOKEN_MISSING');
 return data.access_token;
};
const fetchDoc=async(token)=>{
 const res=await safeFetch('https://docs.googleapis.com/v1/documents/'+
  encodeURIComponent(DOC_ID)+'?includeTabsContent=true',{
   method:'GET',headers:{authorization:'Bearer '+token,accept:'application/json'}
  });
 if(res.status!==200)throw Error('GOOGLE_DOCS_HTTP_'+res.status);
 const d=await res.json();
 return checkInitialDocument(d);
};
const parseEnvelope=(env,method)=>{
 const source=env['FABLE_D06_ENVELOPE_'+method+'_JSON']||env.FABLE_D06_APPROVED_ENVELOPE_JSON;
 if(!source)throw Error('APPROVED_D06_ENVELOPE_'+method+'_MISSING');
 let value;try{value=JSON.parse(source);}catch{throw Error('APPROVED_D06_ENVELOPE_'+method+'_INVALID_JSON');}
 if(!isObject(value)||Object.keys(value).length===0)throw Error('APPROVED_D06_ENVELOPE_'+method+'_INVALID');
 // An envelope is an independently approved policy input, not proof of approval.
 // The private Python verifier must independently evaluate FableGuard for each request.
 return value;
};
const parseJson=async(res,step)=>{
 let body;try{body=await res.json();}catch{throw Error(step+'_NON_JSON_HTTP_'+res.status);}
 if(res.status!==200||body?.ok!==true)throw Error(step+'_HTTP_'+res.status+'_'+
  String(body?.error||'UNKNOWN').replace(/[^A-Z0-9_]/gi,'').slice(0,64));
 return body;
};
export async function execute(env=process.env,{onEvent=()=>{}}={}){
 if(env.FABLE_FASE7_E2E_APPROVED!=='SYNTHETIC_DRIVE_TEST_ONLY')
  throw Error('EXPLICIT_SYNTHETIC_APPROVAL_REQUIRED');
 const signingKey=required(env,'D06_SIGNING_KEY');
 if(Buffer.byteLength(signingKey,'utf8')<32)throw Error('D06_SIGNING_KEY_TOO_SHORT');
 const receiptKey=required(env,'D07_PROD_SYNTHETIC_RECEIPT_KEY');
 const accessJwt=required(env,'CF_ACCESS_JWT_ASSERTION');
 const sub=decodeAccessJwt(accessJwt);
 if(required(env,'D07_PROD_SYNTHETIC_ACCESS_SUB')!==sub)
  throw Error('ACCESS_SUB_DIFFERS_FROM_PRODUCTION_FIXTURE');
 if(env.D07_PROD_SYNTHETIC_DOC_ID&&env.D07_PROD_SYNTHETIC_DOC_ID!==DOC_ID)
  throw Error('DOC_ID_DIFFERS_FROM_PRODUCTION_FIXTURE');
 if(env.D07_STAGING_DOC_ID===DOC_ID)throw Error('STAGING_DOC_NOT_ISOLATED');
 const postEnvelope=parseEnvelope(env,'POST');
 const getEnvelope=parseEnvelope(env,'GET');
 // OAuth is intentionally local: the Cloudflare encrypted vault is not readable here.
 const googleToken=await readGoogleAccessToken(env);
 const {revisionId}=await fetchDoc(googleToken);
 onEvent('DOC_INITIAL_STATE_AND_NATIVE_REVISION_VERIFIED');
 const url=ENDPOINT;
 const getUrl=ENDPOINT+'?'+new URLSearchParams({case_id:CASE,state_id:STATE});
 const payload={case_id:CASE,state_id:STATE,operation_id:OPERATION,
  expected_revision:0,expected_native_revision:revisionId,
  content:{marker:EXPECTED},storage_kind:'GOOGLE_DRIVE'};
 const body=JSON.stringify(payload);
 // Cloudflare Access authenticates the browser/application cookie before reaching the Worker.
 // The verified application JWT is also provided to the Worker for its explicit JWT check.
 const accessHeaders={'cookie':'CF_Authorization='+accessJwt,'cf-access-jwt-assertion':accessJwt};
 const baseHeaders={'content-type':'application/json',...accessHeaders};
 const getHeaders={...accessHeaders};
 const issue=async(method,uri,headers,data,envelope)=>{
  const req=new Request(uri,{method,headers,...(data?{body:data}:{})});
  const signed=await issueD06(req,{principalSub:sub,envelope,signingKey,ttl:30});
  return {...headers,'x-fable-verification':JSON.stringify(signed)};
 };
 // Credentials are persisted only in a private temporary directory while running.
 // Never commit, print, or upload the generated request file.
 let temp;
 try{
  temp=await mkdtemp(join(tmpdir(),'fable-fase7-'));
  const postHeaders=await issue('POST',url,baseHeaders,body,postEnvelope);
  await writeFile(join(temp,'fase7-requests.json'),JSON.stringify({
   post:{url,headers:postHeaders,body:payload},
   get:{url:getUrl.toString(),headers:{...getHeaders,'x-fable-verification':'ISSUED_JUST_BEFORE_GET'}}
  }),{mode:0o600});
  onEvent('POST_D06_V2_SIGNED');
  const posted=await parseJson(await safeFetch(url,{method:'POST',headers:postHeaders,body}),'POST');
  const receipt=posted.receipt;
  const r=checkReceipt(receipt,payload.content);
  verifyReceiptHmac(receipt,receiptKey);
  onEvent('POST_RECEIPT_HMAC_VERIFIED');
  // Sign GET immediately after POST so its nonce and 30-second expiry are fresh.
  const signedGetHeaders=await issue('GET',getUrl.toString(),getHeaders,undefined,getEnvelope);
  await writeFile(join(temp,'fase7-requests.json'),JSON.stringify({
   post:{url,headers:postHeaders,body:payload},
   get:{url:getUrl.toString(),headers:signedGetHeaders}
  }),{mode:0o600});
  onEvent('GET_D06_V2_SIGNED');
  const received=await parseJson(await safeFetch(getUrl,{method:'GET',headers:signedGetHeaders}),'GET');
  if(posted.storage_kind!=='GOOGLE_DRIVE'||received.storage_kind!=='GOOGLE_DRIVE'||
   posted.readyForCases!==false||received.readyForCases!==false)
   throw Error('STORAGE_TYPE_OR_CASE_LOCK_INVALID');
  const expected=await sha256(JSON.stringify(payload.content));
  const actual=await sha256(JSON.stringify(received.content));
  if(r.content_sha256!==expected||actual!==expected)
   throw Error('CONTENT_SHA256_MISMATCH');
  if(received.readback?.status!=='PASS_READBACK'||received.readback?.file_id!==DOC_ID||
   received.readback?.logical_revision!==1||
   received.readback?.snapshot_representation!=='DOCS_SINGLE_TAB_TEXT_UTF8_V1')
   throw Error('READBACK_IDENTITY_OR_REVISION_INVALID');
  return {
   status:'PASS_CONTENT_HASH_AND_HMAC',case_id:CASE,state_id:STATE,
   operation_id:OPERATION,sha256:expected,receipt_hmac_verified:true,
   d06_attestations_issued:2,readback_verified:true,
   at_rest_encryption_verified:false,independent_chat_sessions_verified:false,
   note:'Google Docs provider persists plaintext JSON; no at-rest encryption claim. Fase 7 full signoff remains pending.'
  };
 }finally{
  if(temp)await rm(temp,{recursive:true,force:true});
 }
}
const mode=process.argv[2];
export function syntheticPlan(){
 return {
  status:'PLAN_ONLY',network_calls:0,write_operations:0,deployments:0,
  state:'VALIDATION_PENDING',ready_for_cases:false,
  target:'LEGACY_PRODUCTION_RUNNER_NOT_APPROVED',
  synthetic_coverage:{
   ingress:'Covered by synthetic memory/Drive handler tests; not exercised by this plan',
   acl:'Covered by tests/d07-at-rest-integration.test.mjs; not exercised by this plan',
   google_drive:'Covered by tests/d07-google-drive.test.mjs (encrypted state, CAS, receipts, readback)',
   d1:'Covered by tests/synthetic-d1-runtime.test.mjs (SQLite persistence and audit)',
   durable_objects:'Covered by tests/d07-durable-worker.test.mjs (SQLite restart and CAS)',
   kv:'Covered by tests/google-drive.test.mjs (OAuth state, corruption and storage failure)',
   receipt_trace:'Covered by synthetic Drive and D1 tests; no cross-provider transaction certified',
   output:'PLAN_ONLY JSON; no external system contacted'
  },
  blockers:[
   'Legacy --execute targets a production endpoint and a fixed document; it is not a safe synthetic staging E2E',
   'Legacy initial-document check expects plaintext JSON, whereas the current Google Docs adapter requires encrypted AES-GCM state',
   'No complete staged Access/D06/ACL/Drive E2E has been certified by this offline plan',
   'Cloudflare Access staging policies and infrastructure recovery remain unverified'
  ],
  recommended_runner:'scripts/test-remote-e2e-drive.js (separate controlled staging approval and prerequisites)',
  execution_authorized:false
 };
}
if(mode==='--plan'){
 console.log(JSON.stringify(syntheticPlan()));
}else if(mode==='--execute'){
 try{const result=await execute(process.env,{onEvent:label=>console.log('STEP '+label)});
  console.log(JSON.stringify(result));
 }catch(e){console.error('E2E_FAIL '+(e instanceof Error?e.message:'UNKNOWN_ERROR'));process.exitCode=1;}
}else if(process.argv[1]?.endsWith('run-e2e-automated.js')){
 console.error('Usage: node scripts/run-e2e-automated.js --plan|--execute');
 process.exitCode=2;
}
