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
