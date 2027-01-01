import constitucionalWasm from "../experimental/fable-constitucional-blood/constitucional.wasm";

// Solo contrato de prueba. El motor de decisión reside en Blood/Wasm.
const headers = {"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"};
const json = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers});
type Flags = "hechos" | "derecho" | "fuente_primaria" | "competencia" | "plazo" | "revision_humana";
const fields: readonly Flags[] = ["hechos","derecho","fuente_primaria","competencia","plazo","revision_humana"];
const reasons = ["CONTROLES_DECLARADOS", "FALTAN_HECHOS", "FALTA_DERECHO", "FALTA_FUENTE_PRIMARIA", "FALTA_COMPETENCIA", "FALTA_PLAZO", "PENDIENTE_REVISION_HUMANA"];

export async function constitutionalSynthetic(request:Request, env:{ENABLE_SYNTHETIC_TESTS?:string}):Promise<Response> {
  if(env.ENABLE_SYNTHETIC_TESTS!=="true")return json({ok:false,error:"DISABLED"},503);
  if(request.method!=="POST")return json({ok:false,error:"METHOD_NOT_ALLOWED"},405);
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return json({ok:false,error:"INVALID_CONTENT_TYPE"},415);
  if(Number(request.headers.get("content-length")||0)>1024)return json({ok:false,error:"TOO_LARGE"},413);
  let body:unknown;
  try { const raw=await request.text(); if(raw.length>1024)return json({ok:false,error:"TOO_LARGE"},413); body=JSON.parse(raw); }
  catch { return json({ok:false,error:"INVALID_JSON"},400); }
  if(!body || typeof body!=="object" || Array.isArray(body))return json({ok:false,error:"INVALID_INPUT"},400);
  const data=body as Record<string,unknown>;
  if(typeof data.case_id!=="string" || !/^TEST-[A-Z0-9_-]{4,60}$/.test(data.case_id)
      || Object.keys(data).length!==7 || Object.keys(data).some(k=>k!=="case_id" && !fields.includes(k as Flags))
      || fields.some(k=>typeof data[k]!=="boolean"))return json({ok:false,error:"SYNTHETIC_FLAGS_ONLY"},400);
  const mask=fields.reduce((bits,k,i)=>bits | (data[k] ? (1<<i) : 0),0);
  try {
    const instance=new WebAssembly.Instance(constitucionalWasm,{});
    const evaluate=(instance.exports as {fable_constitucional_evaluar?:unknown}).fable_constitucional_evaluar;
    if(typeof evaluate!=="function")throw new Error("WASM_EXPORT_MISSING");
    const code=evaluate(mask);
    if(!Number.isInteger(code) || code<0 || code>=reasons.length)throw new Error("WASM_RESULT_INVALID");
    return json({ok:true,case_id:data.case_id,code,reason:reasons[code],classification:code===0?"[I]":"[ND]",source_verification:"DECLARED_BY_CALLER",legal_conclusion:false,ready_for_cases:false});
  } catch { return json({ok:false,error:"ENGINE_UNAVAILABLE"},503); }
}
