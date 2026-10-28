# Componentes y dependencias

Inventario ejecutable: `python3 scripts/repository-inventory.py`.
Salida: `docs/evidence/repair-20261028/inventory.json`, con paths, tamaño, SHA-256,
duplicados exactos y cada entrada de dependencia del lock. Se excluye a sí mismo
para evitar un hash circular. Describe el árbol final de trabajo; no certifica servicios.

| Componente | Fuente / dependencia | Función y límite |
|---|---|---|
| Worker base | src/index.ts; wrangler.toml | Access JWT, D06, endpoints y OAuth. Configuración de producción preservada; sin deploy. |
| Frontal staging | src/d07-worker.ts; wrangler.staging.toml | Selección explícita Drive v2, ACL TEST, principal y mediación. |
| Bridge D06 privado | d06-bridge-worker/src/index.ts | Service binding, token privado, timeout y contexto del verificador Python. |
| Python D06 | plugin-candidate/runtime/fable_runtime/mediation.py; Dockerfile.python; render.yaml | Servicio externo autenticado; candidato no promovido. Python 3.12 y biblioteca estándar. Imagen base sin fijación por digest: riesgo de reproducibilidad pendiente. |
| D07 Drive v2 | src/d07-drive-gateway.ts; src/d07-google-drive.mjs | Docs nativos, requiredRevisionId, ledger, recibo HMAC y readback. Solo TEST. |
| D07 DO/v1 | d07-storage-worker; src/d07-memory.ts; src/d07-storage.ts | Compatibilidad sintética y Durable Object aislado, sin fallback desde errores Drive. |
| OAuth / vault | src/google-drive.js; KV staging | PKCE, identidad, cifrado y vínculo Access; requiere grant válido. |
| D1 | migrations/0001…0006; src/synthetic-memory.ts | CAS/idempotencia/auditoría; ensayos y rollbacks locales. |
| Memoria de proyecto | src/project-memory.ts | Reglas versionadas de solo lectura; memoria real de expedientes deshabilitada. |
| Bundle Dashboard | scripts/dashboard-entry.ts → deploy/worker.js | Generación por npm run build:dashboard; deriva del Worker base, no del frontal Drive v2. |
| Administración TEST | scripts/test-remote-*.js; backup-restore-remote.js | Configuraciones fijadas a staging; flags y autorización antes de mutar. |
| Diagnóstico remoto sin deploy | scripts/diagnose-staging.js; job diagnose | Access + Python firmado; sin Google, token Cloudflare, almacenamiento ni deploy. No acredita service binding del Worker. |
| Autenticación preflight staging | scripts/staging-google-auth.js; scripts/staging-service-account.py | OAuth por defecto o Service Account explícita. SDK google-auth y requests con lock/hash en scripts/requirements-service-account.txt; solo lectura de fixture compartido. No modifica el Worker ni E2E. |
| Pruebas | tests/; plugin-candidate/tests/ | Fixtures sintéticos separados del runtime; navegador local con TLS de prueba. |
| CI | .github/workflows/ | Validación, evidencia y dispatch manual staging; sin producción automática. |
| Historial / jurídico | docs/; docs/evidence/; plugin-candidate/history/ | Preservados; índice vigente en README y REPAIR_STATUS. |

Dependencia de ejecución npm: jose (lock 5.10.0). Herramientas directas:
Wrangler 4.154.0, workers-types 5.20261028.1, esbuild 0.28.2 y TypeScript
(lock 5.9.3). Dependencias transitivas exactas e integridades: package-lock.json
y JSON de inventario. Playwright 1.56.1 es herramienta efímera de validación del
workflow, instalada sin modificar el lock. Google APIs, Cloudflare y Render son
dependencias externas; su disponibilidad y autorización requieren prueba remota.
