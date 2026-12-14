import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {createHash,createHmac} from 'node:crypto';
export const signingKey='synthetic-d06-test-issuer-key-at-least-32-bytes';
export const transportKey='synthetic-d06-test-transport-key-at-least-32-bytes';
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:a>b?1:0)):x);
export function attestation(context){
 const output={claims:[]},now=Date.now()/1000;
 const payload={request_sha256:context.request_sha256,principal_sub:context.principal_sub,policy_version:context.policy_version,policy_sha256:context.policy_sha256,verifier_version:context.verifier_version,issued_at:now-1,expires_at:now+30,memory_authorization:{case_id:'TEST-SERVICES-2026',permissions:['MEMORY_WRITE'],issued_at:now-1,expires_at:now+30},
  envelope:{case_id:'TEST-SERVICES-2026',state_id:'TEST-SERVICES-STATE',action_type:'ANALISIS',release_status:'CANDIDATE',product_hash:'a'.repeat(64),output,output_sha256:createHash('sha256').update(canonical(output)).digest('hex')}};
 return JSON.stringify({payload,signature:createHmac('sha256',signingKey).update(canonical(payload)).digest('hex')});
}
export async function pythonHost(){
 const processHandle=spawn(process.env.D06_PYTHON||'python',['-m','fable_runtime.mediation','--serve'],{cwd:'plugin-candidate/runtime',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1',D06_PORT:'0',D06_BIND_HOST:'127.0.0.1',D06_TRANSPORT_TOKEN:transportKey,D06_SIGNING_KEY:signingKey,D06_REVIEWER_KEY:''},stdio:['ignore','pipe','pipe']});
 const lines=createInterface({input:processHandle.stdout});
 const close=async()=>{lines.close();if(processHandle.exitCode!==null)return;await new Promise(resolve=>{processHandle.once('exit',resolve);processHandle.kill();});};
 try{
  const ready=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Python host startup timed out')),5000);
   lines.once('line',line=>{clearTimeout(timer);try{resolve(JSON.parse(line));}catch(e){reject(e);}});
   processHandle.once('error',e=>{clearTimeout(timer);reject(e);});
   processHandle.once('exit',code=>{clearTimeout(timer);reject(Error('Python host exited '+code));});
  });
  return {url:'http://127.0.0.1:'+ready.port+'/verify',close};
 }catch(e){await close();throw e;}
}
