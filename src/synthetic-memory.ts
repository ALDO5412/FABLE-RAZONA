// Synthetic-only memory test, disabled unless ENABLE_SYNTHETIC_TESTS = "true".
// Must be called only after Cloudflare Access JWT authorization in index.ts.
export interface TestEnv {FABLE_DB?: D1Database; ENABLE_SYNTHETIC_TESTS?: string}
type Body = {case_id?:unknown; state_id?:unknown; value?:unknown; expected_version?:unknown};
const json = (data:unknown,status=200) => new Response(JSON.stringify(data), {status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const idOk=(v:unknown) => typeof v==="string" && /^TEST-[A-Z0-9_-]{4,60}$/.test(v);
async function sha256(payload:string):Promise<string> {
  const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(payload)));
  return Array.from(bytes).map(x=>x.toString(16).padStart(2,"0")).join("");
}
export async function syntheticMemory(request:Request,env:TestEnv):Promise<Response> {
  if(env.ENABLE_SYNTHETIC_TESTS!=="true")return json({ok:false,error:"DISABLED"},503);
  if(!env.FABLE_DB)return json({ok:false,error:"D1_BINDING_MISSING"},503);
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
    try { value=JSON.parse(row.payload_json); }
    catch { return json({ok:false,error:"INVALID_STORED_JSON"},500); }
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
  const payload=JSON.stringify(body.value);
  const checksum=await sha256(payload);
  const existing=await env.FABLE_DB.prepare("SELECT case_id FROM cases WHERE case_id=? AND status='synthetic'").bind(key).first();
  if(!existing)return json({ok:false,error:"CASE_NOT_FOUND"},404);
  let result;
  if(body.expected_version===0)result=await env.FABLE_DB.prepare("INSERT OR IGNORE INTO case_states(case_id,state_id,version,payload_json,payload_sha256) VALUES(?,?,1,?,?)").bind(key,state,payload,checksum).run();
  else result=await env.FABLE_DB.prepare("UPDATE case_states SET version=?,payload_json=?,payload_sha256=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE case_id=? AND state_id=? AND version=?").bind(next,payload,checksum,key,state,body.expected_version).run();
  if(!result.meta.changes)return json({ok:false,error:"VERSION_CONFLICT"},409);
  // SQLite triggers provide atomic audit alongside each successful write.
  return json({ok:true,case_id:key,state_id:state,version:next});
}

