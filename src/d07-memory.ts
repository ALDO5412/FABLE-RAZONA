import {assertSafeDerivedPdfState} from "./pdf-derived-record-policy.js";
import { GatewayMemoryStorage, MemoryError, boundedText, type MemoryStorage, type StoredMemory, type SignedReceipt } from "./d07-storage.js";

export interface D07Env {
  D07_STORAGE?: Pick<Fetcher,"fetch">;
  D07_STORAGE_TOKEN?:string;
  D07_CASE_ACL?: string;
  D07_RECEIPT_KEY?: string;
}
interface Reference { case_id: string; state_id: string; file_id: string }
interface Envelope {
  schema_version: 1; case_id: string; state_id: string; logical_revision: number;
  revision_before: number; native_revision_before: string|null;
  operation_id: string; request_sha256: string; actor_sub: string;
  created_at: string; updated_at: string; content: unknown;
  seal: string;
}
const encoder=new TextEncoder();
export function canonical(value: any): string {
  if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
  if(value!==null && typeof value==="object")return "{"+Object.keys(value).sort().map(key=>JSON.stringify(key)+":"+canonical(value[key])).join(",")+"}";
  return JSON.stringify(value);
}
export async function sha256(bytes: Uint8Array): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new Uint8Array(bytes).buffer)),b=>b.toString(16).padStart(2,"0")).join("");
}
function encode(bytes: Uint8Array): string {
  let result="";for(const byte of bytes)result+=String.fromCharCode(byte);return btoa(result);
}
function decode(value: string): Uint8Array {
  if(typeof value!=="string" || value.length>262144)throw new MemoryError(409,"READBACK_MISMATCH");
  try {return Uint8Array.from(atob(value),c=>c.charCodeAt(0));}
  catch {throw new MemoryError(409,"READBACK_MISMATCH");}
}
function permit(env: D07Env, caseId: unknown, stateId: unknown, sub: string): Reference {
  // This local adapter is deliberately limited to explicitly synthetic namespaces.
  if(typeof caseId!=="string" || !/^FABLE-TEST-[A-Z0-9-]+-[0-9]{4}$/.test(caseId)
    || typeof stateId!=="string" || !/^TEST-[A-Z0-9-]{1,100}$/.test(stateId))throw new MemoryError(403,"CASE_ACCESS_DENIED");
  let acl;
  try {acl=JSON.parse(env.D07_CASE_ACL||"");}catch{throw new MemoryError(403,"CASE_ACCESS_DENIED");}
  if(!Array.isArray(acl))throw new MemoryError(403,"CASE_ACCESS_DENIED");
  const matches=acl.filter(row=>row?.case_id===caseId && row?.state_id===stateId);
  if(matches.length!==1 || !Array.isArray(matches[0].principals) || !matches[0].principals.includes(sub)
    || !/^TEST-[A-Z0-9-]{1,100}$/.test(matches[0].file_id))throw new MemoryError(403,"CASE_ACCESS_DENIED");
  // One file cannot be assigned to two different case/state pairs.
  if(acl.filter(row=>row?.file_id===matches[0].file_id).length!==1)throw new MemoryError(403,"CASE_ACCESS_DENIED");
  return {case_id:caseId,state_id:stateId,file_id:matches[0].file_id};
}
function inspect(stored: StoredMemory|null, reference: Reference): {record:Envelope;bytes:Uint8Array;stored:StoredMemory} {
  if(!stored)throw new MemoryError(404,"MEMORY_NOT_FOUND");
  if(stored.file_id!==reference.file_id || typeof stored.native_revision!=="string" || !stored.native_revision
    || typeof stored.saved_at!=="string" || !Number.isFinite(Date.parse(stored.saved_at)))throw new MemoryError(409,"READBACK_MISMATCH");
  const bytes=decode(stored.bytes_base64);
  let record;
  try {record=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}
  catch {throw new MemoryError(409,"READBACK_MISMATCH");}
  if(record?.schema_version!==1 || record.case_id!==reference.case_id || record.state_id!==reference.state_id
    || !Number.isSafeInteger(record.logical_revision) || record.logical_revision<1
    || record.revision_before!==record.logical_revision-1 || typeof record.actor_sub!=="string"
    || !/^TEST-[A-Z0-9-]{8,100}$/.test(record.operation_id||"")
    || !/^[0-9a-f]{64}$/.test(record.request_sha256||"")
    || !Number.isFinite(Date.parse(record.created_at)) || !Number.isFinite(Date.parse(record.updated_at)))
    throw new MemoryError(409,"READBACK_MISMATCH");
  return {record,bytes,stored};
}
async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
}
async function sign(payload: Record<string,unknown>, secret: string): Promise<SignedReceipt> {
  const signature=await crypto.subtle.sign("HMAC",await key(secret),encoder.encode(canonical(payload)));
  return {payload,signature:encode(new Uint8Array(signature))};
}
async function verifiedReceipt(store:MemoryStorage, ref:Reference, current:ReturnType<typeof inspect>, secret:string):Promise<SignedReceipt> {
  const receipt=await store.receipt(ref.file_id,current.record.operation_id);
  if(!receipt || !receipt.payload || typeof receipt.signature!=="string")throw new MemoryError(409,"RECEIPT_MISSING");
  let valid=false;
  try {valid=await crypto.subtle.verify("HMAC",await key(secret),new Uint8Array(decode(receipt.signature)).buffer,encoder.encode(canonical(receipt.payload)));}catch{}
  const r=receipt.payload,e=current.record;
  if(!valid || r.schema_version!==1 || !store.kind || r.storage_kind!==store.kind || r.status!=="PASS_READBACK"
    || r.file_id!==ref.file_id || r.case_id!==ref.case_id || r.state_id!==ref.state_id
    || r.operation_id!==e.operation_id || r.actor_sub!==e.actor_sub || r.request_sha256!==e.request_sha256
    || r.revision_before!==e.revision_before || r.logical_revision_after!==e.logical_revision
    || r.native_revision_before!==e.native_revision_before || r.native_revision_after!==current.stored.native_revision
    || r.post_sha256!==await sha256(current.bytes) || r.readback_sha256!==r.post_sha256
    || r.byte_length!==current.bytes.length || r.saved_at!==current.stored.saved_at
    || typeof r.readback_at!=="string" || !Number.isFinite(Date.parse(r.readback_at))
    || Date.parse(r.readback_at)<Date.parse(current.stored.saved_at)
    || r.preserved_fields!=="CASE_STATE_CREATED_AT_VERIFIED")throw new MemoryError(409,"READBACK_MISMATCH");
  return receipt;
}
export async function handleD07Memory(request:Request, env:D07Env, principalSub:string):Promise<Response> {
  const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff"}});
  try {
    const url=new URL(request.url);
    if(!["GET","POST"].includes(request.method))throw new MemoryError(405,"METHOD_NOT_ALLOWED");
    let input:any;
    if(request.method==="POST") {
      if(request.headers.get("content-type")?.split(";")[0]!=="application/json")throw new MemoryError(400,"JSON_REQUIRED");
      try {input=JSON.parse(await boundedText(request.body,131072));}
      catch(error){if(error instanceof MemoryError)throw error;throw new MemoryError(400,"INVALID_INPUT");}
    } else {
      input=Object.create(null);
      url.searchParams.forEach((value,name)=>{if(Object.hasOwn(input,name))throw new MemoryError(400,"INVALID_INPUT");input[name]=value;});
    }
    if(!input || Array.isArray(input) || typeof input!=="object")throw new MemoryError(400,"INVALID_INPUT");
    const ref=permit(env,input.case_id,input.state_id,principalSub);
    if(!env.D07_STORAGE || typeof env.D07_RECEIPT_KEY!=="string" || encoder.encode(env.D07_RECEIPT_KEY).length<32)
      throw new MemoryError(503,"MEMORY_SETUP_REQUIRED");
    const storage=new GatewayMemoryStorage(env.D07_STORAGE,env.D07_STORAGE_TOKEN),secret=env.D07_RECEIPT_KEY;
    if(request.method==="GET") {
      const pins=["operation_id","expected_revision","native_revision"];
      if(Object.keys(input).some(k=>!["case_id","state_id",...pins].includes(k))
        || (pins.some(k=>Object.hasOwn(input,k)) && !pins.every(k=>typeof input[k]==="string" && input[k].length>0)))
        throw new MemoryError(400,"INVALID_INPUT");
      const current=inspect(await storage.read(ref.file_id),ref);
      const receipt=await verifiedReceipt(storage,ref,current,secret);
      if(pins.some(k=>Object.hasOwn(input,k)) && (input.operation_id!==current.record.operation_id
        || String(current.record.logical_revision)!==input.expected_revision || input.native_revision!==current.stored.native_revision))
        throw new MemoryError(409,"REVISION_CONFLICT");
      try {assertSafeDerivedPdfState(current.record.content);} catch {throw new MemoryError(409,"PDF_METADATA_UNSAFE");}
      return json({ok:true,content:current.record.content,receipt,readback:{
        file_id:ref.file_id,logical_revision:current.record.logical_revision,native_revision:current.stored.native_revision,
        sha256:await sha256(current.bytes),readback_at:new Date().toISOString(),status:"PASS_READBACK"}});
    }
    const allowed=["case_id","state_id","operation_id","expected_revision","expected_native_revision","content"];
    if(Object.keys(input).some(k=>!allowed.includes(k)) || allowed.some(k=>!Object.hasOwn(input,k))
      || !/^TEST-[A-Z0-9-]{8,100}$/.test(input.operation_id||"") || !Number.isSafeInteger(input.expected_revision)
      || input.expected_revision<0 || input.expected_revision>=Number.MAX_SAFE_INTEGER
      || !(input.expected_native_revision===null || (typeof input.expected_native_revision==="string" && input.expected_native_revision.length>0))
      || encoder.encode(canonical(input.content)).length>65536)throw new MemoryError(400,"INVALID_INPUT");
    try {assertSafeDerivedPdfState(input.content);} catch {throw new MemoryError(400,"PDF_METADATA_UNSAFE");}
    const requestHash=await sha256(encoder.encode(canonical({...input,actor_sub:principalSub})));
    let previous=await storage.read(ref.file_id);
    const oldReceipt=await storage.receipt(ref.file_id,input.operation_id);
    if(oldReceipt) {
      const current=inspect(previous,ref),receipt=await verifiedReceipt(storage,ref,current,secret);
      if(current.record.operation_id!==input.operation_id || receipt.payload.request_sha256!==requestHash
        || receipt.payload.actor_sub!==principalSub)throw new MemoryError(409,"OPERATION_CONFLICT");
      return json({ok:true,receipt,replayed:true});
    }
    let intended:Envelope;
    if(previous && inspect(previous,ref).record.operation_id===input.operation_id) {
      // Reconcile a lost response/receipt failure by operation identity, never repeat a mutation.
      intended=inspect(previous,ref).record;
      const {seal,...unsigned}=intended;
      let authentic=false;
      try {authentic=await crypto.subtle.verify("HMAC",await key(secret),new Uint8Array(decode(seal)).buffer,
        encoder.encode(canonical({purpose:"D07_ENVELOPE",envelope:unsigned})));}catch{}
      if(!authentic || intended.request_sha256!==requestHash || intended.actor_sub!==principalSub
        || canonical(intended.content)!==canonical(input.content) || intended.revision_before!==input.expected_revision
        || intended.native_revision_before!==input.expected_native_revision)throw new MemoryError(409,"OPERATION_CONFLICT");
    } else {
      const old=previous?inspect(previous,ref):null;
      if(old)await verifiedReceipt(storage,ref,old,secret);
      if((old?.record.logical_revision??0)!==input.expected_revision || (previous?.native_revision??null)!==input.expected_native_revision)
        throw new MemoryError(409,"REVISION_CONFLICT");
      const now=new Date().toISOString();
      intended={schema_version:1,case_id:ref.case_id,state_id:ref.state_id,logical_revision:input.expected_revision+1,
        revision_before:input.expected_revision,native_revision_before:input.expected_native_revision,
        operation_id:input.operation_id,request_sha256:requestHash,actor_sub:principalSub,
        created_at:old?.record.created_at??now,updated_at:now,content:input.content,seal:""};
      const {seal:_seal,...unsigned}=intended;
      intended.seal=(await sign({purpose:"D07_ENVELOPE",envelope:unsigned},secret)).signature;
      previous=await storage.write(ref.file_id,input.expected_native_revision,encode(encoder.encode(canonical(intended))));
    }
    const actual=inspect(await storage.read(ref.file_id),ref);
    if(!previous || previous.file_id!==ref.file_id || actual.stored.native_revision!==previous.native_revision || actual.stored.saved_at!==previous.saved_at
      || actual.record.logical_revision!==intended.logical_revision || actual.record.created_at!==intended.created_at
      || await sha256(actual.bytes)!==await sha256(encoder.encode(canonical(intended))))throw new MemoryError(409,"READBACK_MISMATCH");
    const payload={schema_version:1,storage_kind:storage.kind!,operation_id:intended.operation_id,
      file_id:ref.file_id,case_id:ref.case_id,state_id:ref.state_id,actor_sub:principalSub,
      revision_before:intended.revision_before,logical_revision_after:intended.logical_revision,
      native_revision_before:intended.native_revision_before,native_revision_after:actual.stored.native_revision,
      request_sha256:requestHash,post_sha256:await sha256(actual.bytes),readback_sha256:await sha256(actual.bytes),
      byte_length:actual.bytes.length,saved_at:actual.stored.saved_at,readback_at:new Date().toISOString(),
      preserved_fields:"CASE_STATE_CREATED_AT_VERIFIED",status:"PASS_READBACK"};
    const receipt=await sign(payload,secret);
    await storage.saveReceipt(ref.file_id,intended.operation_id,receipt);
    const persisted=await verifiedReceipt(storage,ref,actual,secret);
    if(canonical(persisted)!==canonical(receipt))throw new MemoryError(409,"READBACK_MISMATCH");
    return json({ok:true,receipt:persisted,replayed:false});
  } catch(error) {
    if(error instanceof MemoryError)return json({ok:false,error:error.code},error.status);
    return json({ok:false,error:"MEMORY_OPERATION_FAILED"},503);
  }
}
