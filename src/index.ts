import {permits} from "./d06-authorization.js";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { syntheticMemory } from "./synthetic-memory.js";
import { mediate, type MediationEnv } from "./d06-mediation.js";

export interface Env extends MediationEnv {
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  DEEPSEEK_API_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  FABLE_AUTH_KV?: KVNamespace;
  FABLE_DB?: D1Database;
  ENABLE_SYNTHETIC_TESTS?: string;
}

const headers = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
};

function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers });
}

function config(env: Env): { domain: string; audience: string } | null {
  const domain = (env.ACCESS_TEAM_DOMAIN || "").trim().replace(/^https:\/\//, "").replace(/\/$/, "");
  const audience = (env.ACCESS_AUD || "").trim();
  if (!domain || !audience || !/^[a-zA-Z0-9.-]+\.cloudflareaccess\.com$/.test(domain)) return null;
  return {domain, audience};
}

export async function authorizePrincipal(request: Request, env: Env): Promise<{sub:string;email:string}|null> {
  const c = config(env);
  if (!c) return null; // Fail closed when Cloudflare Access is not configured.
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return null;
  try {
    const issuer = `https://${c.domain}`;
    const keys = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    const verified = await jwtVerify(token, keys, { issuer, audience: c.audience, algorithms: ["RS256"], requiredClaims: ["sub", "email", "exp"] });
    const allowed = typeof verified.payload.sub === "string" && verified.payload.sub.length > 0
      && typeof verified.payload.email === "string"
      && verified.payload.email.trim().toLowerCase() === "aldofloresp@gmail.com";
    return allowed ? {sub:verified.payload.sub as string,email:verified.payload.email as string} : null;
  } catch { return null; }
}

export async function authorize(request:Request,env:Env):Promise<boolean> { return (await authorizePrincipal(request,env))!==null; }

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // A public liveness probe contains no project or case details.
    if (url.pathname === "/healthz" && request.method === "GET") return json({ok:true});
    const principal=await authorizePrincipal(request,env);
    if (!principal) return json({ok:false,error:"UNAUTHORIZED"},401);
    const authorization = await mediate(request,env,principal.sub);
    if (authorization instanceof Response) return authorization;
    // No case grant authorizes unrelated administrative or documentary operations.
    if (url.pathname !== "/api/tests/synthetic-memory") return json({ok:false,error:"OPERATION_SCOPE_NOT_CONFIGURED"},403);
    let caseId:unknown;
    if(request.method==="GET")caseId=url.searchParams.get("case_id");
    else if(request.method==="POST"){
      try {caseId=(await request.clone().json() as {case_id?:unknown}).case_id;}catch{return json({ok:false,error:"INVALID_JSON"},400);}
    }else return json({ok:false,error:"METHOD_NOT_ALLOWED"},405);
    if(!permits(authorization,caseId,request.method==="GET"?"MEMORY_READ":"MEMORY_WRITE"))
      return json({ok:false,error:"D06_SCOPE_DENIED"},403);
    if (url.pathname === "/api/tests/synthetic-memory") {
      return syntheticMemory(request, env, principal.sub);
    }
    return json({ok:false,error:"NOT_FOUND"},404);
  }
};



