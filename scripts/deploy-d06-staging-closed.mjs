import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const E=process.env,n='fable-razona-staging',target='fable-memory-v2-d06-test',cf='https://api.cloudflare.com/client/v4/accounts/3543787b81dd7a1931a127706f3b1848',w='/workers/workers/'+n,d='/workers/scripts/'+n+'/deployments';
const chk=(x,l)=>{if(!x)throw Error(l);};
const hash=b=>createHash('sha256').update(b).digest('hex');
async function api(tag,path,body){
 const r=await fetch(cf+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(22000),headers:{authorization:'Bearer '+E.D06_WORKER_PROVISION_TOKEN,accept:'application/json',...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body)});
 let o;try{o=await r.json();}catch{throw Error(tag+'_HTTP_'+r.status);}
 chk(r.ok&&o.success===true,tag+'_HTTP_'+r.status+'_CODES_'+(o.errors??[]).map(z=>z.code).filter(Number.isInteger).join('_'));
 return o.result;
}
async function active(){const r=await api('DEPLOYMENTS',d);const z=(Array.isArray(r)?r:r?.deployments)?.[0]?.versions;
 chk(z?.length===1&&z[0].percentage===100&&/^[a-f0-9-]{36}$/.test(z[0].version_id),'ACTIVE_UNVERIFIED');
 return z[0].version_id;}
const pick=(bs,n,t)=>bs.find(b=>b.name===n&&b.type===t);
async function dependencies(){
 const t=await api('PRIVATE_DESTINATION','/workers/workers/'+target);
 chk(t.name===target&&t.subdomain?.enabled===false&&t.subdomain?.previews_enabled===false&&(t.references?.domains??[]).length===0,'TEST_DESTINATION_NOT_PRIVATE');
 const depRows=await api('TEST_ACTIVE_DEPLOYMENT','/workers/scripts/'+target+'/deployments');
 const vv=(Array.isArray(depRows)?depRows:depRows?.deployments)?.[0]?.versions;
 chk(vv?.length===1&&vv[0].percentage===100&&vv[0].version_id==='1aa762b0-3f81-4c2d-a31a-ad3e39fb59ce','EXPECTED_CLOSED_TEST_VERSION_NOT_ACTIVE');
 const s=await api('TEST_ACTIVE_RUNTIME','/workers/workers/'+target+'/versions/'+vv[0].version_id);
 chk(pick(s.bindings,'MEMORY_V2_TEST_ONLY','plain_text')?.text==='true'&&pick(s.bindings,'D06_INTERNAL_STAGING_ENABLED','plain_text')?.text==='false'&&
 pick(s.bindings,'D06_VERIFIER','service')?.service==='fable-razona-d06-staging'&&pick(s.bindings,'DB','d1')&&pick(s.bindings,'RECEIPT_SECRET','secret_text'),'TEST_LINKS_NOT_READY');
}
async function main(){
 chk(E.GITHUB_REPOSITORY==='ALDO5412/FABLE-RAZONA'&&E.GITHUB_REF==='refs/heads/test/d06-live-staging-gateway'&&E.GITHUB_EVENT_NAME==='push'&&E.D06_WORKER_PROVISION_TOKEN,'INVALID_SCOPE');
 await dependencies();
 const base=await active();chk(base==='2e73fbe9-9807-444c-8f84-a01681ed0152','STAGING_BASELINE_CHANGED');const info=await api('CURRENT_CONFIG',w+'/versions/'+base);
 const src=await readFile('.staging-closed/d07-worker.js');const digest=hash(src);
 chk(src.includes('STAGING_BINDING_REQUIRED')&&src.includes('/api/d07/memory'),'FRONTAL_BUNDLE_INCOMPLETE');
 const b=info.bindings;
 chk(pick(b,'MEMORY_V2_CANONICAL_TEST','service')?.service===target&&pick(b,'MEMORY_V2_CANONICAL_TEST','service')?.entrypoint==='StagingMemoryV2'&&
 pick(b,'D06_VERIFIER','service')?.service==='fable-razona-d06-staging'&&pick(b,'D07_STORAGE','service')?.service==='fable-razona-d07-storage-staging'&&
 (pick(b,'FABLE_DB','d1')?.database_id??pick(b,'FABLE_DB','d1')?.id)==='879cea9f-e821-4128-a248-e40ca24512e6','UNEXPECTED_STAGING_BINDINGS');
 const flag='D06_STAGING_GATEWAY_ENABLED';
 chk(pick(b,flag,'plain_text')?.text==='false','STAGING_NOT_CLOSED');
 const nw=await api('UPLOAD_STAGING_CLOSED',w+'/versions',{main_module:'d07-worker.js',compatibility_date:info.compatibility_date,
  compatibility_flags:info.compatibility_flags??[],annotations:{'workers/message':'FABLE STAGING D07 + D06 con puerta cerrada '+digest},
  bindings:b.map(x=>({name:x.name,type:'inherit',version_id:base})),
  modules:[{name:'d07-worker.js',content_type:'application/javascript+module',content_base64:src.toString('base64')}]});
 const next=await api('VERIFY_STAGING_CLOSED',w+'/versions/'+nw.id+'?include=modules');
 const code=next.modules?.find(m=>m.name==='d07-worker.js')?.content_base64;
 chk(code&&hash(Buffer.from(code,'base64'))===digest&&next.bindings.length===b.length&&
   b.every(x=>pick(next.bindings,x.name,x.type))&&pick(next.bindings,flag,'plain_text')?.text==='false','STAGING_READBACK_DIFFERS');
 chk(await active()===base,'STAGING_CHANGED_CONCURRENTLY');
 await api('DEPLOY_ONLY_CLOSED_STAGING',d,{strategy:'percentage',versions:[{version_id:nw.id,percentage:100}]});
 chk(await active()===nw.id,'ACTIVE_NOT_VERIFIED');
 console.log(JSON.stringify({worker:n,previous:base,version:nw.id,sha256:digest,gateway_enabled:false,production_changes:false}));
}
main().catch(e=>{console.error(/^[A-Z0-9_]+$/.test(e.message)?e.message:'UNCLASSIFIED');process.exitCode=1;});
