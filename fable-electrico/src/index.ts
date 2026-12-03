export interface Env {
  ELECTRICO_API_TOKEN?: string;
  ELECTRICO_DB?: D1Database;
  ELECTRICO_ALLOW_CASES?: string;
}
const json = (body: unknown, status=200) => Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const identifier = /^[a-zA-Z0-9_-]{1,64}$/;
export function authorize(token: string | undefined, expected: string | undefined): boolean {
  if (!expected || !token || token.length !== expected.length) return false;
  let diff=0; for(let i=0;i<token.length;i++) diff|=token.charCodeAt(i)^expected.charCodeAt(i);
  return diff===0;
}
export default {
 async fetch(request:Request,env:Env):Promise<Response> {
  const path=new URL(request.url).pathname;
  if(path==="/health" && request.method==="GET") return json({service:"fable-electrico",readyForCases:false,storageConfigured:!!env.ELECTRICO_DB});
  if(!authorize(request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1],env.ELECTRICO_API_TOKEN)) return json({error:"unauthorized"},401);
  if(!env.ELECTRICO_DB) return json({error:"isolated_storage_not_configured"},503);
  if(path==="/v1/electrico/cases" && request.method==="POST") {
    // Explicitly refuse real case intake until independent access control and audit verification.
    if(env.ELECTRICO_ALLOW_CASES!=="synthetic-only") return json({error:"case_intake_disabled"},403);
    let data:unknown; try {data=await request.json()} catch {return json({error:"invalid_json"},400)}
    if(!data || typeof data!=="object") return json({error:"invalid_payload"},400);
    const body=data as Record<string,unknown>;
    if(body.synthetic!==true || typeof body.id!=="string" || !identifier.test(body.id) || typeof body.question!=="string" || body.question.length>4000 || !body.id.startsWith("SYN-")) return json({error:"synthetic_cases_only"},422);
    const id=body.id;
    try {
      const exists=await env.ELECTRICO_DB.prepare("SELECT id FROM cases WHERE id=?").bind(id).first();
      if(exists) return json({error:"case_exists"},409);
      await env.ELECTRICO_DB.prepare("INSERT INTO cases (id, tenant, question, synthetic) VALUES (?, 'fable-electrico', ?, 1)").bind(id,body.question).run();
      return json({id,tenant:"fable-electrico",synthetic:true},201);
    } catch {return json({error:"storage_failure"},503)}
  }
  if(path.startsWith("/v1/electrico/cases/") && request.method==="GET") {
    const id=path.slice("/v1/electrico/cases/".length);
    if(!identifier.test(id) || !id.startsWith("SYN-")) return json({error:"not_found"},404);
    try {
      const row=await env.ELECTRICO_DB.prepare("SELECT id, question, synthetic FROM cases WHERE id=? AND tenant='fable-electrico' AND synthetic=1").bind(id).first();
      return row?json({case:row,tenant:"fable-electrico"}):json({error:"not_found"},404);
    } catch {return json({error:"storage_failure"},503)}
  }
  return json({error:"not_found"},404);
 }
};
