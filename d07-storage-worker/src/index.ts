import {boundedText} from "../../src/d07-storage.js";
import {canonical,sha256} from "../../src/d07-memory.js";
import {assertSafeDerivedPdfState} from "../../src/pdf-derived-record-policy.js";

interface Env { D07_OBJECTS:DurableObjectNamespace; D07_STORAGE_TOKEN?:string }
interface Rpc { method:string; file_id:string; operation_id?:string; expected_native_revision?:string|null; bytes_base64?:string; receipt?:any }
interface Row extends Record<string,string> { file_id:string; native_revision:string; saved_at:string; bytes_base64:string }
const capabilities={kind:"CLOUDFLARE_DURABLE_OBJECT",compareAndSwap:true,durableReceipts:true};
const reply=(data:unknown)=>Response.json({capabilities,data},{headers:{"cache-control":"no-store"}});
const failure=(status:number)=>Response.json({error:"STORAGE_REQUEST_DENIED"},{status,headers:{"cache-control":"no-store"}});
const filePattern=/^TEST-[A-Z0-9-]{1,100}$/;
const operationPattern=/^TEST-[A-Z0-9-]{8,100}$/;
export default {
 async fetch(request:Request,env:Env):Promise<Response>{
  if(new URL(request.url).pathname!=="/rpc")return failure(404);
  if(request.method!=="POST")return failure(405);
  if(!env.D07_STORAGE_TOKEN || env.D07_STORAGE_TOKEN.length<32)return failure(503);
  if(request.headers.get("authorization")!=="Bearer "+env.D07_STORAGE_TOKEN)return failure(401);
  try {
   const raw=await boundedText(request.body,393216),input=JSON.parse(raw);
   if(!input || !filePattern.test(input.file_id) || !["read","write","receipt.read","receipt.create"].includes(input.method))return failure(400);
   const stub=env.D07_OBJECTS.get(env.D07_OBJECTS.idFromName(input.file_id));
   // The DO has no public route. The only ingress selects its ID from validated file identity.
   return await stub.fetch(new Request("https://object.internal/rpc",{method:"POST",body:raw}));
  } catch{return failure(503);}
 }
};

export class D07StorageObject {
 constructor(private readonly ctx:DurableObjectState) {
  ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS memory (id INTEGER PRIMARY KEY CHECK(id=1),file_id TEXT NOT NULL,native_revision TEXT NOT NULL,saved_at TEXT NOT NULL,bytes_base64 TEXT NOT NULL)");
  ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS receipts (operation_id TEXT PRIMARY KEY,receipt_json TEXT NOT NULL)");
 }
 private read():Row|null {return this.ctx.storage.sql.exec<Row>("SELECT file_id,native_revision,saved_at,bytes_base64 FROM memory WHERE id=1").toArray()[0]??null;}
 async fetch(request:Request):Promise<Response>{
  try {
   if(request.method!=="POST" || new URL(request.url).pathname!=="/rpc")return failure(405);
   const c:Rpc=JSON.parse(await boundedText(request.body,393216));
   if(!filePattern.test(c.file_id))return failure(400);
   const current=this.read();
   if(current && current.file_id!==c.file_id)return failure(409);
   if(c.method==="read"){
    if(current){
     try {const decoded=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(current.bytes_base64),x=>x.charCodeAt(0))));assertSafeDerivedPdfState(decoded.content);}
     catch{return failure(409);}
    }
    return reply(current);
   }
   if(c.method==="receipt.read"){
    if(!operationPattern.test(c.operation_id||""))return failure(400);
    const row=this.ctx.storage.sql.exec<{receipt_json:string}>("SELECT receipt_json FROM receipts WHERE operation_id=?",c.operation_id!).toArray()[0];
    return reply(row?JSON.parse(row.receipt_json):null);
   }
   if(c.method==="write") {
    if(typeof c.bytes_base64!=="string" || c.bytes_base64.length>262144
      || !(c.expected_native_revision===null || typeof c.expected_native_revision==="string"))return failure(400);
    let envelope:any;
    try {envelope=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(c.bytes_base64),x=>x.charCodeAt(0))));}
    catch{return failure(400);}
    if(!/^FABLE-TEST-[A-Z0-9-]+-[0-9]{4}$/.test(envelope?.case_id||"") || !filePattern.test(envelope?.state_id||"")
      || envelope.schema_version!==1 || !operationPattern.test(envelope.operation_id||"")
      || !Number.isSafeInteger(envelope.logical_revision) || envelope.logical_revision<1
      || envelope.revision_before!==envelope.logical_revision-1 || envelope.native_revision_before!==c.expected_native_revision)return failure(400);
    try {assertSafeDerivedPdfState(envelope.content);} catch {return failure(400);}
    const saved=this.ctx.storage.transactionSync(()=>{
     const previous=this.read();
     if((previous?.native_revision??null)!==c.expected_native_revision) return null;
     const old=previous?JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(previous.bytes_base64),x=>x.charCodeAt(0)))):null;
     if((old?.logical_revision??0)!==envelope.revision_before || (old && (old.case_id!==envelope.case_id || old.state_id!==envelope.state_id || old.created_at!==envelope.created_at)))return null;
     const value:Row={file_id:c.file_id,native_revision:"do:"+crypto.randomUUID(),saved_at:new Date().toISOString(),bytes_base64:c.bytes_base64!};
     this.ctx.storage.sql.exec("INSERT INTO memory(id,file_id,native_revision,saved_at,bytes_base64) VALUES(1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET native_revision=excluded.native_revision,saved_at=excluded.saved_at,bytes_base64=excluded.bytes_base64",value.file_id,value.native_revision,value.saved_at,value.bytes_base64);
     return value;
    });
    return saved?reply(saved):failure(409);
   }
   if(c.method==="receipt.create") {
    if(!operationPattern.test(c.operation_id||"") || !current || !c.receipt?.payload || typeof c.receipt.signature!=="string" || c.receipt.signature.length>256)return failure(400);
    const existing=this.ctx.storage.sql.exec<{receipt_json:string}>("SELECT receipt_json FROM receipts WHERE operation_id=?",c.operation_id!).toArray()[0];
    if(existing)return existing.receipt_json===canonical(c.receipt)?reply(null):failure(409);
    const r=c.receipt.payload,bytes=Uint8Array.from(atob(current.bytes_base64),x=>x.charCodeAt(0));
    const envelope=JSON.parse(new TextDecoder().decode(bytes));
    if(r.file_id!==c.file_id || r.operation_id!==c.operation_id || envelope.operation_id!==c.operation_id
      || r.native_revision_after!==current.native_revision || r.logical_revision_after!==envelope.logical_revision
      || r.case_id!==envelope.case_id || r.state_id!==envelope.state_id || r.actor_sub!==envelope.actor_sub
      || r.storage_kind!==capabilities.kind || r.status!=="PASS_READBACK" || r.post_sha256!==await sha256(bytes)
      || r.readback_sha256!==r.post_sha256 || r.byte_length!==bytes.length)return failure(409);
    const text=canonical(c.receipt);
    const success=this.ctx.storage.transactionSync(()=>{
     const old=this.ctx.storage.sql.exec<{receipt_json:string}>("SELECT receipt_json FROM receipts WHERE operation_id=?",c.operation_id!).toArray()[0];
     if(old)return old.receipt_json===text;
     if(this.read()?.native_revision!==current.native_revision)return false;
     this.ctx.storage.sql.exec("INSERT INTO receipts(operation_id,receipt_json) VALUES(?,?)",c.operation_id!,text);
     return true;
    });
    return success?reply(null):failure(409);
   }
   return failure(400);
  }catch{return failure(503);}
 }
}
