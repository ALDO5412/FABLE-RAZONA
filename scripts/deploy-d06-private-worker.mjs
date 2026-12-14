import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
const source='5754bc6409a04ec62862f305407c4c7faefa277c';
const name='fable-memory-v2-d06-test';
const tag='fable-d06-private-test';
const base='https://api.cloudflare.com/client/v4';
const root=base+'/accounts/3543787b81dd7a1931a127706f3b1848';
const worker='/workers/workers/'+name;
const deployments='/workers/scripts/'+name+'/deployments';
const token=(process.env.D06_WORKER_PROVISION_TOKEN||'').trim();
function requireFact(ok,label) { if(!ok) throw Error(label); }
async function cf(label,path,{body,missing=false}={}) {
 const res=await fetch((path==='/user/tokens/verify'?base:root)+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(26000),
   headers:{authorization:'Bearer '+token,accept:'application/json',...(body?{'content-type':'application/json'}:{})},
   body:body&&JSON.stringify(body)});
 const raw=await res.text();
 requireFact(raw.length<4000000,label+'_OVERSIZE');
 let value;
 try {value=JSON.parse(raw);} catch {throw Error(label+'_HTTP_'+res.status);}
 const codes=(Array.isArray(value.errors)?value.errors:[]).map(x=>x.code).filter(Number.isInteger);
 if(missing && res.status===404 && !codes.includes(7003)) return null;
 if(!res.ok)console.log(JSON.stringify({step:label,http:res.status,cloudflare_edge:res.headers.has('cf-ray'),auth_errors:codes}));
 requireFact(res.ok&&value.success===true&&value.result!==undefined,label+'_HTTP_'+res.status+'_CODE_'+codes.join('_'));
 return value.result;
}
function verifyPrivate(meta) {
 requireFact(meta?.name===name && meta.tags?.includes(tag),'TARGET_NOT_OWNED_BY_THIS_ROLLOUT');
 requireFact(meta.subdomain?.enabled===false && meta.subdomain?.previews_enabled===false,'PRIVATE_SUBDOMAIN_NOT_VERIFIED');
 requireFact((meta.references?.domains??[]).length===0,'CUSTOM_DOMAIN_PRESENT');
}
const hash=b=>createHash('sha256').update(b).digest('hex');
async function deploy(){
 requireFact(process.env.GITHUB_REPOSITORY==='ALDO5412/FABLE-RAZONA' &&
    process.env.GITHUB_REF==='refs/heads/test/d06-private-worker-authorized' && process.env.GITHUB_EVENT_NAME==='push','UNEXPECTED_EXECUTION_CONTEXT');
 requireFact(token,'CLOUDFLARE_MANAGEMENT_TOKEN_MISSING');
 requireFact(/^(?:[A-Za-z0-9_-]{40}|cf(?:ut|at)_[A-Za-z0-9_-]{40,64})$/.test(token),'D06_VALUE_NOT_CLOUDFLARE_API_TOKEN_FORMAT');
 let tokenStatus;
 if(token.startsWith('cfat_')) tokenStatus=await cf('VERIFY_ACCOUNT_TOKEN','/tokens/verify');
 else tokenStatus=await cf('VERIFY_USER_TOKEN','/user/tokens/verify');
 requireFact(tokenStatus?.status==='active','CLOUDFLARE_TOKEN_NOT_ACTIVE');
 console.log('CLOUDFLARE_TOKEN_VERIFIED_ACTIVE');
 const files=(await readdir('.d06-private-bundle')).filter(n=>/\.(?:js|mjs|wasm)$/.test(n));
 requireFact(files.length===1 && files[0]==='canonical-entrypoint.js','UNEXPECTED_BUILD_OUTPUT');
 const module=files[0], bytes=await readFile('.d06-private-bundle/'+module);
 requireFact(bytes.length>0&&bytes.length<1000000&&bytes.toString().includes('StagingMemoryV2'),'INVALID_BUNDLE');
 const sha=hash(bytes), marker='CANONICAL:'+source+' SHA256:'+sha;
 let meta=await cf('LOOKUP',worker,{missing:true});
 if(meta===null){
   meta=await cf('CREATE','/workers/workers',{body:{name,tags:[tag],logpush:false,
       subdomain:{enabled:false,previews_enabled:false},observability:{enabled:false}}});
   console.log('PRIVATE_WORKER_CREATED');
 }
 verifyPrivate(meta);
 meta=await cf('READBACK_PRIVATE',worker);
 verifyPrivate(meta);
 console.log('SUBDOMAIN_AND_VERSION_PREVIEWS_DISABLED');
 const existing = await cf('CHECK_DEPLOYMENTS',deployments,{missing:true});
 const rows = existing === null ? [] : (Array.isArray(existing)?existing:existing?.deployments);
 requireFact(Array.isArray(rows),'DEPLOYMENTS_NOT_VERIFIABLE');
 let version;
 if(rows.length){
   const active=rows[0]?.versions;
   requireFact(active?.length===1&&active[0].percentage===100,'UNEXPECTED_ACTIVE_VERSIONS');
   version=active[0].version_id;
 }else{
   const created=await cf('UPLOAD_CANONICAL',worker+'/versions',{body:{
     main_module:module, compatibility_date:'2026-10-01',
     exports:{default:{type:'worker',state:'created'},StagingMemoryV2:{type:'worker',state:'created'}},
     annotations:{'workers/message':marker,'workers/tag':'d06-test-dark'},
     bindings:[
       {name:'MEMORY_V2_TEST_ONLY',type:'plain_text',text:'true'},
       {name:'D06_INTERNAL_STAGING_ENABLED',type:'plain_text',text:'false'}
     ],
     modules:[{name:module,content_type:'application/javascript+module',content_base64:bytes.toString('base64')}]
   }});
   version=created.id;
   requireFact(/^[a-f0-9-]{36}$/i.test(version),'INVALID_CREATED_VERSION');
   console.log('PRIVATE_CANONICAL_VERSION_UPLOADED '+version);
 }
 requireFact(/^[a-f0-9-]{36}$/i.test(version),'INVALID_VERSION_ID');
 const ver=await cf('READBACK_VERSION',worker+'/versions/'+version+'?include=modules');
 requireFact(ver.annotations?.['workers/message']===marker,'CANONICAL_SOURCE_ATTESTATION_DIFFERS');
 requireFact(ver.exports?.StagingMemoryV2?.type==='worker','NAMED_ENTRY_NOT_CONFIRMED');
 requireFact(ver.bindings?.length===2 && ver.bindings.every(x=>x.type==='plain_text') &&
  ver.bindings.some(x=>x.name==='MEMORY_V2_TEST_ONLY'&&x.text==='true') &&
  ver.bindings.some(x=>x.name==='D06_INTERNAL_STAGING_ENABLED'&&x.text==='false'),'UNEXPECTED_VERSION_BINDINGS');
 const uploaded=ver.modules?.find(m=>m.name===module)?.content_base64;
 requireFact(typeof uploaded==='string'&&hash(Buffer.from(uploaded,'base64'))===sha,'MODULE_BYTES_DIFFER_OR_UNAVAILABLE');
 if(!rows.length){
   await cf('DEPLOY_TEST_ONLY',deployments,{body:{strategy:'percentage',versions:[{version_id:version,percentage:100}]}});
 }
 const check = await cf('READBACK_DEPLOYMENT',deployments);
 const versions=(Array.isArray(check)?check:check?.deployments)?.[0]?.versions;
 requireFact(versions?.length===1&&versions[0].version_id===version&&versions[0].percentage===100,'ACTIVE_VERSION_NOT_VERIFIED');
 verifyPrivate(await cf('VERIFY_PRIVATE_AFTER_DEPLOY',worker));
 console.log(JSON.stringify({worker:name,version,sha256:sha,source,public_urls:false,case_access:false,deployed:true}));
}
deploy().catch(error=>{const msg=error?.message||'';console.error(/^[A-Z0-9_]+$/.test(msg)?msg:'UNCLASSIFIED_DEPLOYMENT_ERROR');process.exitCode=1;});
