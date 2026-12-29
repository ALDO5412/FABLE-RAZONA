// The host owns the binding; request data can never select a verifier or policy.
export const D06_POLICY_VERSION = "4.3.2-rc.1";
export const D06_POLICY_SHA256 = "59e8c6ad3c771dcc3ee48737b78827435e300f3d752a0f8952d910f2a2dce647";
export const D06_VERIFIER_VERSION = "d06-2";
export const D06_TIMEOUT_MS = 2000;
export interface MediationEnv { D06_VERIFIER?: Pick<Fetcher, "fetch">; D06_BRIDGE_TOKEN?: string }

import {requestDigest,memoryScope} from "../d06-context.mjs";
export {requestDigest,memoryScope};
export type LegalDecision={outcome:"PASS"|"FAIL";envelope_sha256:string;output_sha256:string;sources_sha256:string;request_sha256:string;policy_sha256:string;policy_version:string;verifier_version:string};
export async function mediate(request: Request, env: MediationEnv, principalSub: string, onLegalDecision?: (decision:LegalDecision)=>void): Promise<Response | null> {
  const deny = () => Response.json({ok:false,error:"D06_VERIFICATION_DENIED"}, {status:403,headers:{"cache-control":"no-store"}});
  const token = request.headers.get("x-fable-verification");
  if (!token || token.length > 262144 || !env.D06_VERIFIER || !env.D06_BRIDGE_TOKEN || env.D06_BRIDGE_TOKEN.length<32 || !principalSub) return deny();
  const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const check = async () => {
      const request_sha256 = await requestDigest(request);
      const scope=await memoryScope(request);if(!scope)return false;
      const nonce = crypto.randomUUID();
      const context = {request_sha256,principal_sub:principalSub,nonce,
        policy_version:D06_POLICY_VERSION,policy_sha256:D06_POLICY_SHA256,verifier_version:D06_VERIFIER_VERSION};
      const response = await env.D06_VERIFIER!.fetch(new Request("https://d06.internal/verify", {
        method:"POST",redirect:"manual",signal:controller.signal,
        headers:{"content-type":"application/json",authorization:"Bearer "+env.D06_BRIDGE_TOKEN},body:JSON.stringify({token,...context})
      }));
      if (response.status !== 200) return false;
      // Bound the entire response, including slow/malformed response bodies, by the deadline below.
      const reader = response.body?.getReader(); if (!reader) return false;
      let text="",size=0; const decoder = new TextDecoder();
      for (;;) { const p=await reader.read(); if(p.done)break; size+=p.value.length;
        if(size>8192){await reader.cancel();return false;} text+=decoder.decode(p.value,{stream:true}); }
      text+=decoder.decode();
      const result = JSON.parse(text);
      // Binary d06-2 reference replies are deliberately insufficient.
      const decision=result?.memory_authorization;
      const now=Date.now()/1000;
      const authorized=result?.status==="PASS" && Object.entries(context).every(([key,value])=>result[key]===value)
       && decision?.case_id===scope.case_id
       && Number.isFinite(decision.issued_at) && Number.isFinite(decision.expires_at)
       && decision.issued_at<=now && decision.issued_at>=now-60 && decision.expires_at>now && decision.expires_at<=decision.issued_at+60
       && Array.isArray(decision.permissions) && decision.permissions.length===scope.permissions.length
       && new Set(decision.permissions).size===scope.permissions.length
       && scope.permissions.every(p=>decision.permissions.includes(p));
      if(!authorized)return false;
      const legal=result.legal_decision;
      if(scope.permissions.includes("LEGAL_VALIDATE")){
        if(!onLegalDecision || !legal || Object.keys(legal).sort().join(",")!=="envelope_sha256,outcome,output_sha256,sources_sha256" || !["PASS","FAIL"].includes(legal.outcome) || !["envelope_sha256","output_sha256","sources_sha256"].every(k=>typeof legal[k]==="string" && /^[0-9a-f]{64}$/.test(legal[k])))return false;
        onLegalDecision({...legal,request_sha256,policy_sha256:context.policy_sha256,policy_version:context.policy_version,verifier_version:context.verifier_version});
      }else if(legal!==undefined)return false;
      return true;
    };
    const timeout = new Promise<false>(resolve => { timer=setTimeout(() => {controller.abort();resolve(false);},D06_TIMEOUT_MS); });
    return await Promise.race([check(),timeout]) ? null : deny();
  } catch { return deny(); }
  finally { clearTimeout(timer); }
}
