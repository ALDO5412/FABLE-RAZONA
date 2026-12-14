import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {issueD06,canonical} from './issue_d06.js';
import {requestDigest} from '../src/d06-context.mjs';
import {STAGING_D06_CASE} from '../src/memory-v2/access-principal.mjs';

const env=process.env;
let phase='configuration';
const expect=(value)=>{if(!value)throw Error('CHECK_FAILED');};
const digest=value=>createHash('sha256').update(canonical(value)).digest('hex');

async function fetchJson(url,init={},limit=4194304){
 const response=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(15000)});
 const reader=response.body?.getReader();
 expect(reader);
 const chunks=[];let size=0;
 for(;;){
  const {done,value}=await reader.read();
  if(done)break;
  size+=value.length;
  if(size>limit){await reader.cancel();throw Error('BODY_LIMIT');}
  chunks.push(value);
 }
 return {status:response.status,body:JSON.parse(Buffer.concat(chunks).toString('utf8'))};
}
try{
 expect(env.GITHUB_REPOSITORY==='ALDO5412/FABLE-RAZONA' && env.GITHUB_REF==='refs/heads/test/d06-synthetic-persistence-acceptance' && env.GITHUB_EVENT_NAME==='push');
 expect(env.STAGING_CLIENT_SECRET?.length>=32&&env.SIGNING_KEY?.length>=32&&/^[a-f0-9]{32}\.access$/.test(env.STAGING_CLIENT_ID||''));
 const origin=new URL('https://fable-razona-staging.aldofloresp.workers.dev');
 const live=JSON.parse(await readFile(env.TEST_ROLLOUT,'utf8'));
 expect(Object.keys(live).length===2&&['fable-razona-staging','fable-memory-v2-d06-test'].every(k=>/^[a-f0-9-]{36}$/.test(live[k]||'')));
 const access={'CF-Access-Client-Id':env.STAGING_CLIENT_ID,'CF-Access-Client-Secret':env.STAGING_CLIENT_SECRET};
 const endpoint=origin.origin+'/v2/memory';
 phase='scope_denied';
 let outside;
 const allowedErrors=new Set(['UNAUTHORIZED','MACHINE_ONLY','NOT_FOUND','STAGING_BINDING_REQUIRED','STAGING_BINDING_UNAVAILABLE','TEST_SCOPE_REQUIRED']);
 for(let i=0;i<5;i++){
  outside=await fetchJson(endpoint+'?case_id=TEST-D06-CROSS-CASE',{headers:access},8192);
  const code=outside.body?.error;
  console.log(JSON.stringify({check:phase,attempt:i+1,http:outside.status,reason:allowedErrors.has(code)?code:'OTHER',expected:code==='TEST_SCOPE_REQUIRED'}));
  if(outside.status!==401||code!=='UNAUTHORIZED')break;
  if(i<4)await new Promise(r=>setTimeout(r,2400));
 }
 expect(outside.status===403&&outside.body.error==='TEST_SCOPE_REQUIRED');
 phase='d06_grant_required';
 // The control plane observes deployments before every edge has switched.
 const acrossRollout=async f=>{
  let r;
  for(let i=0;i<10;i++){
   r=await f();
   if(r.status!==401||r.body?.error!=='UNAUTHORIZED')return r;
   if(i<9)await new Promise(resolve=>setTimeout(resolve,2300));
  }
  return r;
 };
 const noGrant=await acrossRollout(()=>fetchJson(endpoint+'?case_id='+STAGING_D06_CASE,{headers:access},8192));
 console.log(JSON.stringify({check:phase,http:noGrant.status,expected:noGrant.body?.error==='D06_VERIFICATION_DENIED'}));
 expect(noGrant.status===403&&noGrant.body.error==='D06_VERIFICATION_DENIED');
 const phaseArg=env.D06_SESSION_PHASE;
 const proofPath=env.D06_SESSION_PROOF;
 expect(['write','read'].includes(phaseArg)&&proofPath);
 const sub='cf-access-machine:'+env.STAGING_CLIENT_ID,case_id=STAGING_D06_CASE;
 const output={claims:[]};
 const envelope={case_id,action_type:'ANALISIS',release_status:'CANDIDATE',product_hash:'a'.repeat(64),
  output,output_sha256:digest(output),legal_citations:[]};
 async function call(method,url,permission,body){
  const headers=body===undefined?{}:{'content-type':'application/json'};
  const request=new Request(url,{method,headers,body});
  const signed=await issueD06(request,{principalSub:sub,envelope,
   memoryGrant:{principal_sub:sub,case_id,permissions:[permission]},signingKey:env.SIGNING_KEY});
  const response=await fetchJson(url,{method,headers:{...headers,...access,
    'x-fable-verification':JSON.stringify(signed)},body},32768);
  return {...response,request_sha256:await requestDigest(request)};
 }
 function receiptOk(r,descriptor){
  expect(r?.schema===2&&r.case_id===case_id&&r.state_id===descriptor.state_id
    &&r.operation_id===descriptor.operation_id&&r.actor_sub===sub&&r.expected_revision===0
    &&r.revision===1&&/^[a-f0-9]{64}$/.test(r.payload_sha256)&&/^[a-f0-9]{64}$/.test(r.mac));
 }
 if(phaseArg==='write'){
  phase='canonical_authenticated_legal_rejection';
  const nonce=randomUUID();
  const descriptor={state_id:'TEST-LEGAL-AUTH-'+nonce.toUpperCase(),operation_id:'TEST-OP-'+nonce.toUpperCase()};
  const payload=JSON.stringify({action:'legal_validate',case_id,...descriptor,expected_revision:0});
  const result=await acrossRollout(()=>call('POST',endpoint,'LEGAL_VALIDATE',payload));
  console.log(JSON.stringify({check:phase,http:result.status,code:new Set(['INVALID_COMMAND','INVALID_LEGAL_COMMAND','INVALID_SCOPE','D06_VERIFICATION_DENIED','ACCESS_DENIED','MEMORY_UNCONFIGURED']).has(result.body?.error)?result.body.error:undefined,has_canonical_receipt:Boolean(result.body?.receipt),legal_rejection:result.body?.legal_decision?.outcome==='FAIL'}));
  const d=result.body.legal_decision,r=result.body.receipt;
  expect(result.status===422&&result.body.ok===false&&d?.outcome==='FAIL'
   &&d.request_sha256===result.request_sha256&&d.envelope_sha256===digest(envelope)
   &&d.output_sha256===digest(output)&&d.sources_sha256===digest([]));
  receiptOk(r,descriptor);
  await writeFile(proofPath,JSON.stringify({...descriptor,decision_sha256:digest(d),
   receipt_sha256:digest(r),write_request_sha256:result.request_sha256}),{flag:'wx',mode:0o600});
  console.log(JSON.stringify({check:phase,passed:true,scope:'synthetic_test_only'}));
 } else {
  phase='canonical_independent_readback';
  const proof=JSON.parse(await readFile(proofPath,'utf8'));
  expect(Object.keys(proof).sort().join(',')==='decision_sha256,operation_id,receipt_sha256,state_id,write_request_sha256'
    &&/^TEST-LEGAL-AUTH-[0-9A-F-]{36}$/.test(proof.state_id)
    &&/^TEST-OP-[0-9A-F-]{36}$/.test(proof.operation_id)
    &&['decision_sha256','receipt_sha256','write_request_sha256'].every(k=>/^[a-f0-9]{64}$/.test(proof[k])));
  const uri=new URL(endpoint);
  uri.searchParams.set('case_id',case_id);
  uri.searchParams.set('state_id',proof.state_id);
  const latest=await acrossRollout(()=>call('GET',uri,'MEMORY_READ'));
  uri.searchParams.set('revision','1');
  const historical=await acrossRollout(()=>call('GET',uri,'MEMORY_HISTORY'));
  expect(new Set([proof.write_request_sha256,latest.request_sha256,historical.request_sha256]).size===3);
  for(const restored of [latest,historical]){
   console.log(JSON.stringify({check:phase,http:restored.status,has_persisted_payload:typeof restored.body?.value==='string'}));
   expect(restored.status===200&&restored.body.ok===true&&typeof restored.body.value==='string');
   const record=JSON.parse(restored.body.value);
   const {schema,...decision}=record;
   expect(schema==='FABLE_LEGAL_DECISION_V1'&&decision.outcome==='FAIL'
     &&decision.request_sha256===proof.write_request_sha256&&digest(decision)===proof.decision_sha256);
   const receipt=restored.body.receipt;
   receiptOk(receipt,proof);
   // MEMORY V2 hashes the JSON serialization of the value before sealing it.
   const receipt_matches=digest(receipt)===proof.receipt_sha256;
   const payload_matches=createHash('sha256').update(JSON.stringify(restored.body.value)).digest('hex')===receipt.payload_sha256;
   console.log(JSON.stringify({check:phase,receipt_matches,payload_matches}));
   expect(receipt_matches&&payload_matches);
  }
  console.log(JSON.stringify({check:phase,passed:true,scope:'synthetic_legal_denial_receipt_only',
   fresh_process:true,source_resubmitted:false,artifact_identity:false,
   substantive_review:false,chatgpt_session:false,case_readiness:false}));
 }
}catch{
 console.error(JSON.stringify({check:phase,passed:false}));
 process.exitCode=1;
}

