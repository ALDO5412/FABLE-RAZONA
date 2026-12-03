import {sealAtRest,openAtRest,privateIndex,requireMasterKey} from "./at-rest.js";
// Synthetic-only memory test, disabled unless ENABLE_SYNTHETIC_TESTS = "true".
// Must be called only after Cloudflare Access JWT authorization in index.ts.
export interface TestEnv {FABLE_DB?: D1Database; ENABLE_SYNTHETIC_TESTS?: string; ENCRYPTION_MASTER_KEY?:string}
type Body = {case_id?:unknown; state_id?:unknown; value?:unknown; operation_id?:unknown; expected_version?:unknown};
const json = (data:unknown,status=200) => new Response(JSON.stringify(data), {status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const idOk=(v:unknown) => typeof v==="string" && /^TEST-[A-Z0-9_-]{4,60}$/.test(v);
async function sha256(payload:string):Promise<string> {
  const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(payload)));
  return Array.from(bytes).map(x=>x.toString(16).padStart(2,"0")).join("");
}
export async function syntheticMemory(request:Request,env:TestEnv,actor_sub="SYSTEM_TEST"):Promise<Response> {
  if(env.ENABLE_SYNTHETIC_TESTS!=="true")return json({ok:false,error:"DISABLED"},503);
  if(!env.FABLE_DB)return json({ok:false,error:"D1_BINDING_MISSING"},503);
  try {requireMasterKey(env.ENCRYPTION_MASTER_KEY);}catch{return json({ok:false,error:"AT_REST_DENIED"},403);}
  const url=new URL(request.url);
  const case_id=url.searchParams.get("case_id");
  const state_id=url.searchParams.get("state_id");
  if(request.method==="GET"){
    if(!idOk(case_id)||!idOk(state_id))return json({ok:false,error:"INVALID_SYNTHETIC_ID"},400);
    const row=await env.FABLE_DB.prepare("SELECT version, payload_json, payload_sha256, updated_at FROM case_states WHERE case_id=? AND state_id=?").bind(case_id,state_id).first<{version:number;payload_json:string;payload_sha256:string;updated_at:string}>();
    if(!row)return json({ok:false,error:"NOT_FOUND"},404);
    if(!/^[a-f0-9]{64}$/.test(row.payload_sha256) || await sha256(row.payload_json)!==row.payload_sha256)
      return json({ok:false,error:"INTEGRITY_MISMATCH"},409);
    let value:unknown;
    try { value=await openAtRest(row.payload_json,env.ENCRYPTION_MASTER_KEY,"D1:state:"+case_id+":"+state_id+":"+row.version); }
    catch { return json({ok:false,error:"AT_REST_DENIED"},403); }
    return json({ok:true,case_id,state_id,version:row.version,value,updated_at:row.updated_at});
  }
  if(request.method!=="POST")return json({ok:false,error:"METHOD_NOT_ALLOWED"},405);
  if(Number(request.headers.get("content-length")||0)>4096)return json({ok:false,error:"TOO_LARGE"},413);
  let body:Body;
  try{
    const raw=await request.text();
    if(raw.length>4096)return json({ok:false,error:"TOO_LARGE"},413);
    body=JSON.parse(raw) as Body;
  }catch{return json({ok:false,error:"INVALID_JSON"},400)}
  if(!body || typeof body!=="object" || Array.isArray(body))return json({ok:false,error:"INVALID_JSON_OBJECT"},400);
  if(!idOk(body.case_id)||!idOk(body.state_id)||typeof body.value!=="string" || !/^synthetic:[a-zA-Z0-9 _.-]{1,100}$/.test(body.value))return json({ok:false,error:"SYNTHETIC_ONLY"},400);
  if(!Number.isSafeInteger(body.expected_version)||Number(body.expected_version)<0||Number(body.expected_version)>=Number.MAX_SAFE_INTEGER)return json({ok:false,error:"EXPECTED_VERSION_REQUIRED"},400);
  const key=body.case_id as string, state=body.state_id as string, next=Number(body.expected_version)+1;
  const payload=await sealAtRest(body.value,env.ENCRYPTION_MASTER_KEY,"D1:state:"+key+":"+state+":"+next);
  const checksum=await sha256(payload);
  const existing=await env.FABLE_DB.prepare("SELECT case_id FROM cases WHERE case_id=? AND status='synthetic'").bind(key).first();
  if(!existing)return json({ok:false,error:"CASE_NOT_FOUND"},404);
  const prior=await env.FABLE_DB.prepare("SELECT version, payload_json, payload_sha256, updated_at FROM case_states WHERE case_id=? AND state_id=?").bind(key,state).first<{version:number;payload_json:string}>();
  if(prior)try{await openAtRest(prior.payload_json,env.ENCRYPTION_MASTER_KEY,"D1:state:"+key+":"+state+":"+prior.version);}catch{return json({ok:false,error:"AT_REST_DENIED"},403);}
  if(typeof body.operation_id!=="string" || !/^TEST-[A-Za-z0-9_-]{8,100}$/.test(body.operation_id))return json({ok:false,error:"OPERATION_ID_REQUIRED"},400);
  const operation=body.operation_id;
  const fingerprint=await privateIndex(JSON.stringify([actor_sub,key,state,body.expected_version,body.value]),env.ENCRYPTION_MASTER_KEY,"D1:fingerprint");
  const receipt=await sealAtRest({ok:true,operation_id:operation,actor_sub,case_id:key,state_id:state,version:next,payload_sha256:checksum},env.ENCRYPTION_MASTER_KEY,"D1:receipt:"+operation);
  const encryptedActor=await sealAtRest(actor_sub,env.ENCRYPTION_MASTER_KEY,"D1:actor:"+operation);
  try {
    // One INSERT statement atomically records the immutable receipt, applies CAS,
    // and runs state audit triggers. No in-memory retry cache or preflight race.
    await env.FABLE_DB.prepare("INSERT INTO synthetic_operations(operation_id,case_id,state_id,expected_version,request_sha256,payload_json,payload_sha256,result_json,actor_sub) SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM synthetic_operations WHERE operation_id=?)")
      .bind(operation,key,state,body.expected_version,fingerprint,payload,checksum,receipt,encryptedActor,operation).run();
    const saved=await env.FABLE_DB.prepare("SELECT request_sha256,result_json FROM synthetic_operations WHERE operation_id=?").bind(operation).first<{request_sha256:string;result_json:string}>();
    if(!saved)return json({ok:false,error:"RECEIPT_MISSING"},503);
    if(saved.request_sha256!==fingerprint)return json({ok:false,error:"OPERATION_ID_REUSED"},409);
    let restored;try{restored=await openAtRest(saved.result_json,env.ENCRYPTION_MASTER_KEY,"D1:receipt:"+operation);}catch{return json({ok:false,error:"AT_REST_DENIED"},403);}
    return new Response(JSON.stringify(restored),{status:200,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
  } catch(error) {
    const message=String(error);
    if(message.includes("VERSION_CONFLICT"))return json({ok:false,error:"VERSION_CONFLICT"},409);
    if(message.includes("CASE_NOT_FOUND"))return json({ok:false,error:"CASE_NOT_FOUND"},404);
    return json({ok:false,error:"STORAGE_FAILURE"},503);
  }
}
