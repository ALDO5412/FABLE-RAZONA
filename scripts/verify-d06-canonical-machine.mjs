import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {issueD06,canonical} from './issue_d06.js';
import {requestDigest} from '../src/d06-context.mjs';
import {STAGING_D06_CASE} from '../src/memory-v2/access-principal.mjs';

const env=process.env;
const account='3543787b81dd7a1931a127706f3b1848';
const worker='fable-memory-v2-canonical';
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
const api=async path=>{
 const {status,body}=await fetchJson('https://api.cloudflare.com/client/v4/accounts/'+account+path,
 {headers:{authorization:'Bearer '+env.AUDIT_TOKEN}});
 expect(status===200&&body.success===true);return body.result;
};
try{
 expect(env.CF_ACCOUNT===account&&env.AUDIT_TOKEN&&env.STAGING_CLIENT_SECRET?.length>=32&&env.SIGNING_KEY?.length>=32
  &&/^[a-f0-9]{32}\.access$/.test(env.STAGING_CLIENT_ID||'')&&env.STAGING_ORIGIN);
 const origin=new URL(env.STAGING_ORIGIN);
 expect(origin.origin==='https://fable-razona-staging.aldofloresp.workers.dev');
 expect(origin.protocol==='https:'&&origin.href===origin.origin+'/'&&!origin.port);
 phase='pinned_access_application';
 const apps=await api('/access/apps');
 const candidates=apps.filter(a=>a.name==='FABLE RAZONA STAGING');
 expect(candidates.length===1&&typeof candidates[0].aud==='string');
 const app=candidates[0];
 const domains=[app.domain,...(app.self_hosted_domains||[]),...(app.destinations||[]).map(x=>x.uri)];
 // Never attach credentials to a URL the audited Access application does not exactly cover.
 expect(domains.some(d=>d===origin.host||d===origin.origin||d===origin.origin+'/'));
 const stage=await api('/workers/scripts/fable-razona-staging/settings');
 const route=stage.bindings.filter(b=>b.name==='MEMORY_V2_CANONICAL_TEST'&&b.type==='service');
 expect(route.length===1&&route[0].service===worker&&route[0].entrypoint==='StagingMemoryV2');
 expect(stage.bindings.some(b=>b.name==='D06_STAGING_GATEWAY_ENABLED'&&b.type==='plain_text'&&b.text==='true'));
 expect(stage.bindings.some(b=>b.name==='ACCESS_AUD'&&b.type==='plain_text'&&b.text===app.aud));
 const tokens=await api('/access/service_tokens?per_page=50');
 const serviceToken=tokens.filter(t=>t.name==='FABLE-D06-STAGING-CI'&&t.client_id===env.STAGING_CLIENT_ID
  &&t.enabled===true&&Date.parse(t.expires_at)>Date.now());
 expect(serviceToken.length===1&&typeof serviceToken[0].id==='string');
 expect(typeof app.id==='string'&&/^[0-9a-f-]{36}$/i.test(app.id));
 const policies=await api('/access/apps/'+app.id+'/policies?per_page=100');
 expect(policies.some(p=>p.decision==='non_identity'&&p.include?.length===1
  &&p.include[0]?.service_token?.token_id===serviceToken[0].id));
 const settings=await api('/workers/scripts/'+worker+'/settings');
 const get=(name,type)=>{const hits=settings.bindings.filter(x=>x.name===name&&x.type===type);expect(hits.length===1);return hits[0];};
 expect(get('ACCESS_AUD','plain_text').text!==app.aud
  &&get('D06_STAGING_INGRESS_AUD','plain_text').text===app.aud
  &&get('D06_INTERNAL_STAGING_ENABLED','plain_text').text==='true'
  &&get('ACCESS_TEAM_DOMAIN','plain_text').text==='odd-hat-efa1.cloudflareaccess.com'
  &&get('MEMORY_V2_TEST_ONLY','plain_text').text==='true'
  &&get('ACCESS_STAGING_MACHINE_ONLY','plain_text').text==='true'
  &&get('ACCESS_STAGING_MACHINE_CLIENT_ID','plain_text').text===env.STAGING_CLIENT_ID);
 expect(get('D06_VERIFIER','service').service==='fable-razona-d06-staging');
 get('D06_BRIDGE_TOKEN','secret_text');get('DB','d1');
 const access={'CF-Access-Client-Id':env.STAGING_CLIENT_ID,'CF-Access-Client-Secret':env.STAGING_CLIENT_SECRET};
 const endpoint=origin.origin+'/v2/memory';
 phase='scope_denied';
 const outside=await fetchJson(endpoint+'?case_id=TEST-D06-CROSS-CASE',{headers:access},8192);
 expect(outside.status===403&&outside.body.error==='TEST_SCOPE_REQUIRED');
 phase='d06_grant_required';
 const noGrant=await fetchJson(endpoint+'?case_id='+STAGING_D06_CASE,{headers:access},8192);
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
  const descriptor={state_id:'TEST-LEGAL-AUTH-'+nonce.toUpperCase(),operation_id:'TEST-OP-'+nonce};
  const payload=JSON.stringify({action:'legal_validate',case_id,...descriptor,expected_revision:0});
  const result=await call('POST',endpoint,'LEGAL_VALIDATE',payload);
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
    &&/^TEST-OP-[0-9a-f-]{36}$/.test(proof.operation_id)
    &&['decision_sha256','receipt_sha256','write_request_sha256'].every(k=>/^[a-f0-9]{64}$/.test(proof[k])));
  const uri=new URL(endpoint);
  uri.searchParams.set('case_id',case_id);
  uri.searchParams.set('state_id',proof.state_id);
  const latest=await call('GET',uri,'MEMORY_READ');
  uri.searchParams.set('revision','1');
  const historical=await call('GET',uri,'MEMORY_HISTORY');
  expect(new Set([proof.write_request_sha256,latest.request_sha256,historical.request_sha256]).size===3);
  for(const restored of [latest,historical]){
   expect(restored.status===200&&restored.body.ok===true&&typeof restored.body.value==='string');
   const record=JSON.parse(restored.body.value);
   const {schema,...decision}=record;
   expect(schema==='FABLE_LEGAL_DECISION_V1'&&decision.outcome==='FAIL'
     &&decision.request_sha256===proof.write_request_sha256&&digest(decision)===proof.decision_sha256);
   const receipt=restored.body.receipt;
   receiptOk(receipt,proof);
   expect(digest(receipt)===proof.receipt_sha256
    &&createHash('sha256').update(restored.body.value).digest('hex')===receipt.payload_sha256);
  }
  console.log(JSON.stringify({check:phase,passed:true,scope:'synthetic_legal_denial_receipt_only',
   fresh_process:true,source_resubmitted:false,artifact_identity:false,
   substantive_review:false,chatgpt_session:false,case_readiness:false}));
 }
}catch{
 console.error(JSON.stringify({check:phase,passed:false}));
 process.exitCode=1;
}

