// The host owns the binding; request data can never select a verifier or policy.
export const D06_POLICY_VERSION = "4.3.2-rc.1";
export const D06_POLICY_SHA256 = "59e8c6ad3c771dcc3ee48737b78827435e300f3d752a0f8952d910f2a2dce647";
export const D06_VERIFIER_VERSION = "d06-2";
export const D06_TIMEOUT_MS = 2000;
export interface MediationEnv { D06_VERIFIER?: Pick<Fetcher, "fetch">; D06_BRIDGE_TOKEN?: string }

// Reference d06-2 transport normalization. Never use excluded headers for authorization.
const excluded = new Set(["x-fable-verification","forwarded","via","host","connection","keep-alive","proxy-authenticate","proxy-authorization","te","trailer","transfer-encoding","upgrade","content-length","accept","accept-language","accept-encoding","user-agent","sec-fetch-mode","cdn-loop","true-client-ip","x-real-ip","x-request-id","traceparent","tracestate"]);
const encoder = new TextEncoder();
export type Permission = "MEMORY_READ"|"MEMORY_WRITE"|"MEMORY_HISTORY"|"MEMORY_SEARCH"|"MEMORY_INFERENCE";
export interface MemoryScope {case_id:string; permissions:Permission[]}
// Classify from the exact request, never from a caller-supplied permission.
export async function memoryScope(request:Request):Promise<MemoryScope|null>{
 const url=new URL(request.url);
 if(url.pathname!=="/v2/memory")return null;
 let case_id:unknown, permissions:Permission[];
 if(request.method==="GET"){
  if(url.searchParams.getAll("case_id").length!==1)return null;
  case_id=url.searchParams.get("case_id");
  permissions=url.searchParams.has("revision")?["MEMORY_HISTORY"]:["MEMORY_READ"];
 }else if(request.method==="POST"){
  if(url.search||request.headers.get("content-type")?.split(";")[0].trim()!=="application/json")return null;
  const raw=await request.clone().text();if(raw.length>32768)return null;
  const b=JSON.parse(raw);if(!b||typeof b!=="object"||Array.isArray(b))return null;
  case_id=b.case_id;
  if(b.action==="semantic_embed")permissions=["MEMORY_INFERENCE","MEMORY_WRITE"];
  else if(b.action==="semantic_text_search")permissions=["MEMORY_INFERENCE","MEMORY_SEARCH"];
  else if(b.action==="semantic_search")permissions=["MEMORY_SEARCH"];
  else if(!Object.hasOwn(b,"action"))permissions=["MEMORY_WRITE"];
  else return null;
 }else return null;
 if(typeof case_id!=="string"||!/^TEST-[A-Z0-9_-]{4,60}$/.test(case_id))return null;
 return {case_id,permissions};
}

async function digest(bytes: Uint8Array): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer)), b => b.toString(16).padStart(2,"0")).join("");
}
export async function requestDigest(request: Request): Promise<string> {
  // Bind all effect-relevant headers and exact body bytes, not just the URL.
  const entries: [string,string][] = [];
  request.headers.forEach((value,name) => { if (!excluded.has(name) && !name.startsWith("cf-") && !name.startsWith("x-forwarded-")) entries.push([name,value]); });
  entries.sort(([a],[b]) => a<b?-1:a>b?1:0);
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
  return digest(encoder.encode(JSON.stringify(["D06_REQUEST_CONTEXT_V2",request.method,request.url,entries,await digest(bytes)])));
}

export async function mediate(request: Request, env: MediationEnv, principalSub: string): Promise<Response | null> {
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
      return result?.status==="PASS" && Object.entries(context).every(([key,value])=>result[key]===value)
       && decision?.case_id===scope.case_id
       && Number.isFinite(decision.issued_at) && Number.isFinite(decision.expires_at)
       && decision.issued_at<=now && decision.issued_at>=now-60 && decision.expires_at>now && decision.expires_at<=decision.issued_at+60
       && Array.isArray(decision.permissions) && decision.permissions.length===scope.permissions.length
       && new Set(decision.permissions).size===scope.permissions.length
       && scope.permissions.every(p=>decision.permissions.includes(p));
    };
    const timeout = new Promise<false>(resolve => { timer=setTimeout(() => {controller.abort();resolve(false);},D06_TIMEOUT_MS); });
    return await Promise.race([check(),timeout]) ? null : deny();
  } catch { return deny(); }
  finally { clearTimeout(timer); }
}
