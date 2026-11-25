// FABLE Memory V2. Single canonical synthetic-only persistence service.
export interface Env { DB?: D1Database; RECEIPT_SECRET?:string; MEMORY_V2_TEST_ONLY?:string }
export interface Principal { sub:string }
export type MemoryKind='semantic'|'episodic'|'operational';
export function memoryKind(stateId:string):MemoryKind{
 if(stateId.startsWith('TEST-SEM-'))return 'semantic';
 if(stateId.startsWith('TEST-EPI-'))return 'episodic';
 return 'operational';
}
export type SaveCommand={case_id:string;state_id:string;operation_id:string;expected_revision:number;value:string};
export type Receipt={schema:2;case_id:string;state_id:string;operation_id:string;actor_sub:string;expected_revision:number;revision:number;payload_sha256:string;mac:string};
export class MemoryFault extends Error { constructor(public code:string,public status=409){super(code)} }
const enc=new TextEncoder();
const valid=(s:unknown,re:RegExp):s is string=>typeof s==='string'&&re.test(s);
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
const compare=(a:string,b:string)=>{if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0};
function configured(env:Env):D1Database{
 if(env.MEMORY_V2_TEST_ONLY!=='true')throw new MemoryFault('MEMORY_DISABLED',503);
 if(!env.DB||!env.RECEIPT_SECRET||enc.encode(env.RECEIPT_SECRET).length<32)throw new MemoryFault('MEMORY_UNCONFIGURED',503);
 return env.DB;
}
function scope(p:Principal,caseId:string,stateId:string){
 if(!p?.sub||p.sub.length>256||!valid(caseId,/^TEST-[A-Z0-9_-]{4,60}$/)||!valid(stateId,/^TEST-[A-Z0-9_-]{4,60}$/))
  throw new MemoryFault('INVALID_SCOPE',400);
}
async function grant(db:D1Database,p:Principal,caseId:string){
 const granted=await db.prepare("SELECT 1 AS yes FROM grants g JOIN cases c ON g.case_id=c.case_id WHERE g.case_id=? AND g.principal_sub=? AND c.status='synthetic'").bind(caseId,p.sub).first();
 if(!granted)throw new MemoryFault('ACCESS_DENIED',403);
}
function canonical(r:Omit<Receipt,'mac'>):string{
 return JSON.stringify([r.schema,r.case_id,r.state_id,r.operation_id,r.actor_sub,r.expected_revision,r.revision,r.payload_sha256]);
}
async function mac(secret:string,fields:Omit<Receipt,'mac'>):Promise<string>{
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(canonical(fields)))),x=>x.toString(16).padStart(2,'0')).join('');
}
async function verified(env:Env,r:Receipt){
 if(r.schema!==2||!valid(r.mac,/^[a-f0-9]{64}$/))throw new MemoryFault('RECEIPT_INVALID');
 const {mac:signature,...unsigned}=r;
 if(!compare(signature,await mac(env.RECEIPT_SECRET!,unsigned)))throw new MemoryFault('RECEIPT_INVALID');
}
function fromRow(row:{case_id:string;state_id:string;operation_id:string;principal_sub:string;expected_revision:number;revision:number;payload_sha256:string;receipt_mac:string}):Receipt{
 return {schema:2,case_id:row.case_id,state_id:row.state_id,operation_id:row.operation_id,actor_sub:row.principal_sub,expected_revision:row.expected_revision,revision:row.revision,payload_sha256:row.payload_sha256,mac:row.receipt_mac};
}

async function encryptionKey(env:Env){
 const root=await crypto.subtle.importKey('raw',enc.encode(env.RECEIPT_SECRET!), 'HKDF',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('FABLE-MEMORY-V2'),info:enc.encode('revision-encryption-v1')},root,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const hex=(b:Uint8Array)=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const unhex=(s:string)=>Uint8Array.from(s.match(/../g)??[],x=>parseInt(x,16));
async function seal(env:Env,payload:string,r:Receipt){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(canonical(r))},await encryptionKey(env),enc.encode(payload));
 return 'v1:'+hex(iv)+':'+hex(new Uint8Array(bytes));
}
async function openRevision(env:Env,payload:string,r:Receipt):Promise<string>{
 try{
  if(!/^v1:[a-f0-9]{24}:[a-f0-9]{32,}$/.test(payload))throw Error('FORMAT');
  const [,iv,data]=payload.split(':');
  const clear=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unhex(iv),additionalData:enc.encode(canonical(r))},await encryptionKey(env),unhex(data)));
  if(await digest(clear)!==r.payload_sha256)throw Error('HASH');
  return JSON.parse(clear);
 }catch{throw new MemoryFault('MEMORY_INTEGRITY_FAILED');}
}

export async function save(env:Env,p:Principal,cmd:SaveCommand):Promise<{receipt:Receipt;replayed:boolean}>{
 const db=configured(env);scope(p,cmd.case_id,cmd.state_id);
 if(!valid(cmd.operation_id,/^TEST-OP-[A-Z0-9-]{5,60}$/)||!(typeof cmd.value==='string'&&(/^synthetic:[a-zA-Z0-9 _.-]{1,100}$/.test(cmd.value)||(typeof cmd.value==='string'&&cmd.value.length<=32768&&memoryKind(cmd.state_id)==='semantic'&&parseEmbedding(cmd.value)!==null)))
  ||!Number.isSafeInteger(cmd.expected_revision)||cmd.expected_revision<0||cmd.expected_revision>1000000)throw new MemoryFault('INVALID_COMMAND',400);
 await grant(db,p,cmd.case_id);
 const payload=JSON.stringify(cmd.value),hash=await digest(payload);
 const already=await db.prepare('SELECT * FROM operations WHERE operation_id=?').bind(cmd.operation_id).first<any>();
 if(already){
  const receipt=fromRow(already);await verified(env,receipt);
  if(receipt.actor_sub!==p.sub||receipt.case_id!==cmd.case_id||receipt.state_id!==cmd.state_id
    ||receipt.expected_revision!==cmd.expected_revision||receipt.payload_sha256!==hash)throw new MemoryFault('OPERATION_CONFLICT');
  return {receipt,replayed:true};
 }
 const next=cmd.expected_revision+1;
 const unsigned:Omit<Receipt,'mac'>={schema:2,case_id:cmd.case_id,state_id:cmd.state_id,operation_id:cmd.operation_id,actor_sub:p.sub,expected_revision:cmd.expected_revision,revision:next,payload_sha256:hash};
 const receipt={...unsigned,mac:await mac(env.RECEIPT_SECRET!,unsigned)};
 const encrypted=await seal(env,payload,receipt);
 // D1 batch transaction: an unsuccessful insert cannot commit a receipt without its head and audit.
 const change=cmd.expected_revision===0
  ? db.prepare('INSERT OR IGNORE INTO heads(case_id,state_id,revision,payload_json,payload_sha256,operation_id,receipt_mac) VALUES(?,?,1,?,?,?,?)').bind(cmd.case_id,cmd.state_id,encrypted,hash,cmd.operation_id,receipt.mac)
  : db.prepare('UPDATE heads SET revision=?,payload_json=?,payload_sha256=?,operation_id=?,receipt_mac=? WHERE case_id=? AND state_id=? AND revision=?').bind(next,encrypted,hash,cmd.operation_id,receipt.mac,cmd.case_id,cmd.state_id,cmd.expected_revision);
 // A conflict produces 0 changes, so dependent statements do not write. 
 const result=await db.batch([
  change,
  db.prepare('INSERT INTO operations(operation_id,case_id,state_id,principal_sub,expected_revision,revision,payload_json,payload_sha256,receipt_mac) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1')
   .bind(cmd.operation_id,cmd.case_id,cmd.state_id,p.sub,cmd.expected_revision,next,encrypted,hash,receipt.mac),
  db.prepare("INSERT INTO audit(audit_id,operation_id,case_id,principal_sub,action,outcome,metadata_json) SELECT ?,?,?,?,'WRITE','OK',? WHERE changes()=1")
   .bind(crypto.randomUUID(),cmd.operation_id,cmd.case_id,p.sub,JSON.stringify({state_id:cmd.state_id,version:next,legacy_action:next===1?'SYNTHETIC_STATE_INSERT':'SYNTHETIC_STATE_UPDATE'}))
 ]);
 if(result.length!==3||result.some(r=>!r.success||r.meta.changes!==1))throw new MemoryFault('REVISION_CONFLICT');
 const row=await db.prepare('SELECT revision,payload_json,payload_sha256,receipt_mac FROM heads WHERE case_id=? AND state_id=?').bind(cmd.case_id,cmd.state_id).first<any>();
 const op=await db.prepare('SELECT * FROM operations WHERE operation_id=?').bind(cmd.operation_id).first<any>();
 if(!row||!op||row.revision<next)throw new MemoryFault('READBACK_FAILED',503);
 const persisted=fromRow(op);await verified(env,persisted);
 if(canonical(persisted)!==canonical(receipt)||persisted.mac!==receipt.mac)throw new MemoryFault('READBACK_FAILED',503);
 // A later committed revision is legitimate; verify the immutable operation instead of requiring the head to remain unchanged.
 if(row.revision===next&&(row.payload_json!==encrypted||row.payload_sha256!==hash||row.receipt_mac!==receipt.mac))throw new MemoryFault('READBACK_FAILED',503);
 return {receipt,replayed:false};
}
export async function load(env:Env,p:Principal,caseId:string,stateId:string):Promise<{value:string;receipt:Receipt}>{
 const db=configured(env);scope(p,caseId,stateId);await grant(db,p,caseId);
 const row=await db.prepare('SELECT * FROM heads WHERE case_id=? AND state_id=?').bind(caseId,stateId).first<any>();
 if(!row)throw new MemoryFault('NOT_FOUND',404);
 const op=await db.prepare('SELECT * FROM operations WHERE operation_id=? AND case_id=? AND state_id=?').bind(row.operation_id,caseId,stateId).first<any>();
 if(!op)throw new MemoryFault('RECEIPT_MISSING');
 const receipt=fromRow(op);await verified(env,receipt);
 if(row.revision!==receipt.revision||row.payload_sha256!==receipt.payload_sha256||row.receipt_mac!==receipt.mac||row.payload_json!==op.payload_json)throw new MemoryFault('MEMORY_INTEGRITY_FAILED');
 const value=await openRevision(env,row.payload_json,receipt);
 const logged=await db.prepare("INSERT INTO audit(audit_id,operation_id,case_id,principal_sub,action,outcome) VALUES(?,?,?,?,'READ','OK')")
  .bind(crypto.randomUUID(),row.operation_id,caseId,p.sub).run();
 if(!logged.success||logged.meta.changes!==1)throw new MemoryFault('AUDIT_FAILED',503);
 return {value,receipt};
}

export async function loadRevision(env:Env,p:Principal,caseId:string,stateId:string,revision:number):Promise<{value:string;receipt:Receipt}>{
 const db=configured(env);scope(p,caseId,stateId);await grant(db,p,caseId);
 if(!Number.isSafeInteger(revision)||revision<1)throw new MemoryFault('INVALID_REVISION',400);
 const op=await db.prepare('SELECT * FROM operations WHERE case_id=? AND state_id=? AND revision=?').bind(caseId,stateId,revision).first<any>();
 if(!op)throw new MemoryFault('NOT_FOUND',404);
 const receipt=fromRow(op);await verified(env,receipt);
 const value=await openRevision(env,op.payload_json,receipt);
 const logged=await db.prepare("INSERT INTO audit(audit_id,operation_id,case_id,principal_sub,action,outcome) VALUES(?,?,?,?,'READ','OK')").bind(crypto.randomUUID(),receipt.operation_id,caseId,p.sub).run();
 if(!logged.success||logged.meta.changes!==1)throw new MemoryFault('AUDIT_FAILED',503);
 return {value,receipt};
}

export async function recoverContext(env:Env,p:Principal,caseId:string):Promise<{kind:MemoryKind;value:string;receipt:Receipt}[]>{
 const db=configured(env);scope(p,caseId,'TEST-CONTEXT');await grant(db,p,caseId);
 const rows=await db.prepare('SELECT state_id,revision FROM heads WHERE case_id=? ORDER BY state_id LIMIT 101').bind(caseId).all<{state_id:string;revision:number}>();
 if(!rows.success||rows.results.length>100)throw new MemoryFault('CONTEXT_LIMIT',503);
 const result:{kind:MemoryKind;value:string;receipt:Receipt}[]=[];
 for(const row of rows.results){
  const record=await loadRevision(env,p,caseId,row.state_id,row.revision);
  result.push({kind:memoryKind(row.state_id),...record});
 }
 return result;
}

/** Exact cosine retrieval over encrypted canonical semantic records. No secondary vector store. */
export function cosine(a:number[],b:number[]):number{
 if(a.length!==b.length||a.length<2||a.length>1024||[...a,...b].some(x=>!Number.isFinite(x)||Math.abs(x)>1e6))throw new MemoryFault('INVALID_EMBEDDING',400);
 const aa=Math.hypot(...a),bb=Math.hypot(...b);
 if(!aa||!bb)throw new MemoryFault('INVALID_EMBEDDING',400);
 return a.reduce((sum,x,i)=>sum+(x/aa)*(b[i]/bb),0);
}
export async function searchSemantic(env:Env,p:Principal,caseId:string,query:number[],model:string,limit=10){
 const db=configured(env);scope(p,caseId,'TEST-CONTEXT');await grant(db,p,caseId);
 cosine(query,query);
 if(!/^[a-zA-Z0-9.-]{1,40}$/.test(model)||!Number.isSafeInteger(limit)||limit<1||limit>100)throw new MemoryFault('INVALID_QUERY',400);
 const rows=await db.prepare("SELECT state_id,revision FROM heads WHERE case_id=? AND state_id GLOB 'TEST-SEM-*' ORDER BY state_id LIMIT 101").bind(caseId).all<{state_id:string;revision:number}>();
 if(!rows.success||rows.results.length>100)throw new MemoryFault('CONTEXT_LIMIT',503);
 const results=[];
 for(const row of rows.results){
  const record=await loadRevision(env,p,caseId,row.state_id,row.revision);
  const parsed=parseEmbedding(record.value);
  if(parsed&&parsed.model===model&&parsed.vector.length===query.length)results.push({...record,score:cosine(query,parsed.vector)});
 }
 return results.sort((a,b)=>b.score-a.score||a.receipt.state_id.localeCompare(b.receipt.state_id)).slice(0,limit);
}
function parseEmbedding(value:string):{model:string;vector:number[]}|null{
 if(!value.startsWith('synthetic:embedding:'))return null;
 try{
  const x=JSON.parse(value.slice('synthetic:embedding:'.length));
  if(!x||typeof x.model!=='string'||! /^[a-zA-Z0-9.-]{1,40}$/.test(x.model)||!Array.isArray(x.vector)||x.vector.some((v:unknown)=>typeof v!=='number'))throw Error();
  cosine(x.vector,x.vector);return x;
 }catch{throw new MemoryFault('INVALID_EMBEDDING',400)}
}

export async function authorizeEmbedding(env:Env,p:Principal,caseId:string){const db=configured(env);scope(p,caseId,'TEST-CONTEXT');await grant(db,p,caseId);}
