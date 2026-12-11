import {createHash,randomUUID} from 'node:crypto';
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
 expect(origin.protocol==='https:'&&origin.href===origin.origin+'/'&&!origin.port);
 phase='pinned_access_application';
 const apps=await api('/access/apps');
 const candidates=apps.filter(a=>a.name==='fable-memory-v2-canonical - Cloudflare Workers');
 expect(candidates.length===1&&typeof candidates[0].aud==='string');
 const app=candidates[0];
 const domains=[app.domain,...(app.self_hosted_domains||[]),...(app.destinations||[]).map(x=>x.uri)];
 // Never attach credentials to a URL the audited Access application does not exactly cover.
 expect(domains.some(d=>d===origin.host||d===origin.origin||d===origin.origin+'/'));
 const settings=await api('/workers/scripts/'+worker+'/settings');
 const get=(name,type)=>{const hits=settings.bindings.filter(x=>x.name===name&&x.type===type);expect(hits.length===1);return hits[0];};
 expect(get('ACCESS_AUD','plain_text').text===app.aud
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
 phase='canonical_authenticated_legal_rejection';
 const nonce=randomUUID(),case_id=STAGING_D06_CASE;
 const payload=JSON.stringify({action:'legal_validate',case_id,state_id:'TEST-LEGAL-AUTH-'+nonce.toUpperCase(),
  operation_id:'TEST-OP-'+nonce,expected_revision:0});
 const request=new Request(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:payload});
 const output={claims:[]};
 const envelope={case_id,action_type:'ANALISIS',release_status:'CANDIDATE',product_hash:'a'.repeat(64),
  output,output_sha256:digest(output),legal_citations:[]};
 const sub='cf-access-machine:'+env.STAGING_CLIENT_ID;
 const signed=await issueD06(request,{principalSub:sub,envelope,memoryGrant:{principal_sub:sub,case_id,permissions:['LEGAL_VALIDATE']},signingKey:env.SIGNING_KEY});
 const result=await fetchJson(endpoint,{method:'POST',headers:{...access,'content-type':'application/json',
  'x-fable-verification':JSON.stringify(signed)},body:payload},32768);
 const d=result.body.legal_decision;
 expect(result.status===422&&result.body.ok===false&&d?.outcome==='FAIL'
  &&d.request_sha256===await requestDigest(request)
  &&d.envelope_sha256===digest(envelope)&&d.output_sha256===digest(output)&&d.sources_sha256===digest([]));
 console.log(JSON.stringify({check:phase,passed:true,scope:'only_test_legal_rejection',artifact_identity:false,case_readiness:false}));
}catch{
 console.error(JSON.stringify({check:phase,passed:false}));
 process.exitCode=1;
}

