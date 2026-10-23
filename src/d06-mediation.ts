// The host owns the binding; request data can never select a verifier or policy.
export const D06_POLICY_VERSION = "4.3.2-rc.1";
export const D06_POLICY_SHA256 = "59e8c6ad3c771dcc3ee48737b78827435e300f3d752a0f8952d910f2a2dce647";
export const D06_VERIFIER_VERSION = "d06-1";
export const D06_TIMEOUT_MS = 2000;
export interface MediationEnv { D06_VERIFIER?: Pick<Fetcher, "fetch">; D06_BRIDGE_TOKEN?:string }

const encoder = new TextEncoder();
async function digest(bytes: Uint8Array): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer)), b => b.toString(16).padStart(2,"0")).join("");
}
export async function requestDigest(request: Request): Promise<string> {
  // Bind all effect-relevant headers and exact body bytes, not just the URL.
  const entries: [string,string][] = [];
  request.headers.forEach((value,name) => { if (!["x-fable-verification","cf-access-jwt-assertion"].includes(name)) entries.push([name,value]); });
  entries.sort(([a],[b]) => a.localeCompare(b));
  const reader = request.clone().body?.getReader();
  const chunks: Uint8Array[] = []; let length = 0;
  if (reader) for (;;) {
    const part = await reader.read(); if (part.done) break;
    length += part.value.length;
    if (length > 1048576) { await reader.cancel(); throw new Error("BODY_LIMIT"); }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(length); let offset=0;
  for (const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.length; }
  return digest(encoder.encode(JSON.stringify([request.method,request.url,entries,await digest(bytes)])));
}

export async function mediate(request: Request, env: MediationEnv, principalSub: string): Promise<Response | null> {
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
      return result?.status === "PASS" && Object.entries(context).every(([key,value]) => result[key] === value);
    };
    const timeout = new Promise<false>(resolve => { timer=setTimeout(() => {controller.abort();resolve(false);},D06_TIMEOUT_MS); });
    return await Promise.race([check(),timeout]) ? null : deny();
  } catch { return deny(); }
  finally { clearTimeout(timer); }
}
