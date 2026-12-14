import {randomBytes,createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const E=process.env,W='fable-memory-v2-d06-test',B='fable-razona-d06-staging';
const DB='8a709ce2-4f73-4b8f-a7d9-92979bcb623a';
const base='https://api.cloudflare.com/client/v4/accounts/3543787b81dd7a1931a127706f3b1848';
const worker=n=>'/workers/workers/'+n, dep=n=>'/workers/scripts/'+n+'/deployments';
const bridgeBaseline='10b83d28-0e17-4219-98e5-0f5a92fb4e76';
const memoryBaseline='5246527b-5ff5-4c0c-873e-1dbbb859899d';
const memoryDigest='9f9a50489a7fd258e540c6d92bfd97ba447618d1e67de81feb3960a99b6f72d9';
const fail=(valid,label)=>{if(!valid)throw Error(label);};
const sha=b=>createHash('sha256').update(b).digest('hex');
const str=(name,text)=>({name,type:'plain_text',text});
const secret=(name,text)=>({name,type:'secret_text',text});
const find=(bs,name,type)=>bs.find(b=>b.name===name&&b.type===type);
async function api(tag,path,body) {
 const r=await fetch(base+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(22000),
  headers:{authorization:'Bearer '+E.D06_WORKER_PROVISION_TOKEN,accept:'application/json',...(body?{'content-type':'application/json'}:{})},
  body:body&&JSON.stringify(body)});
 const raw=await r.text();fail(raw.length<4500000,tag+'_OVERSIZE');let x;try{x=JSON.parse(raw);}catch{throw Error(tag+'_HTTP_'+r.status);}
 const codes=(x.errors||[]).map(a=>a.code).filter(Number.isInteger);
 fail(r.ok&&x.success===true,tag+'_HTTP_'+r.status+'_CODE_'+codes.join('_'));
 return x.result;
}
async function privateOnly(n){
 const m=await api('CHECK_PRIVATE',worker(n));
 fail(m.name===n&&m.subdomain?.enabled===false&&m.subdomain?.previews_enabled===false&&(m.references?.domains??[]).length===0,'PRIVATE_SCOPE_UNVERIFIED');
 const allowed=n===B?['fable-razona-staging',W]:['fable-razona-staging'];
 fail((m.references?.workers??[]).every(x=>allowed.includes(x.name)),'UNEXPECTED_WORKER_CONSUMER');
 return m;
}
async function active(n){
 const list=await api('CHECK_ACTIVE',dep(n));const v=(Array.isArray(list)?list:list.deployments)?.[0]?.versions;
 fail(v?.length===1&&v[0].percentage===100&&/^[a-f0-9-]{36}$/i.test(v[0].version_id),'ACTIVE_UNVERIFIED');
 return v[0].version_id;
}
async function version(n,v){return api('READ_VERSION',worker(n)+'/versions/'+v+'?include=modules');}
function asModule(ver,hash){
 const m=ver.modules?.find(x=>x.name===ver.main_module)||ver.modules?.find(x=>/javascript/.test(x.content_type||''));
 fail(ver.modules?.filter(x=>/javascript/.test(x.content_type||'')).length===1&&m?.content_base64,'INVALID_VERSION_MODULE');
 const bytes=Buffer.from(m.content_base64,'base64');
 fail(sha(bytes)===hash,'MODULE_DIGEST_DIFFERS');
 return {name:m.name,bytes};
}
const part=(name,bytes)=>({name,content_type:'application/javascript+module',content_base64:bytes.toString('base64')});
async function deploy(n,baseline,newid){
 await privateOnly(n);fail(await active(n)===baseline,'ACTIVE_CHANGED_CONCURRENTLY');
 await api('DEPLOY_TEST_COMPONENT',dep(n),{strategy:'percentage',versions:[{version_id:newid,percentage:100}]});
 fail(await active(n)===newid,'NEW_ACTIVE_UNVERIFIED');await privateOnly(n);
}
async function main(){
 fail(E.GITHUB_REPOSITORY==='ALDO5412/FABLE-RAZONA'&&E.GITHUB_REF==='refs/heads/test/d06-private-bindings-rollout'&&E.GITHUB_EVENT_NAME==='push','WORKFLOW_SCOPE');
 fail(E.D06_WORKER_PROVISION_TOKEN&&E.D06_BRIDGE_TOKEN?.length>=32,'REQUIRED_CONFIG_MISSING');
 await Promise.all([privateOnly(W),privateOnly(B)]);
 const stage=await api('READ_STAGING','/workers/scripts/fable-razona-staging/settings');
 fail(find(stage.bindings,'MEMORY_V2_CANONICAL_TEST','service')?.service===W&&find(stage.bindings,'MEMORY_V2_CANONICAL_TEST','service')?.entrypoint==='StagingMemoryV2'
  &&find(stage.bindings,'D06_VERIFIER','service')?.service===B,'STAGING_BINDINGS_UNEXPECTED');
 const [ba,ma]=await Promise.all([active(B),active(W)]);
 fail(ba===bridgeBaseline&&ma===memoryBaseline,'EXPECTED_BASELINES_CHANGED');
 const [bOld,mOld]=await Promise.all([version(B,ba),version(W,ma)]);
 const mo=asModule(mOld,memoryDigest);
 fail(mOld.exports?.StagingMemoryV2?.type==='worker'&&mOld.bindings?.length===2&&find(mOld.bindings,'MEMORY_V2_TEST_ONLY','plain_text')?.text==='true'&&find(mOld.bindings,'D06_INTERNAL_STAGING_ENABLED','plain_text')?.text==='false','TEST_VERSION_NOT_LOCKED');
 const baseBindings=bOld.bindings;
 fail(Array.isArray(baseBindings)&&baseBindings.every(x=>['D06_BRIDGE_TOKEN','PYTHON_VERIFIER_URL','PYTHON_VERIFIER_TOKEN','PYTHON_ACCESS_CLIENT_ID','PYTHON_ACCESS_CLIENT_SECRET'].includes(x.name))&&
    find(baseBindings,'D06_BRIDGE_TOKEN','secret_text')&&find(baseBindings,'PYTHON_VERIFIER_TOKEN','secret_text'),'BRIDGE_BINDINGS_UNEXPECTED');
 const br=await readFile('.typed-d06/index.js');
 fail(br.includes('memory_authorization')&&br.includes('legal_decision'),'TYPED_BRIDGE_BUNDLE_REQUIRED');
 const brHash=sha(br);
 const bv=await api('UPLOAD_TYPED_BRIDGE',worker(B)+'/versions',{main_module:'index.js',compatibility_date:bOld.compatibility_date,
    compatibility_flags:bOld.compatibility_flags??[],annotations:{'workers/message':'D06 TEST: preservar permiso y decisión verificable '+brHash},
    bindings:baseBindings.map(x=>({name:x.name,type:'inherit',version_id:ba})),modules:[part('index.js',br)]});
 const nB=await version(B,bv.id);
 asModule(nB,brHash);
 fail(nB.bindings?.length===baseBindings.length&&baseBindings.every(x=>find(nB.bindings,x.name,x.type)),'BRIDGE_BINDINGS_NOT_PRESERVED');
 const mBindings=[str('MEMORY_V2_TEST_ONLY','true'),str('D06_INTERNAL_STAGING_ENABLED','false'),
  {name:'DB',type:'d1',database_id:DB},secret('RECEIPT_SECRET',randomBytes(32).toString('base64url')),
  {name:'D06_VERIFIER',type:'service',service:B},secret('D06_BRIDGE_TOKEN',E.D06_BRIDGE_TOKEN)];
 const mv=await api('UPLOAD_ISOLATED_MEMORY_BINDINGS',worker(W)+'/versions',{
  main_module:mo.name,compatibility_date:mOld.compatibility_date,exports:{default:{type:'worker',state:'created'},StagingMemoryV2:{type:'worker',state:'created'}},
  annotations:{'workers/message':'D06 TEST: vincular D1 aislada y verificador, puerta desactivada'},bindings:mBindings,modules:[part(mo.name,mo.bytes)]});
 const nM=await version(W,mv.id);
 asModule(nM,memoryDigest);
 const binding=find(nM.bindings??[],'DB','d1');
 fail(nM.exports?.StagingMemoryV2?.type==='worker'&&nM.bindings?.length===mBindings.length&&
  (binding?.database_id??binding?.id)===DB&&find(nM.bindings,'D06_VERIFIER','service')?.service===B&&
  ['D06_BRIDGE_TOKEN','RECEIPT_SECRET'].every(x=>find(nM.bindings,x,'secret_text'))&&
  find(nM.bindings,'MEMORY_V2_TEST_ONLY','plain_text')?.text==='true'&&find(nM.bindings,'D06_INTERNAL_STAGING_ENABLED','plain_text')?.text==='false','TEST_BINDINGS_NOT_VERIFIED');
 await deploy(B,ba,bv.id);console.log(JSON.stringify({bridge:B,version:bv.id,sha256:brHash,typed:true}));
 await deploy(W,ma,mv.id);console.log(JSON.stringify({test_worker:W,version:mv.id,db_synthetic_bound:true,bridge_bound:true,case_access:false}));
}
main().catch(e=>{console.error(/^[A-Z0-9_]+$/.test(e.message)?e.message:'UNCLASSIFIED_FAILURE');process.exitCode=1;});
