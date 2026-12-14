import {createHash, randomUUID} from 'node:crypto';
import {issueD06, canonical} from './issue_d06.js';
import {requestDigest,D06_POLICY_VERSION,D06_POLICY_SHA256,D06_VERIFIER_VERSION} from '../src/d06-context.mjs';
const E=process.env;
const case_id='TEST-D06-STAGING-CI';
const origin='https://fable-razona-staging.aldofloresp.workers.dev';
const render='https://fable-python-d06.onrender.com/verify';
const digest=x=>createHash('sha256').update(canonical(x)).digest('hex');
let failed=false;
const check=(label,ok,extra={})=>{console.log(JSON.stringify({check:label,ok,...extra}));if(!ok)failed=true;return ok;};
const cf='https://api.cloudflare.com/client/v4/accounts/3543787b81dd7a1931a127706f3b1848';
const deployKey=E.D06_WORKER_PROVISION_TOKEN;
const audit=E.AUDIT_TOKEN;
const marker='StagingMemoryV2';
async function json(url,options={},limit=4194304){
 const r=await fetch(url,{...options,redirect:options.redirect||'error',signal:AbortSignal.timeout(20000)});
 const parts=[];const reader=r.body.getReader();let n=0;
 for(;;){const p=await reader.read();if(p.done)break;n+=p.value.length;if(n>limit){await reader.cancel();throw Error('LIMIT');}parts.push(p.value);}
 let b;try{b=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{b=null;}
 return {status:r.status,b,location:r.headers.get('location')};
}
const headers=t=>({authorization:'Bearer '+t,accept:'application/json'});
async function api(path,t=deployKey){const r=await json(cf+path,{headers:headers(t)});if(r.status!==200||r.b?.success!==true)throw Error('HTTP_'+r.status);return r.b.result;}
const run=async(label,fn)=>{try{await fn();}catch(e){check(label,false,{reason:/^(?:HTTP_\d+|LIMIT)$/.test(e.message)?e.message:'UNVERIFIED'});}};
const has=(rows,name,type)=>rows?.find(x=>x.name===name&&x.type===type);
async function provider(){
 if(!check('render_credentials_provisioned', E.PYTHON_VERIFIER_URL===render && E.D06_TRANSPORT_TOKEN?.length>=32 && E.D06_SIGNING_KEY?.length>=32))return;
 const descriptor={case_id,state_id:'TEST-LEGAL-PROBE-'+randomUUID().toUpperCase(),operation_id:'TEST-OP-'+randomUUID(),expected_revision:0};
 const request=new Request(origin+'/v2/memory',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'legal_validate',...descriptor})});
 const principal_sub='fable-ci:synthetic-provider-probe';
 const output={claims:[]};
 const envelope={case_id,action_type:'ANALISIS',release_status:'CANDIDATE',product_hash:'a'.repeat(64),output,output_sha256:digest(output),legal_citations:[]};
 const signed=await issueD06(request,{principalSub:principal_sub,envelope,memoryGrant:{principal_sub,case_id,permissions:['LEGAL_VALIDATE']},signingKey:E.D06_SIGNING_KEY,ttl:60});
 const context={request_sha256:await requestDigest(request),principal_sub,nonce:randomUUID(),policy_version:D06_POLICY_VERSION,policy_sha256:D06_POLICY_SHA256,verifier_version:D06_VERIFIER_VERSION};
 const options={method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+E.D06_TRANSPORT_TOKEN}};
 const unauth=await json(render,{method:'POST',headers:{'content-type':'application/json'},body:'{}'},8192);
 check('render_rejects_no_transport_auth',[401,403].includes(unauth.status),{status:unauth.status});
 const begin=Date.now();
 const yes=await json(render,{...options,body:JSON.stringify({token:JSON.stringify(signed),...context})},8192);
 const reply=yes.b, d=reply?.legal_decision, grant=reply?.memory_authorization;
 check('render_independent_auth_and_legal_rejection',yes.status===200&&reply?.status==='PASS'&&Object.entries(context).every(([k,v])=>reply[k]===v)
  &&canonical(grant)===canonical(signed.payload.memory_authorization)&&d?.outcome==='FAIL'
  &&d.envelope_sha256===digest(envelope)&&d.output_sha256===digest(output)&&d.sources_sha256===digest([]),{status:yes.status,elapsed_ms:Date.now()-begin});
 const wrong=await json(render,{...options,body:JSON.stringify({token:JSON.stringify({...signed,signature:'0'.repeat(64)}),...context,nonce:randomUUID()})},8192);
 check('render_rejects_invalid_signature',wrong.status===403&&wrong.b?.status==='FAIL',{status:wrong.status});
}
async function inventory(){
 const st=await api('/workers/scripts/fable-razona-staging/settings');
 const dest=has(st.bindings,'MEMORY_V2_CANONICAL_TEST','service');
 check('staging_named_link',dest?.service==='fable-memory-v2-d06-test'&&dest?.entrypoint===marker);
 check('staging_runtime_gateway_active',has(st.bindings,'D06_STAGING_GATEWAY_ENABLED','plain_text')?.text==='true');
 const m=await api('/workers/workers/fable-memory-v2-d06-test');
 check('test_worker_private',m.subdomain?.enabled===false&&m.subdomain?.previews_enabled===false&&(m.references?.domains??[]).length===0);
 const work=await api('/workers/scripts/fable-memory-v2-d06-test/settings');
 check('test_worker_d06_connection_configured',has(work.bindings,'D06_VERIFIER','service')?.service==='fable-razona-d06-staging'&&Boolean(has(work.bindings,'D06_BRIDGE_TOKEN','secret_text')));
 check('test_worker_d1_encryption_configured',Boolean(has(work.bindings,'DB','d1')&&has(work.bindings,'RECEIPT_SECRET','secret_text')));
 const bridge=await api('/workers/scripts/fable-razona-d06-staging/settings');
 check('bridge_transport_bindings_present',['D06_BRIDGE_TOKEN','PYTHON_VERIFIER_TOKEN'].every(x=>has(bridge.bindings,x,'secret_text'))
    &&Boolean(has(bridge.bindings,'PYTHON_VERIFIER_URL','secret_text')||has(bridge.bindings,'PYTHON_VERIFIER_URL','plain_text')));
 const rows=await api('/workers/scripts/fable-razona-d06-staging/deployments');
 const versions=(Array.isArray(rows)?rows:rows?.deployments)?.[0]?.versions;
 if(!check('single_active_staging_bridge',versions?.length===1&&versions[0].percentage===100))return;
 const v=versions[0].version_id;
 if(!/^[a-f0-9-]{36}$/.test(v))throw Error('BAD_VERSION');
 const code=await api('/workers/workers/fable-razona-d06-staging/versions/'+v+'?include=modules');
 const modules=code.modules?.filter(x=>/javascript/.test(x.content_type??'')).map(x=>Buffer.from(x.content_base64||'','base64').toString('utf8'))??[];
 check('deployed_bridge_has_typed_memory_and_legal_fields',modules.some(x=>x.includes('memory_authorization')&&x.includes('legal_decision')),{version:v,modules:modules.length});
}
async function access(){
 const list=await api('/access/apps',audit);
 const app=list.find(x=>x.name==='FABLE RAZONA STAGING');
 if(!check('staging_access_app_present',Boolean(app?.id&&app?.aud)))return;
 if(!/^[a-f0-9-]{36}$/.test(app.id))throw Error('BAD_APP');
 const policies=await api('/access/apps/'+app.id+'/policies?per_page=100',audit);
 const local=policies.filter(x=>x.decision==='non_identity'&&x.include?.length===1&&x.include[0]?.service_token?.token_id);
 check('staging_exact_service_auth_rule_present',local.length===1);
 const bearer=await json(origin+'/v2/memory?case_id='+case_id,{redirect:'manual'},16384);
 let matched=false;try{const go=new URL(bearer.location);matched=go.hostname==='odd-hat-efa1.cloudflareaccess.com';}catch{}
 check('anonymous_staging_boundary',matched||[401,403].includes(bearer.status),{status:bearer.status,expected_access_host:matched});
}
requireScope();
function requireScope(){
 if(E.GITHUB_REPOSITORY!=='ALDO5412/FABLE-RAZONA'||E.GITHUB_REF!=='refs/heads/test/d06-live-synthetic-chain'||E.GITHUB_EVENT_NAME!=='push')throw Error('SCOPE');
}
const selected=process.argv[2];
if(selected==='provider')await run('render_probe',provider);
else if(selected==='inventory'){await Promise.all([run('staging_inventory',inventory),run('staging_access_inventory',access)]);}
else throw Error('MODE');
process.exitCode=failed?1:0;
