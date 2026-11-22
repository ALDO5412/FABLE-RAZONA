// Synthetic-only durable signed receipt contract. Not wired to production routes.
// Caller must supply a server-verified principal and a server-managed secret.
export interface ReceiptEnv { FABLE_DB?: D1Database; MEMORY_RECEIPT_HMAC_KEY?: string; ENABLE_SYNTHETIC_TESTS?: string }
export interface ReceiptPrincipal { sub: string; caseId: string }
export interface MemoryReceipt {
 schema_version: 1; operation_id: string; case_id: string; state_id: string;
 actor_sub: string; revision: number; payload_sha256: string; signature: string;
}
const enc=new TextEncoder();
const valid=(x:string,pattern:RegExp)=>typeof x==='string'&&pattern.test(x);
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const safeEqual=(a:string,b:string)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
async function hash(s:string){return hex(await crypto.subtle.digest('SHA-256',enc.encode(s)))}
const data=(r:Omit<MemoryReceipt,'signature'>)=>JSON.stringify([r.schema_version,r.operation_id,r.case_id,r.state_id,r.actor_sub,r.revision,r.payload_sha256]);
async function sign(key:string,r:Omit<MemoryReceipt,'signature'>){
 const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',k,enc.encode(data(r))));
}
function validate(env:ReceiptEnv,p:ReceiptPrincipal,caseId:string,stateId:string,operationId:string){
 if(env.ENABLE_SYNTHETIC_TESTS!=='true')throw Error('SYNTHETIC_DISABLED');
 if(!env.FABLE_DB)throw Error('D1_BINDING_MISSING');
 if(!env.MEMORY_RECEIPT_HMAC_KEY||enc.encode(env.MEMORY_RECEIPT_HMAC_KEY).length<32)throw Error('RECEIPT_SECRET_MISSING');
 if(!p?.sub||!valid(caseId,/^TEST-INF-[AB]001$/)||!valid(stateId,/^TEST-[A-Z0-9_-]{4,60}$/)||!valid(operationId,/^TEST-OP-[A-Z0-9_-]{4,60}$/))throw Error('INVALID_SYNTHETIC_SCOPE');
 if(p.caseId!==caseId)throw Error('CROSS_CASE_ACCESS_DENIED');
}
async function verify(env:ReceiptEnv,r:MemoryReceipt){
 const {signature,...unsigned}=r;
 if(!safeEqual(signature,await sign(env.MEMORY_RECEIPT_HMAC_KEY!,unsigned)))throw Error('RECEIPT_SIGNATURE_INVALID');
}
export async function writeWithReceipt(env:ReceiptEnv,p:ReceiptPrincipal,caseId:string,stateId:string,operationId:string,value:string,expectedVersion:number):Promise<MemoryReceipt>{
 validate(env,p,caseId,stateId,operationId);
 if(!valid(value,/^synthetic:[a-zA-Z0-9 _.-]{1,100}$/)||!Number.isSafeInteger(expectedVersion)||expectedVersion<0)throw Error('INVALID_SYNTHETIC_PAYLOAD');
 const db=env.FABLE_DB!,payload=JSON.stringify(value),digest=await hash(payload);
 // This lookup is advisory only; the unique primary key handles concurrent replay.
 const existing=await db.prepare('SELECT receipt_json FROM memory_receipts WHERE operation_id=?').bind(operationId).first<{receipt_json:string}>();
 if(existing){
  const receipt=JSON.parse(existing.receipt_json) as MemoryReceipt;
  await verify(env,receipt);
  if(receipt.actor_sub!==p.sub||receipt.case_id!==caseId||receipt.state_id!==stateId||receipt.payload_sha256!==digest||receipt.revision!==expectedVersion+1)throw Error('OPERATION_ID_CONFLICT');
  const row=await db.prepare('SELECT version,payload_json,payload_sha256 FROM case_states WHERE case_id=? AND state_id=?').bind(caseId,stateId).first<{version:number;payload_json:string;payload_sha256:string}>();
  if(!row||row.version!==receipt.revision||row.payload_sha256!==digest||await hash(row.payload_json)!==digest)throw Error('STALE_RECEIPT_OR_TAMPER');
  return receipt;
 }
 const caseRow=await db.prepare("SELECT case_id FROM cases WHERE case_id=? AND status='synthetic'").bind(caseId).first();
 if(!caseRow)throw Error('SYNTHETIC_CASE_NOT_FOUND');
 const unsigned={schema_version:1 as const,operation_id:operationId,case_id:caseId,state_id:stateId,actor_sub:p.sub,revision:expectedVersion+1,payload_sha256:digest};
 const receipt:MemoryReceipt={...unsigned,signature:await sign(env.MEMORY_RECEIPT_HMAC_KEY!,unsigned)};
 const sql=expectedVersion===0
  ? 'INSERT OR IGNORE INTO case_states(case_id,state_id,version,payload_json,payload_sha256) VALUES(?,?,1,?,?)'
  : "UPDATE case_states SET version=?,payload_json=?,payload_sha256=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE case_id=? AND state_id=? AND version=?";
 const args=expectedVersion===0?[caseId,stateId,payload,digest]:[expectedVersion+1,payload,digest,caseId,stateId,expectedVersion];
 // Fail closed: audit and receipt must commit in same transactional batch.
 const results=await db.batch([
  db.prepare(sql).bind(...args),
  db.prepare('INSERT INTO memory_receipts(operation_id,case_id,state_id,actor_sub,revision,payload_sha256,receipt_json) SELECT ?,?,?,?,?,?,? WHERE changes()=1')
   .bind(operationId,caseId,stateId,p.sub,expectedVersion+1,digest,JSON.stringify(receipt)),
  db.prepare("INSERT INTO audit_events(event_id,case_id,action,actor_sub,result,metadata_json) SELECT ?,?,'SIGNED_MEMORY_WRITE',?,'OK',? WHERE changes()=1")
   .bind(crypto.randomUUID(),caseId,p.sub,JSON.stringify({state_id:stateId,operation_id:operationId,synthetic:true}))
 ]);
 if(results.length!==3||results.some(r=>!r.success))throw Error('MEMORY_COMMIT_FAILED');
 if(results.some(r=>r.meta.changes!==1))throw Error('VERSION_OR_OPERATION_CONFLICT');
 // Read back durable receipt and bytes. Never return PASS on mismatch.
 const saved=await db.prepare('SELECT receipt_json FROM memory_receipts WHERE operation_id=?').bind(operationId).first<{receipt_json:string}>();
 const row=await db.prepare('SELECT version,payload_json,payload_sha256 FROM case_states WHERE case_id=? AND state_id=?').bind(caseId,stateId).first<{version:number;payload_json:string;payload_sha256:string}>();
 if(!saved||!row||row.version!==receipt.revision||row.payload_json!==payload||row.payload_sha256!==digest||saved.receipt_json!==JSON.stringify(receipt))throw Error('MEMORY_READBACK_FAILED');
 await verify(env,JSON.parse(saved.receipt_json));
 return receipt;
}
export async function readWithReceipt(env:ReceiptEnv,p:ReceiptPrincipal,caseId:string,stateId:string,operationId:string){
 validate(env,p,caseId,stateId,operationId);
 const db=env.FABLE_DB!;
 const rec=await db.prepare('SELECT receipt_json FROM memory_receipts WHERE operation_id=? AND case_id=? AND state_id=?').bind(operationId,caseId,stateId).first<{receipt_json:string}>();
 if(!rec)throw Error('RECEIPT_NOT_FOUND');
 const receipt=JSON.parse(rec.receipt_json) as MemoryReceipt;await verify(env,receipt);
 if(receipt.actor_sub!==p.sub||receipt.case_id!==caseId||receipt.state_id!==stateId)throw Error('RECEIPT_ACCESS_DENIED');
 const row=await db.prepare('SELECT version,payload_json,payload_sha256 FROM case_states WHERE case_id=? AND state_id=?').bind(caseId,stateId).first<{version:number;payload_json:string;payload_sha256:string}>();
 if(!row||row.version!==receipt.revision||row.payload_sha256!==receipt.payload_sha256||await hash(row.payload_json)!==receipt.payload_sha256)throw Error('MEMORY_INTEGRITY_FAILED');
 const audit=await db.prepare("INSERT INTO audit_events(event_id,case_id,action,actor_sub,result,metadata_json) VALUES(?,?,'SIGNED_MEMORY_READ',?,'OK',?)")
  .bind(crypto.randomUUID(),caseId,p.sub,JSON.stringify({state_id:stateId,operation_id:operationId,synthetic:true})).run();
 if(!audit.success||audit.meta.changes!==1)throw Error('MEMORY_AUDIT_FAILED');
 return {receipt,content:JSON.parse(row.payload_json)};
}
