import {boundedText} from "../../src/d07-storage.js";
import {D06_POLICY_VERSION,D06_POLICY_SHA256,D06_VERIFIER_VERSION} from "../../src/d06-mediation.js";
interface Env {
 D06_NONCES?:D1Database;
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
    const signed=JSON.parse(input.token).payload;
    if(!env.D06_NONCES || !/^[A-Za-z0-9_-]{16,128}$/.test(signed?.attestation_nonce||"") || signed.principal_sub!==input.principal_sub
      || typeof signed.issued_at!=="number" || typeof signed.expires_at!=="number" || !Number.isFinite(signed.issued_at) || !Number.isFinite(signed.expires_at)
      || signed.issued_at>Date.now()/1000 || signed.issued_at<Date.now()/1000-60 || signed.expires_at<=Date.now()/1000 || signed.expires_at>signed.issued_at+60)return deny();
    // Python already authenticated this exact token. Consume its signed nonce globally before returning PASS.
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([signed.principal_sub,signed.attestation_nonce])))),b=>b.toString(16).padStart(2,"0")).join("");
    const claimed=await env.D06_NONCES.prepare("INSERT INTO d06_nonces(nonce_hash,expires_at) VALUES(?,?) ON CONFLICT(nonce_hash) DO NOTHING").bind(digest,signed.expires_at).run();
    if(claimed.meta.changes!==1)return deny();
    return Response.json({status:"PASS",...Object.fromEntries(fields.map(k=>[k,result[k]]))},{headers:{"cache-control":"no-store"}});
   };
   const timeout=new Promise<Response>(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(deny());},BRIDGE_TIMEOUT_MS);});
   return await Promise.race([execute(),timeout]);
  }catch{return deny();}
  finally{clearTimeout(timer);}
 }
};
