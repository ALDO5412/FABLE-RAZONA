import { runStirling } from "./stirling-pdf.js";
import { WORKER_VERSION } from "./version.js";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { PROJECT_MEMORY, memoryStatus } from "./project-memory.js";
import { handleGoogleDrive } from "./google-drive.js";
import { d1Diagnostics } from "./d1-diagnostics.js";
import { syntheticMemory } from "./synthetic-memory.js";
import { mediate, type MediationEnv } from "./d06-mediation.js";

export interface Env extends MediationEnv {
  ENCRYPTION_MASTER_KEY?:string;
  STIRLING_PDF_URL?:string;
  STIRLING_PDF_API_KEY?:string;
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
    const mediationFailure = await mediate(request,env,principal.sub);
    if (mediationFailure) return mediationFailure;
    if (url.pathname === "/api/pdf/ocr") return runStirling(request,env);
    if (url.pathname.startsWith("/oauth/google/") || url.pathname === "/api/drive" || url.pathname.startsWith("/api/drive/")) {
      return handleGoogleDrive(request, env, principal.sub);
    }
    if (url.pathname === "/api/tests/synthetic-memory") {
      return syntheticMemory(request, env, principal.sub);
    }
    if (url.pathname === "/api/diagnostics/d1" && request.method === "GET") {
      const diagnosis = await d1Diagnostics(env);
      return json(diagnosis, diagnosis.ok ? 200 : 503);
    }
    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({service:"FABLE RAZONA",version:WORKER_VERSION,status:"staging",readyForCases:false,memory:memoryStatus()});
    }
    if (url.pathname === "/") {
      return new Response("FABLE RAZONA — preparación técnica. Acceso a expedientes deshabilitado.", {
        headers: {"content-type":"text/plain; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}
      });
    }
    if (url.pathname === "/api/memory" && request.method === "GET") {
      return json({ok:true,status:memoryStatus(),project:PROJECT_MEMORY});
    }
    if (url.pathname === "/api/memory") {
      return json({ok:false,error:"READ_ONLY",notice:"Solo configuración del proyecto; no admite datos de expedientes."},405);
    }
    if (url.pathname === "/api/cases" && request.method === "GET") {
      return json({ok:true,cases:[],notice:"Sin expedientes incorporados. Memoria de expedientes deshabilitada; D1 reservado para pruebas sintéticas."});
    }
    if (url.pathname === "/api/analyze" && request.method === "POST") {
      return json({ok:false,error:"NOT_ENABLED",notice:"Requiere almacenamiento seguro, trazabilidad y autorización explícita."},503);
    }
    return json({ok:false,error:"NOT_FOUND"},404);
  }
};



