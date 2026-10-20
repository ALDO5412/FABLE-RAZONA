// Consultas de diagnóstico exclusivamente con datos sintéticos.
// No habilita escritura HTTP ni expone estados de expedientes.
export interface D1Env { FABLE_DB?: D1Database }
export async function d1Diagnostics(env: D1Env): Promise<{ok:boolean; connected:boolean; tables?:string[]; syntheticCases?:number; error?:string}> {
  if (!env.FABLE_DB) return {ok:false,connected:false,error:"D1_BINDING_MISSING"};
  try {
    const required = ["audit_events","case_states","cases"];
    const result = await env.FABLE_DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('cases','case_states','audit_events') ORDER BY name"
    ).all<{name:string}>();
    const present = (result.results ?? []).map(r => r.name);
    if (!required.every(name => present.includes(name))) return {ok:false,connected:true,tables:present,error:"SCHEMA_INCOMPLETE"};
    const count = await env.FABLE_DB.prepare("SELECT COUNT(*) AS n FROM cases WHERE status = ?").bind("synthetic").first<{n:number}>();
    return {ok:true,connected:true,tables:present,syntheticCases:Number(count?.n ?? 0)};
  } catch {
    return {ok:false,connected:true,error:"D1_QUERY_FAILED"};
  }
}
