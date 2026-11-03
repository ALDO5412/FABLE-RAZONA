# FABLE RAZONA — Auditoría predespliegue Fase 6.2

**Corte:** 2026-11-03 (America/Santiago)  
**Rama:** `feature/production-ready`  
**Resultado global:** **FAIL (NO-GO para despliegue desatendido)**. Los controles estáticos seleccionados pasan; subsisten bloqueos de seguridad y evidencia. Esta auditoría no certifica producción.

## 1. Alcance y fuentes

Se inspeccionó directamente mediante el conector GitHub el contenido de:

1. `wrangler.production.toml`
2. `scripts/provision-prod-workers-no-routes.sh`
3. `.github/workflows/provision-prod-workers-no-routes.yml`
4. `package.json`
5. `package-lock.json` (estructura inicial y dependencias directas, sin escaneo total ejecutado)
6. `docs/PRODUCTION_DEPLOYMENT_GUIDE.md`
7. Diffs de ocho commits recientes (`634cd302`, `e2d284f1`, `490b3f90`, `d6481af9`, `6fbbceeb`, `bcb20f76`, `cc7641ba`, `04a42198`).

Esta NO es una auditoría exhaustiva de todo el árbol, toda la historia Git ni de los secretos en GitHub/Cloudflare. No hubo inspección de la configuración remota de Cloudflare ni ejecución local de npm audit en este corte.

## 2. Matriz de resultados

| Control | Resultado | Evidencia y observación |
|---|---|---|
| Worker frontal `fable-razona-prod` `workers_dev=true` | PASS estático | Definido en TOML. **Exposición HTTP potencial** a través de workers.dev; no significa protegido por Access. |
| Frontal `preview_urls=false` | PASS estático | Valor explícito. |
| D06 `workers_dev=false`, `preview_urls=false` | PASS estático | Entorno `d06_bridge`. |
| D07 `workers_dev=false`, `preview_urls=false` | PASS estático | Entorno `d07_storage`. |
| `READY_FOR_CASES="false"` | PASS estático | Marcador administrativo, no interruptor universal. |
| `D07_DRIVE_POLICY="PRODUCTION_DISABLED"` | PASS estático | Bloquea operación Drive; impide dar PASS a Chat A POST → Chat B GET productivo. |
| `PROMOTE=false` | ND | No existe variable `PROMOTE` en el TOML; es condición del proceso de promoción y requiere verificación en controles externos. No se modifica. |
| Rutas de dominio propio comentadas | PASS estático | `# routes = ...`; no hay `routes` activa en TOML. |
| Script distingue frontal/D06/D07 | PASS revisión de código | `sections[0]` exige true; `sections[1..2]` false. Necesita reejecución de CI tras última modificación. |
| Script verifica vistas previas y rutas | PASS revisión de código | `preview_urls=false`, sin rutas ni triggers; no es prueba de ausencia de otras exposiciones Cloudflare. |
| Script `--execute` exige token, cuenta y frase de autorización | PASS revisión de código | Cuenta esperada y valores definidos; no revela token. |
| Workflow solo `workflow_dispatch`, sin `push` | PASS estático | Reinspeccionado y sin disparador automático. |
| Workflow secreto `CLOUDFLARE_PROD_API_TOKEN` | PASS referencia | Se referencia como GitHub environment secret; existencia y permisos NO verificables mediante esta lectura. |
| Aprobación por ejecución | **CORREGIDO; VALIDACIÓN PENDIENTE** | Antes el workflow fijaba una constante con la aprobación, invalidando su carácter explícito. Commit `187c5512`: input `approval` requerido; job y script lo validan. |
| Dominio Access correcto, política solo identidad aprobada y sin bypass | **FAIL / SIN EVIDENCIA** | Hay AUD y Team Domain en TOML, pero no se ha confirmado asociación real con el endpoint workers.dev. Bloqueo de seguridad. |
| Ausencia de secretos en archivos inspeccionados | PASS limitado | No se detectó clave privada, API key o token secreto en archivos de control inspeccionados. AUD, IDs D1/KV y team domain son identificadores, NO credenciales privadas; deben minimizarse en logs. |
| Ausencia de secretos en historial reciente | PASS limitado | Regex de material sensible sobre diffs de los ocho commits indicados: cero coincidencias. No se puede afirmar ausencia en toda la historia. |
| Búsqueda del repositorio completo por patrones de credenciales | ND | La búsqueda de código disponible cubre rama predeterminada y no garantiza cobertura de `feature/production-ready`, archivos ocultos ni historial. Un patrón de PEM produjo error de parser. |
| Dependencias exactas registradas | PASS estático | `wrangler 4.154.0`, `esbuild 0.28.2`, `jose ^5.10.0`, `typescript ^5.8.3`. Lockfile presente. |
| Auditoría de vulnerabilidades de TODO el árbol npm | **ND / PENDIENTE** | Fuentes públicas indican que Wrangler 4.154.0 no está afectado por el aviso del comando Pages desplegado en versiones anteriores; jose 5.10.0 no presenta vulnerabilidades directas conocidas en fuentes consultadas. Esto no sustituye `npm audit --audit-level=high` en lockfile actual. |
| Guía productiva actualizada para workers.dev | **CORREGIDO (documentación)** | Ajustada para distinguir frontal público potencial y privados; informa que no se posee `fable-razona.cl` y que el origen OAuth debe corregirse tras confirmar hostname. Commit `9ec182c0`. |
| Secretos de Worker, migraciones D1 y compatibilidad D06/D07 remotas | **ND** | No acreditados para este corte. No ejecutar migraciones por este informe. |
| CI tras última corrección de workflow | **ND** | Los runs offline anteriores PASS no prueban el commit de aprobación `187c5512` ni la configuración Access real. |

## 3. Vulnerabilidades y material sensible

- Consulta pública de advisories, 2026-11-03: Wrangler 4.154.0 supera los rangos vulnerables de GHSA-36p8-mvp6-cv38/CVE-2026-0933 (afectación anterior de `wrangler pages deploy`). Fuente: https://advisories.gitlab.com/pkg/npm/wrangler/ y https://security.snyk.io/package/npm/wrangler/4.14.0 .
- Para jose 5.10.0, fuentes OSV y NPMscan consultadas no revelaron una vulnerabilidad directa que afecte esa versión. https://osv.dev/list?ecosystem=npm&q=jose y https://npmscan.io/package/npm/jose%405.10
- Esto no demuestra ausencia de vulnerabilidades transitivas. Ejecutar `npm ci`, `npm audit --audit-level=high`, `npm run check`, `npm test`, y los tres `wrangler deploy --dry-run` con logs saneados sobre el commit objetivo, antes de promover.
- **No volcar secretos** en logs, commit, archivos .env ni formularios de asistencia.

## 4. Hallazgos bloqueantes y correcciones

1. **Corregido en GitHub**: la frase de aprobación estaba fijada dentro del workflow; ahora `workflow_dispatch.inputs.approval` exige el valor literal `CREATE_THREE_WORKERS_WITHOUT_ROUTES_ONLY`, referenciado por el job y `FABLE_PROD_APPROVAL`. Commit `187c5512c0d9917600900e79f30d78032bf51e20`.
2. **Pendiente (bloqueante)**: demostrar que Cloudflare Access protege el hostname workers.dev del frontal (incluidos accesos sin identidad), sin rutas alternativas, política Bypass ni endpoint expuesto.
3. **Pendiente**: verificar ausencia de secretos en todo el árbol e historial con escáner dedicado y revisar reportes de GitHub secret scanning; los ocho diffs inspeccionados no bastan.
4. **Pendiente**: correr pruebas de CI/dry-run y `npm audit` sobre la versión definitiva.
5. **Guía corregida en GitHub** (commit `9ec182c0`). **Pendiente**: confirmar ruta OAuth real y credenciales del Worker; `GOOGLE_OAUTH_ORIGIN` todavía usa `https://fable-razona.cl` aunque el dominio no pertenece al proyecto.
6. **Pendiente**: atestiguar permisos del token Cloudflare y protección de environment `production`. No consta verificación administrativa desde este conector.

## 5. Dictamen de despliegue

**NO-GO**: no se alcanza PASS global. Por tanto NO se creó commit de despliegue ni se reactivó `push`. El workflow permanece exclusivamente manual; no se ha autorizado `PROMOTE=true` ni `readyForCases=true` ni escrituras de expedientes reales.

Gates mínimos: CI actual PASS, secret scan real, Access comprobado para hostname exacto, OAuth y guía reconciliados, credenciales/privilegios remotos verificados, E2E sintético negativo y aprobación de despliegue no automática.  

## 6. Actualización documental

La guía fue corregida después de la primera emisión del informe: commit `9ec182c05feebe8c3204b2de6df89895beaeffbe`. Se mantiene el dictamen NO-GO por las restantes condiciones no acreditadas.

## 7. Actualización 2026-11-03 — corrección OAuth y revisión parcial de secretos

- **[V]** Commit `dfc70233da649d709d5c31de8adff79a3b8ff15a`: `GOOGLE_OAUTH_ORIGIN` se cambió al valor declarado `https://fable-razona-prod.aldofloresp.workers.dev`. **[ND]** La existencia del hostname y coincidencia de redirect URI autorizado de Google Cloud no están verificadas.
- El conector de búsqueda GitHub consultó por `api_key`, `secret`, `password`, `token` y `private_key` en el repositorio y devolvió cero resultados. **[ND]** No constituye `git grep` exhaustivo: su índice puede estar limitado a la rama predeterminada y omitir rutas o commits. No se ejecutó `git grep` local.
- Los identificadores Access AUD, Team Domain, D1/KV son configuraciones visibles, no claves privadas. Referencias a `secrets.CLOUDFLARE_PROD_API_TOKEN` son nombres de variables de GitHub Actions, no valores de token.
- **Pendiente**: scanner completo tipo `gitleaks`/GitHub secret scanning y `git grep` sobre el checkout objetivo, comprobando hallazgos sin publicar contenido secreto. Revisión del historial completo todavía no acreditada.
- **Pendiente**: `npm audit --audit-level=high` y suite CI sobre HEAD. No declarar PASS sin run asociado y conclusión `success`.
- La comprobación de Cloudflare Access en `workers.dev` permanece sin evidencia remota; abrir el frontal podría exponer endpoints. El bloqueo NO-GO se mantiene.

## 9. Resultado CI de postcorrección

**[V] PASS**: PR #28, run GitHub Actions `41632669979` (Validación técnica FABLE RAZONA, job `typecheck` `completed/success`), sobre commit `ed60a76ce039a4788da125893a6d1ac7ba4aa692`. Incluyó script `scripts/audit-secret-markers.sh` con resultado de ejecución satisfactorio; `npm audit --audit-level=high`, tests Node/Python, recuperación y navegador concluyeron. El script detecta patrones de secretos sin mostrar valores; la ausencia de coincidencias fuertes NO certifica el historial completo. La PR #28 está en Draft y ese script no se ha fusionado todavía en `feature/production-ready`.

**Bloqueo remoto subsistente:** no se acreditó la asociación Cloudflare Access con el hostname real `workers.dev`. El titular asume la verificación inmediatamente después de crear el endpoint. Un PASS de CI no confirma accesibilidad ni autenticación remotas.

## 10. Incidencia de despliegue por credenciales productivas (2026-11-03)

**Evidencia del job aportada por el titular:** tres `wrangler deploy --dry-run` llegaron a completarse, pero el script terminó con `Missing dedicated production Cloudflare credentials` y código de salida 3. Como `CLOUDFLARE_ACCOUNT_ID` figura asignado explícitamente en el workflow, el indicio principal es un `CLOUDFLARE_API_TOKEN` vacío/no disponible. Esto **no acredita** que el token almacenado sea inválido: puede no existir en el entorno `production`, tener otro nombre, o no estar accesible para ese job.

**Corrección de diagnóstico:** commit `0d75566186a9185e948dd9ea6a580f5d04100f5e`, `scripts/provision-prod-workers-no-routes.sh`: comprobación temprana para `--execute` con mensaje inequívoco y sin registrar el secreto; Worker frontal despliega y simula explícitamente el entorno raíz (`--env=""`). Los entornos D06 y D07 siguen invocándose por su nombre. El script conserva la negativa a desplegar sin credenciales, aprobación y cuenta esperada.

**Pendiente externo BLOQUEANTE:** verificar en GitHub → Settings → Environments → `production` → Environment secrets que existe una entrada **exactamente** `CLOUDFLARE_PROD_API_TOKEN`, con token Cloudflare Worker Scripts Edit y permisos de recursos necesarios. La herramienta de repositorio disponible no permite leer o escribir secretos de Actions ni demostrar su disponibilidad. No agregar credenciales a TOML, script, commit, workflow, conversación o logs. El workflow permanece manual; la corrección del script no ejecuta despliegues.

**Resultado:** falla por variable de entorno no resuelta; no certificada como fallo de tests ni de infraestructura Cloudflare. Reintento solo después de confirmar la configuración secreta y registrar la ejecución con conclusión verificable.
