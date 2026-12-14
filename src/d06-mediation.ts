import {verifiedAuthorization,type Authorization} from "./d06-authorization.js";
import {requestDigest,D06_POLICY_VERSION,D06_POLICY_SHA256,D06_VERIFIER_VERSION} from "./d06-context.mjs";
export {requestDigest,D06_POLICY_VERSION,D06_POLICY_SHA256,D06_VERIFIER_VERSION};
export const D06_TIMEOUT_MS=2000;
export interface MediationEnv { D06_VERIFIER?: Pick<Fetcher,"fetch">; D06_BRIDGE_TOKEN?:string }
export async function mediate(request: Request, env: MediationEnv, principalSub: string): Promise<Response | Authorization> {
  const deny = () => Response.json({ok:false,error:"D06_VERIFICATION_DENIED"}, {status:403,headers:{"cache-control":"no-store"}});
  const token = request.headers.get("x-fable-verification");
  if (!token || token.length > 262144 || !env.D06_VERIFIER) return deny();
  const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const check = async () => {
      const request_sha256 = await requestDigest(request);
      const nonce = crypto.randomUUID();
      const context = {request_sha256,principal_sub:principalSub,nonce,
        policy_version:D06_POLICY_VERSION,policy_sha256:D06_POLICY_SHA256,verifier_version:D06_VERIFIER_VERSION};
      const response = await env.D06_VERIFIER!.fetch(new Request("https://d06.internal/verify", {
        method:"POST",redirect:"manual",signal:controller.signal,
        headers:{"content-type":"application/json",...(env.D06_BRIDGE_TOKEN?{authorization:"Bearer "+env.D06_BRIDGE_TOKEN}:{})},body:JSON.stringify({token,...context})
      }));
      if (response.status !== 200) return false;
      // Bound the entire response, including slow/malformed response bodies, by the deadline below.
      const reader = response.body?.getReader(); if (!reader) return false;
      let text="",size=0; const decoder = new TextDecoder();
      for (;;) { const p=await reader.read(); if(p.done)break; size+=p.value.length;
        if(size>8192){await reader.cancel();return false;} text+=decoder.decode(p.value,{stream:true}); }
      text+=decoder.decode();
      const result = JSON.parse(text);
      return Object.entries(context).every(([key,value]) => result[key] === value) ? verifiedAuthorization(result) : null;
    };
    const timeout = new Promise<false>(resolve => { timer=setTimeout(() => {controller.abort();resolve(false);},D06_TIMEOUT_MS); });
    return (await Promise.race([check(),timeout])) || deny();
  } catch { return deny(); }
  finally { clearTimeout(timer); }
}
