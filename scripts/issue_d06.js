// Trusted administrative issuer only. No HTTP endpoint and no key in arguments.
import {createHmac} from "node:crypto";
import {pathToFileURL} from "node:url";
import {requestDigest,memoryScope,D06_POLICY_VERSION,D06_POLICY_SHA256,D06_VERIFIER_VERSION} from "../src/d06-context.mjs";
export const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==="object"&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:a>b?1:0)):x);
export async function issueD06(request,{principalSub,envelope,memoryGrant,signingKey,now=Math.floor(Date.now()/1000),ttl=30}) {
 if(typeof signingKey!=="string" || Buffer.byteLength(signingKey)<32 || !principalSub ||
    !envelope || !Number.isInteger(now) || !Number.isInteger(ttl) || ttl<1 || ttl>60)
  throw Error("INVALID_ISSUER_INPUT");
 const scope=await memoryScope(request);
 if(!scope || !memoryGrant || memoryGrant.principal_sub!==principalSub || memoryGrant.case_id!==scope.case_id ||
    !Array.isArray(memoryGrant.permissions) || memoryGrant.permissions.length!==scope.permissions.length ||
    new Set(memoryGrant.permissions).size!==scope.permissions.length || !scope.permissions.every(p=>memoryGrant.permissions.includes(p)))
  throw Error("MEMORY_GRANT_REQUIRED");
 if(envelope.case_id!==scope.case_id)throw Error("CASE_MISMATCH");
 const payload={memory_authorization:{...scope,issued_at:now,expires_at:now+ttl},request_sha256:await requestDigest(request),principal_sub:principalSub,
  policy_version:D06_POLICY_VERSION,policy_sha256:D06_POLICY_SHA256,verifier_version:D06_VERIFIER_VERSION,
  issued_at:now,expires_at:now+ttl,envelope};
 return {payload,signature:createHmac("sha256",signingKey).update(canonical(payload)).digest("hex")};
}
export async function main(){
 let raw="";for await(const chunk of process.stdin){raw+=chunk;if(Buffer.byteLength(raw)>2097152)throw Error("INPUT_LIMIT");}
 const input=JSON.parse(raw),url=new URL(input.url);
 if(url.protocol!=="https:" || url.username || url.password || url.hash)throw Error("INVALID_URL");
 const body=input.body_base64===undefined?undefined:Buffer.from(input.body_base64,"base64");
 const request=new Request(url,{method:input.method||"GET",headers:input.headers,body});
 // This tool signs a reviewed envelope; it never fabricates one or authenticates
 // an arbitrary caller. FableGuard still executes on the private Python host.
 const token=await issueD06(request,{principalSub:input.principal_sub,envelope:input.envelope,memoryGrant:input.memory_grant,signingKey:process.env.D06_SIGNING_KEY});
 process.stdout.write(JSON.stringify(token));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error("D06 issuance failed; no token issued");process.exitCode=1;});
