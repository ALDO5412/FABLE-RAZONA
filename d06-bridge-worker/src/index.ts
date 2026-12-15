async function boundedText(body:ReadableStream<Uint8Array>|null,limit:number):Promise<string>{
 if(!body)throw Error("BODY_REQUIRED");
 const reader=body.getReader(), decoder=new TextDecoder();let size=0, text="";
 for(;;){const p=await reader.read();if(p.done)break;size+=p.value.length;if(size>limit){void reader.cancel();throw Error("BODY_LIMIT");}text+=decoder.decode(p.value,{stream:true});}
 return text+decoder.decode();
}
import {D06_POLICY_VERSION,D06_POLICY_SHA256,D06_VERIFIER_VERSION} from "../../src/d06-context.mjs";
interface Env {
 D06_BRIDGE_TOKEN?:string;
 PYTHON_VERIFIER_URL?:string;
 PYTHON_VERIFIER_TOKEN?:string;
 PYTHON_ACCESS_CLIENT_ID?:string;
 PYTHON_ACCESS_CLIENT_SECRET?:string;
}
const fields=["request_sha256","principal_sub","nonce","policy_version","policy_sha256","verifier_version"] as const;
const deny=(status=403)=>Response.json({status:"FAIL"},{status,headers:{"cache-control":"no-store"}});
const BRIDGE_TIMEOUT_MS=1500;
export default {
 async fetch(request:Request,env:Env):Promise<Response>{
  if(new URL(request.url).pathname!=="/verify")return deny(404);
  if(request.method!=="POST")return deny(405);
  if(!env.D06_BRIDGE_TOKEN || env.D06_BRIDGE_TOKEN.length<32)return deny(503);
  if(request.headers.get("authorization")!=="Bearer "+env.D06_BRIDGE_TOKEN)return deny(401);
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  try {
   const endpoint=new URL(env.PYTHON_VERIFIER_URL||"");
   if(endpoint.protocol!=="https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash
     || endpoint.pathname!=="/verify" || !env.PYTHON_VERIFIER_TOKEN || env.PYTHON_VERIFIER_TOKEN.length<32
     || Boolean(env.PYTHON_ACCESS_CLIENT_ID)!==Boolean(env.PYTHON_ACCESS_CLIENT_SECRET))return deny(503);
   const execute=async()=>{
    const input=JSON.parse(await boundedText(request.body,524288));
    if(!input || Object.keys(input).some(k=>!["token",...fields].includes(k as any))
      || typeof input.token!=="string" || !input.token || input.token.length>262144
      || !fields.every(k=>typeof input[k]==="string" && input[k].length>0 && input[k].length<=256)
      || !/^[0-9a-f]{64}$/.test(input.request_sha256) || input.policy_version!==D06_POLICY_VERSION
      || input.policy_sha256!==D06_POLICY_SHA256 || input.verifier_version!==D06_VERIFIER_VERSION)return deny();
    const headers:Record<string,string>={"content-type":"application/json",authorization:"Bearer "+env.PYTHON_VERIFIER_TOKEN};
    if(env.PYTHON_ACCESS_CLIENT_ID){headers["CF-Access-Client-Id"]=env.PYTHON_ACCESS_CLIENT_ID;headers["CF-Access-Client-Secret"]=env.PYTHON_ACCESS_CLIENT_SECRET!;}
    const response=await fetch(endpoint.href,{method:"POST",redirect:"manual",signal:controller.signal,headers,body:JSON.stringify(input)});
    if(response.status!==200)return deny();
    const result=JSON.parse(await boundedText(response.body,8192));
    if(result?.status!=="PASS" || !fields.every(k=>result[k]===input[k]))return deny();
    const grant=result.memory_authorization;
    const now=Date.now()/1000;
    const allowed=["MEMORY_READ","MEMORY_WRITE","MEMORY_HISTORY","MEMORY_SEARCH","MEMORY_INFERENCE","LEGAL_VALIDATE","DRIVE_READ"];
    if(!grant || typeof grant.case_id!=="string" || !/^TEST-[A-Z0-9_-]{4,60}$/.test(grant.case_id)
      || !Array.isArray(grant.permissions) || !grant.permissions.length || new Set(grant.permissions).size!==grant.permissions.length
      || !grant.permissions.every((p:unknown)=>typeof p==="string"&&allowed.includes(p))
      || !Number.isFinite(grant.issued_at)||!Number.isFinite(grant.expires_at)||grant.issued_at>now||grant.issued_at<now-60||grant.expires_at<=now||grant.expires_at>grant.issued_at+60)return deny();
    if(grant.permissions.includes("DRIVE_READ") && (!/^TEST-FS-[A-Z0-9_-]{4,52}$/.test(grant.case_id)||grant.permissions.length!==3||!["MEMORY_READ","MEMORY_WRITE","DRIVE_READ"].every(p=>grant.permissions.includes(p))))return deny();
    const legal=grant.permissions.includes("LEGAL_VALIDATE"), decision=result.legal_decision;
    if(legal && (grant.permissions.length!==1 || !decision || Object.keys(decision).sort().join(",")!=="envelope_sha256,outcome,output_sha256,sources_sha256" || !["PASS","FAIL"].includes(decision.outcome) || !["envelope_sha256","output_sha256","sources_sha256"].every(k=>typeof decision[k]==="string" && /^[0-9a-f]{64}$/.test(decision[k]))))return deny();
    if(!legal && decision!==undefined)return deny();
    return Response.json({status:"PASS",memory_authorization:grant,...(legal?{legal_decision:decision}:{}),...Object.fromEntries(fields.map(k=>[k,result[k]]))},{headers:{"cache-control":"no-store"}});
   };
   const timeout=new Promise<Response>(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(deny());},BRIDGE_TIMEOUT_MS);});
   return await Promise.race([execute(),timeout]);
  }catch{return deny();}
  finally{clearTimeout(timer);}
 }
};
