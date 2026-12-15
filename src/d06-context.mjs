// D06 context v2: shared by Worker and trusted offline issuer.
export const D06_POLICY_VERSION = "4.3.2-rc.1";
export const D06_POLICY_SHA256 = "59e8c6ad3c771dcc3ee48737b78827435e300f3d752a0f8952d910f2a2dce647";
export const D06_VERIFIER_VERSION = "d06-2";
export const D06_CONTEXT_VERSION = "D06_REQUEST_CONTEXT_V2";
// These fields are transport metadata only. Handlers MUST NOT authorize or
// select content/storage from them. JWT identity is separately verified/bound.
// The attestation itself cannot be hashed into the message it signs.
export const D06_EXCLUDED_HEADERS = Object.freeze([
 "x-fable-verification", "forwarded", "via", "host", "connection",
 "keep-alive", "proxy-authenticate", "proxy-authorization",
 "te", "trailer", "transfer-encoding", "upgrade", "content-length",
 "accept", "accept-language", "accept-encoding", "user-agent", "sec-fetch-mode", "cdn-loop", "true-client-ip", "x-real-ip",
 "x-request-id", "traceparent", "tracestate"
]);
export function excludedHeader(name) {
 const n=name.toLowerCase();
 return n.startsWith("cf-") || n.startsWith("x-forwarded-") ||
   D06_EXCLUDED_HEADERS.includes(n);
}
const encoder=new TextEncoder();
async function digest(bytes) {
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function requestDigest(request) {
 const entries=[];
 request.headers.forEach((value,name)=>{if(!excludedHeader(name))entries.push([name.toLowerCase(),value]);});
 // Locale-independent ordering, identical on the issuer and workerd.
 entries.sort(([a],[b])=>a<b?-1:a>b?1:0);
 const reader=request.clone().body?.getReader(),chunks=[];let length=0;
 if(reader)for(;;){
  const part=await reader.read();if(part.done)break;
  length+=part.value.length;
  if(length>1048576){void reader.cancel();throw Error("BODY_LIMIT");}
  chunks.push(part.value);
 }
 const bytes=new Uint8Array(length);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 return digest(encoder.encode(JSON.stringify([D06_CONTEXT_VERSION,request.method,request.url,entries,await digest(bytes)])));
}

// Classify from the exact request, never from a caller-supplied permission.
export async function memoryScope(request){
 const url=new URL(request.url);
 if(url.pathname!=="/v2/memory")return null;
 let case_id, permissions;
 if(request.method==="GET"){
  if(url.searchParams.getAll("case_id").length!==1)return null;
  case_id=url.searchParams.get("case_id");
  permissions=url.searchParams.has("revision")?["MEMORY_HISTORY"]:["MEMORY_READ"];
 }else if(request.method==="POST"){
  if(url.search||request.headers.get("content-type")?.split(";")[0].trim()!=="application/json")return null;
  const raw=await request.clone().text();if(raw.length>32768)return null;
  const b=JSON.parse(raw);if(!b||typeof b!=="object"||Array.isArray(b))return null;
  case_id=b.case_id;
  if(b.action==="legal_validate")permissions=["LEGAL_VALIDATE"];
  else if(b.action==="fs_document_observe")permissions=["MEMORY_READ","MEMORY_WRITE","DRIVE_READ"];
  else if(b.action==="semantic_embed")permissions=["MEMORY_INFERENCE","MEMORY_WRITE"];
  else if(b.action==="semantic_text_search")permissions=["MEMORY_INFERENCE","MEMORY_SEARCH"];
  else if(b.action==="semantic_search")permissions=["MEMORY_SEARCH"];
  else if(!Object.hasOwn(b,"action"))permissions=["MEMORY_WRITE"];
  else return null;
 }else return null;
 if(typeof case_id!=="string"||!/^TEST-[A-Z0-9_-]{4,60}$/.test(case_id))return null;
 return {case_id,permissions};
}

