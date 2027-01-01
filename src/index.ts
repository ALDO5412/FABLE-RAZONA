import { createRemoteJWKSet, jwtVerify } from "jose";
import { PROJECT_MEMORY, memoryStatus } from "./project-memory.js";
import { handleGoogleDrive } from "./google-drive.js";
import { d1Diagnostics } from "./d1-diagnostics.js";
import { syntheticMemory } from "./synthetic-memory.js";
import { clasificarDeudor } from "./quiebra-legal.js";


export interface Env {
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

export async function authorize(request: Request, env: Env): Promise<boolean> {
  const c = config(env);
  if (!c) return false; // Fail closed when Cloudflare Access is not configured.
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return false;
  try {
    const issuer = `https://${c.domain}`;
    const keys = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    const verified = await jwtVerify(token, keys, { issuer, audience: c.audience, algorithms: ["RS256"] });
    return typeof verified.payload.sub === "string" && verified.payload.sub.length > 0
      && typeof verified.payload.email === "string"
      && verified.payload.email.trim().toLowerCase() === "aldofloresp@gmail.com";
  } catch { return false; }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // A public liveness probe contains no project or case details.
    if (url.pathname === "/healthz" && request.method === "GET") return json({ok:true});
    if (!(await authorize(request, env))) return json({ok:false,error:"UNAUTHORIZED"},401);
    if (url.pathname.startsWith("/oauth/google/") || url.pathname === "/api/drive" || url.pathname.startsWith("/api/drive/")) {
      return handleGoogleDrive(request, env);
    }
    if (url.pathname === "/api/tests/synthetic-memory") {
      return syntheticMemory(request, env);
    }
    if (url.pathname === "/api/diagnostics/d1" && request.method === "GET") {
      const diagnosis = await d1Diagnostics(env);
      return json(diagnosis, diagnosis.ok ? 200 : 503);
    }
    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({service:"FABLE RAZONA",version:"0.3.1",status:"staging",readyForCases:false,memory:memoryStatus()});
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

    // Ruta sintética de clasificación FQ-01 (solo datos de prueba, no habilita casos reales)
    if (url.pathname === "/api/quiebra/clasificar" && request.method === "POST") {
      try {
        const body = await request.json() as Record<string, unknown>;
        // Fuerza modo sintético: rechaza si no lleva marca explícita
        if (body.synthetic !== true) {
          return json({ok:false, error:"SYNTHETIC_ONLY", notice:"Solo se aceptan clasificaciones sintéticas."}, 400);
        }
        const result = clasificarDeudor({
          isLegalEntity: typeof body.isLegalEntity === "boolean" ? body.isLegalEntity : undefined,
          isNaturalPerson: typeof body.isNaturalPerson === "boolean" ? body.isNaturalPerson : undefined,
          hasCommercialActivity: typeof body.hasCommercialActivity === "boolean" ? body.hasCommercialActivity : undefined,
        });
        return json({ok:true, ...result, readyForCases:false, certification:"NOT_GRANTED"});
      } catch {
        return json({ok:false, error:"INVALID_JSON"}, 400);
      }
    }

    return json({ok:false,error:"NOT_FOUND"},404);
  }
};

