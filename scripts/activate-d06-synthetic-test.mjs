import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
const E=process.env,W='fable-memory-v2-d06-test',S='fable-razona-staging',B='fable-razona-d06-staging';
const acct='3543787b81dd7a1931a127706f3b1848',db='8a709ce2-4f73-4b8f-a7d9-92979bcb623a';
const appID='7e8bcd26-928b-49fd-bec1-20cc23238b72',tokenID='32791ef1-f2a3-4e84-8ea0-503b2f0e4632';
const origin='https://fable-razona-staging.aldofloresp.workers.dev',team='odd-hat-efa1.cloudflareaccess.com';
const w=n=>'/workers/workers/'+n,d=n=>'/workers/scripts/'+n+'/deployments';
const before={[W]:'1aa762b0-3f81-4c2d-a31a-ad3e39fb59ce',[S]:'2e73fbe9-9807-444c-8f84-a01681ed0152'};
const hashes={[W]:'9f9a50489a7fd258e540c6d92bfd97ba447618d1e67de81feb3960a99b6f72d9',[S]:'e07cb4642ec88c1b0d2898a22256ebdc1adf5ee42297586ff8da725ebaeca14d'};
const isUUID=x=>/^[a-f0-9-]{36}$/.test(x||'');
const must=(x,label)=>{if(!x)throw Error(label);};
const hash=b=>createHash('sha256').update(b).digest('hex');
const pick=(bs,n,t)=>bs?.find(x=>x.name===n&&x.type===t);
const str=(name,text)=>({name,type:'plain_text',text});
async function cf(label,path,body,key=E.D06_WORKER_PROVISION_TOKEN){
 const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+acct+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(25000),headers:{authorization:'Bearer '+key,accept:'application/json',...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body)});
 let j;try{j=await r.json();}catch{throw Error(label+'_HTTP_'+r.status);}
 must(r.ok&&j.success===true,label+'_HTTP_'+r.status+'_CODE_'+(j.errors??[]).map(x=>x.code).filter(Number.isInteger).join('_'));
 return j.result;
}
async function active(n){const r=await cf('READ_ACTIVE',d(n)); const vs=(Array.isArray(r)?r:r.deployments)?.[0]?.versions;
 must(vs?.length===1&&vs[0].percentage===100&&isUUID(vs[0].version_id),'AMBIGUOUS_ACTIVE_VERSION');return vs[0].version_id;}
async function version(n,v){must(isUUID(v),'INVALID_VERSION');return cf('READ_BUNDLED_VERSION',w(n)+'/versions/'+v+'?include=modules');}
function bytes(v,n){
 const modules=v.modules?.filter(x=>/javascript/.test(x.content_type||''));must(modules?.length===1&&modules[0]?.content_base64,'MODULE_UNVERIFIED');
 must(hash(Buffer.from(modules[0].content_base64,'base64'))===hashes[n],'DEPLOYED_CODE_HASH_DIFFERS');return modules[0];
}
function checkPrivate(info){
 must(info.name===W&&info.subdomain?.enabled===false&&info.subdomain?.previews_enabled===false
  &&(info.references?.domains??[]).length===0&&(info.references?.workers??[]).every(x=>x.name===S),'PRIVATE_TEST_BOUNDARY_UNVERIFIED');
}
async function showAccess(){
 const a=await cf('ACCESS_APPLICATION','/access/apps/'+appID,undefined,E.AUDIT_TOKEN);
 const p=await cf('ACCESS_POLICIES','/access/apps/'+appID+'/policies?per_page=100',undefined,E.AUDIT_TOKEN);
 must(a.name==='FABLE RAZONA STAGING'&&a.id===appID&&/^[a-f0-9]{64}$/.test(a.aud),'STAGING_ACCESS_DESTINATION_UNVERIFIED');
 must(p.some(x=>x.name==='FABLE-RAZONA-STAGING-SOLO-ALDO'&&x.decision==='allow'),'HUMAN_POLICY_CHANGED');
 const machine=p.filter(x=>x.decision==='non_identity');
 must(machine.length===1&&machine[0].name==='FABLE-D06-STAGING-CI-SERVICE-AUTH'&&machine[0].include?.length===1&&
  machine[0].include[0]?.service_token?.token_id===tokenID&&!p.some(x=>x.decision==='bypass'),'STRICT_SERVICE_POLICY_UNVERIFIED');
 const anonymous=await fetch(origin+'/v2/memory?case_id=TEST-D06-STAGING-CI',{redirect:'manual',signal:AbortSignal.timeout(15000)});
 let actual;try{actual=new URL(anonymous.headers.get('location'));}catch{}
 must(anonymous.status===302&&actual?.protocol==='https:'&&actual.hostname===team,'STAGING_ANONYMOUS_ACCESS_NOT_REDIRECTED');
 const s=await cf('STAGING_ORIGIN_METADATA',w(S));
 must(s.name===S&&new URL(s.subdomain.url).origin===origin,'STAGING_ORIGIN_UNVERIFIED');
 console.log('STAGING_PRECISE_SERVICE_POLICY_VERIFIED');
 return a.aud;
}
async function upload(n,baseline,old,newbindings){
 const module=bytes(old,n);
 const metadata={main_module:module.name,compatibility_date:old.compatibility_date,compatibility_flags:old.compatibility_flags??[],
  annotations:{'workers/message':'Activación acotada D06 synthetic TEST con reversión automatizada'},
  bindings:[...old.bindings.filter(x=>!newbindings.some(y=>y.name===x.name)).map(x=>({name:x.name,type:'inherit',version_id:baseline})),...newbindings],
  modules:[{name:module.name,content_type:module.content_type,content_base64:module.content_base64}]};
 if(n===W) metadata.exports={default:{type:'worker',state:'created'},StagingMemoryV2:{type:'worker',state:'created'}};
 const next=await cf('UPLOAD_TEST_SCOPED_CONFIG',w(n)+'/versions',metadata);
 const read=await version(n,next.id);bytes(read,n);
 must(newbindings.every(y=>pick(read.bindings,y.name,y.type)?.text===y.text)&&
  old.bindings.filter(x=>!newbindings.some(y=>y.name===x.name)).every(x=>pick(read.bindings,x.name,x.type))&&read.bindings.length===metadata.bindings.length,'CONFIG_READBACK_DIFFERS');
 return next.id;
}
async function swap(n,from,to){
 const current=await active(n);
 if(current===to)return;
 must(current===from&&isUUID(to),'ACTIVE_VERSION_CHANGED_EXTERNALLY');
 if(n===W)checkPrivate(await cf('VERIFY_PRIVATE_BEFORE_SWAP',w(W)));
 await cf('SET_ONLY_TEST_DEPLOYMENT',d(n),{strategy:'percentage',versions:[{version_id:to,percentage:100}]});
 must(await active(n)===to,'DEPLOYMENT_NOT_CONFIRMED');
}
async function activate(){
 must(/^[a-f0-9]{32}\.access$/.test(E.STAGING_CLIENT_ID||'')&&E.STAGING_CLIENT_SECRET?.length>=32&&E.AUDIT_TOKEN,'TEST_MACHINE_CREDENTIALS_UNAVAILABLE');
 await Promise.all([active(W).then(v=>must(v===before[W],'PRIVATE_TEST_BASELINE_CHANGED')),active(S).then(v=>must(v===before[S],'STAGING_BASELINE_CHANGED'))]);
 checkPrivate(await cf('READ_PRIVATE_WORKER',w(W)));
 const aud=await showAccess();
 const [x,y,z]=await Promise.all([version(W,before[W]),version(S,before[S]),cf('READ_CANONICAL_HUMAN_AUDIENCE','/workers/scripts/fable-memory-v2-canonical/settings')]);
 const ha=pick(z.bindings,'ACCESS_AUD','plain_text')?.text;
 const D=pick(x.bindings,'DB','d1');
 must((D?.id??D?.database_id)===db&&pick(x.bindings,'D06_VERIFIER','service')?.service===B&&
   pick(x.bindings,'RECEIPT_SECRET','secret_text')&&pick(x.bindings,'D06_BRIDGE_TOKEN','secret_text')&&
   pick(x.bindings,'MEMORY_V2_TEST_ONLY','plain_text')?.text==='true','SYNTHETIC_BINDINGS_UNVERIFIED');
 must(ha&&ha!==aud&&pick(y.bindings,'ACCESS_AUD','plain_text')?.text===aud&&
   pick(y.bindings,'MEMORY_V2_CANONICAL_TEST','service')?.service===W&&pick(y.bindings,'MEMORY_V2_CANONICAL_TEST','service')?.entrypoint==='StagingMemoryV2','STAGING_AUDIENCE_OR_LINK_DIFFERS');
 const machine=await fetch(origin+'/v2/memory?case_id=TEST-D06-STAGING-CI',{headers:{'CF-Access-Client-Id':E.STAGING_CLIENT_ID,'CF-Access-Client-Secret':E.STAGING_CLIENT_SECRET},redirect:'error',signal:AbortSignal.timeout(15000)});
 let deny;try{deny=await machine.json();}catch{}
 must(machine.status===401&&deny?.error==='UNAUTHORIZED','MACHINE_PREFLIGHT_NOT_VERIFIED_HTTP_'+machine.status);
 console.log('MACHINE_ACCESS_ACCEPTED_HUMAN_ROUTE_DENIED');
 const mw=await upload(W,before[W],x,[str('ACCESS_TEAM_DOMAIN',team),str('ACCESS_AUD',ha),str('ACCESS_ALLOWED_EMAIL','d06-test-no-human@example.invalid'),
 str('ACCESS_STAGING_MACHINE_ONLY','true'),str('D06_STAGING_INGRESS_AUD',aud),str('ACCESS_STAGING_MACHINE_CLIENT_ID',E.STAGING_CLIENT_ID),str('D06_INTERNAL_STAGING_ENABLED','true')]);
 const sw=await upload(S,before[S],y,[str('D06_STAGING_GATEWAY_ENABLED','true')]);
 const target={[W]:mw,[S]:sw};
 await writeFile(E.TEST_ROLLOUT,JSON.stringify(target),{flag:'wx',mode:0o600});
 await swap(W,before[W],mw);await swap(S,before[S],sw);
 console.log(JSON.stringify({synthetic_activation:true,worker_version:mw,staging_version:sw,case_scope:'TEST-D06-STAGING-CI'}));
}
async function rollback(){
 let journal;try{journal=JSON.parse(await readFile(E.TEST_ROLLOUT,'utf8'));}catch{console.log('NO_DEPLOYMENT_TO_ROLL_BACK');return;}
 must(Object.keys(journal).length===2&&isUUID(journal[W])&&isUUID(journal[S]),'INVALID_ROLLBACK_JOURNAL');
 const res=await Promise.allSettled([swap(S,journal[S],before[S])]);
 const second=await Promise.allSettled([swap(W,journal[W],before[W])]);
 must([...res,...second].every(x=>x.status==='fulfilled'),'ROLLBACK_REQUIRES_REVIEW');
 console.log('TEST_ACCESS_RESTORED_CLOSED');
}
async function main(){
 must(E.GITHUB_REPOSITORY==='ALDO5412/FABLE-RAZONA'&&E.GITHUB_REF==='refs/heads/test/d06-synthetic-persistence-acceptance'&&E.GITHUB_EVENT_NAME==='push'&&E.D06_WORKER_PROVISION_TOKEN&&E.TEST_ROLLOUT,'WORKFLOW_SCOPE_INVALID');
 if(process.argv[2]==='activate')await activate();
 else if(process.argv[2]==='rollback')await rollback();
 else throw Error('MODE');
}
main().catch(e=>{console.error(/^[A-Z0-9_]+$/.test(e.message)?e.message:'UNCLASSIFIED');process.exitCode=1;});
