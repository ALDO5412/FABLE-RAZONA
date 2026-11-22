export interface MemoryEnv {FABLE_DB?:D1Database;ENABLE_SYNTHETIC_TESTS?:string}
export type MemoryActor={id:string;authorizedCaseId:string};
const required={cases:['case_id','status'],case_states:['case_id','state_id','version','payload_json','payload_sha256'],audit_events:['event_id','case_id','action','actor_sub','occurred_at','result','metadata_json']};
export async function ensureMemoryReady(env:MemoryEnv):Promise<void>{
 if(env.ENABLE_SYNTHETIC_TESTS!=='true')throw Error('SYNTHETIC_MEMORY_DISABLED');
 if(!env.FABLE_DB)throw Error('D1_BINDING_MISSING');
 try{
  for(const [table,columns] of Object.entries(required)){
   const r=await env.FABLE_DB.prepare('PRAGMA table_info('+table+')').all<{name:string}>();
   const names=new Set((r.results??[]).map(x=>x.name));
   if(!columns.every(c=>names.has(c)))throw Error('MEMORY_SCHEMA_INCOMPATIBLE');
  }
  await env.FABLE_DB.prepare('SELECT 1 AS ok').first();
 }catch(e){if(e instanceof Error&&e.message==='MEMORY_SCHEMA_INCOMPATIBLE')throw e;throw Error('MEMORY_D1_UNAVAILABLE')}
}
function authorize(actor:MemoryActor,caseId:string,stateId:string){
 if(!actor?.id||!/^TEST-INF-[AB]001$/.test(caseId)||!/^TEST-[A-Z0-9_-]{4,60}$/.test(stateId))throw Error('INVALID_SYNTHETIC_SCOPE');
 if(actor.authorizedCaseId!==caseId)throw Error('CROSS_CASE_ACCESS_DENIED');
}
async function audit(db:D1Database,caseId:string,action:string,actor:string,result:string,stateId:string){
 const r=await db.prepare('INSERT INTO audit_events(event_id,case_id,action,actor_sub,result,metadata_json) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),caseId,action,actor,result,JSON.stringify({state_id:stateId,synthetic:true})).run();
 if(!r.success||r.meta.changes!==1)throw Error('MEMORY_AUDIT_FAILED');
}
export async function readSyntheticState(env:MemoryEnv,actor:MemoryActor,caseId:string,stateId:string){
 authorize(actor,caseId,stateId);await ensureMemoryReady(env);const db=env.FABLE_DB!;
 const row=await db.prepare("SELECT s.version,s.payload_json,s.payload_sha256 FROM case_states s JOIN cases c ON c.case_id=s.case_id WHERE s.case_id=? AND s.state_id=? AND c.status='synthetic'").bind(caseId,stateId).first<{version:number;payload_json:string;payload_sha256:string}>();
 if(row){
  const bytes=new TextEncoder().encode(row.payload_json);
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const calculated=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
  if(!/^[a-f0-9]{64}$/.test(row.payload_sha256)||calculated!==row.payload_sha256){
   await audit(db,caseId,'MEMORY_READ',actor.id,'INTEGRITY_REJECTED',stateId);
   throw Error('MEMORY_INTEGRITY_FAILED');
  }
 }
 await audit(db,caseId,'MEMORY_READ',actor.id,row?'FOUND':'NOT_FOUND',stateId);
 return row?{caseId,stateId,version:row.version,value:JSON.parse(row.payload_json)}:null;
}
export async function writeSyntheticState(env:MemoryEnv,actor:MemoryActor,caseId:string,stateId:string,value:string,expectedVersion:number){
 authorize(actor,caseId,stateId);
 if(!/^synthetic:[a-zA-Z0-9 _.-]{1,100}$/.test(value)||!Number.isSafeInteger(expectedVersion)||expectedVersion<0)throw Error('INVALID_SYNTHETIC_PAYLOAD');
 await ensureMemoryReady(env);const db=env.FABLE_DB!;
 const c=await db.prepare("SELECT case_id FROM cases WHERE case_id=? AND status='synthetic'").bind(caseId).first();
 if(!c)throw Error('SYNTHETIC_CASE_NOT_FOUND');
 const payload=JSON.stringify(value),digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload));
 const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
 const sql=expectedVersion===0?'INSERT OR IGNORE INTO case_states(case_id,state_id,version,payload_json,payload_sha256) VALUES(?,?,1,?,?)':"UPDATE case_states SET version=?,payload_json=?,payload_sha256=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE case_id=? AND state_id=? AND version=?";
 const args=expectedVersion===0?[caseId,stateId,payload,hash]:[expectedVersion+1,payload,hash,caseId,stateId,expectedVersion];
 const eventId=crypto.randomUUID();
 // D1 batch executes statements as a transaction; audit is committed with the state mutation.
 // Audit is conditional on changes() from the immediately preceding mutation.
 const results=await db.batch([
  db.prepare(sql).bind(...args),
  db.prepare("INSERT INTO audit_events(event_id,case_id,action,actor_sub,result,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1")
   .bind(eventId,caseId,expectedVersion===0?'MEMORY_CREATE':'MEMORY_UPDATE',actor.id,'OK',JSON.stringify({state_id:stateId,synthetic:true}))
 ]);
 if(!results[0]?.success||!results[1]?.success)throw Error('MEMORY_ATOMIC_WRITE_FAILED');
 if(results[0].meta.changes!==1)throw Error('VERSION_CONFLICT');
 if(results[1].meta.changes!==1)throw Error('MEMORY_AUDIT_FAILED');
 return {caseId,stateId,version:expectedVersion+1};
}