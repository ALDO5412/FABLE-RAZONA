# Pruebas de reparación — 2026-10-28

RELEASE_STATUS=VALIDATION_PENDING. Evidencia local sintética y tres preflights remotos fallidos.
Base: `4b1df6686b28aa3509bfb7c040db3f9d23840244`; correcciones identificadas por
los commits que incorporan este informe y por los runs posteriores registrados abajo.
Entorno local: Linux, Node 24.19.0; CI usa Node 22. No se equiparan sus resultados.

| Validación ejecutada | Resultado | Evidencia reproducible |
|---|---|---|
| npm ci con lock actualizado | PASS | npm-ci.txt |
| npm run check: frontal + dos Workers | PASS | typecheck.txt |
| npm test | PASS 116, FAIL 0, SKIP 0 | worker-tests.txt |
| Plugin Python | PASS 52 | plugin-tests.txt |
| Recuperación SQLite | PASS: integridad, FK, 12 triggers y rollback de migración fallida | recovery.txt |
| Chromium HTTPS | PASS tres escenarios: formulario origen propio, Origin null con CSRF, rechazo origen ajeno | browser.txt |
| Wrangler dry-run | PASS: frontal staging, bridge, storage y entrada predeterminada; sin deploy | dry-*.txt |
| npm audit | PASS: cero vulnerabilidades reportadas | audit-after.json; antes audit-before.json |
| git diff --check | PASS | Comando repetible sobre el diff de esta entrega |
| Inventario / duplicados | Generado desde archivos y lock | inventory.json; scripts/repository-inventory.py |
| Escaneo patrones secretos | 0 coincidencias en archivos versionados examinados | Método y límites en CLEANUP_REPORT |

Evidencias: `docs/evidence/repair-20261028/`. No se guardan logs de sesión autenticada,
JWT, respuestas OAuth ni archivos privados. El escaneo de patrones no reemplaza
una auditoría independiente o el examen completo del historial.

## Cobertura efectiva

La suite ejecuta Workers nativos, JWT firmados, Bridge con servidor Python real local,
D07 SQLite/DO, Drive simulado con CAS y recibos, pérdida de respuesta y reconciliación,
replay, aislamiento por principal/expediente, reinicio de proveedor/procesos locales,
inmutabilidad de auditoría y rollback. Las dos pruebas nuevas comprueban respaldo de
vault antes de sustitución (incluido fallo de readback) y reporte sin mensajes sensibles.
La prueba del bundle ahora rechaza JWT sin exp y exige D06; no conserva una expectativa
de acceso que contradiga las fuentes actuales. No se retira ningún control para pasar pruebas.

Los primeros comandos sin red fallaron o quedaron bloqueados al abrir servicios locales.
Se repitieron con permiso de red del entorno: 114/114 antes de cambios y 116/116 después.
La primera compilación Wrangler no pudo crear `/home/agent/.config/.wrangler`; se usó
`XDG_CONFIG_HOME=/tmp/fable-config`, sin cambiar HOME, credenciales ni política.
La regeneración del bundle reveló una expectativa antigua de prueba (200 sin D06);
se corrigió para verificar 403 sin D06 y 200 solo con mediación ligada al contexto.

## Remoto observado

Run: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40663935244
Job 122733572302; SHA 4b1df6686b28aa3509bfb7c040db3f9d23840244.
Inputs: maintenance=STAGING_ONLY; bootstrap_drive_vault=true; run_d1=true;
run_recovery=false; rotate_receipt_key=false. Pausa confirmada por el titular.

FAIL `GOOGLE_REFRESH_HTTP_400_INVALID_GRANT`. Extraído mediante el conector GitHub
de los logs del job, sin publicar logs completos. Instalación, typecheck, 114 pruebas
y tres dry-runs completados antes del preflight fallido. Access superado antes de Google.
Host Python, bootstrap Drive, despliegue y E2E SKIPPED. Es un rechazo real del grant,
no una prueba de fallo de CAS/idempotencia ni un PASS de persistencia.

Chat A/Chat B humanos reales, aislamiento remoto entre usuarios, persistencia tras
reinicio remoto y recuperación integral: NOT_TESTED. El harness HTTP sintético no
certifica integración del cliente ChatGPT ni del plugin instalado. No procede generar
FASE4_INTEGRATION_CERTIFIED.md ni cerrar defectos remotos.

## Publicación y ejecuciones posteriores

Correcciones publicadas en commit `658182f` (rama integration/staging-deploy).
Los logs locales guardados normalizan escapes ANSI y espacios al final de línea;
no se altera su resultado.

Commit validado posterior: `c905a9d9610c81ca631c0b3eefb42adc542f2479`.
CI Node 22: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40665326301 — PASS,
incluidas pruebas, auditoría, bundle, recuperación, plugin y Chromium.

Segundo dispatch manual: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40666578033
— FAIL, job 122742491165. Mismos inputs autorizados; verifica el workflow corregido y
su captura de errores, sin presumir renovado el grant. npm ci/check, bundle coherente,
audit, 116 pruebas y tres dry-runs PASS. Preflight vuelve a emitir
`GOOGLE_REFRESH_HTTP_400_INVALID_GRANT`; fases mutantes y E2E SKIPPED.

Artefacto 12806267790, `fable-staging-results-40666578033-1`, 354 bytes;
SHA-256 del ZIP descargado:
`88299377bcab9c64c4141de04dc27d827bf91dbdaab773894101d562a1bc5303`.
Se comprobó digest, única entrada step-preflight.json, run y commit; JSON conservado
como `remote-step-preflight.json`. Esto cierra D17, no el error OAuth.

PR: https://github.com/ALDO5412/FABLE-RAZONA/pull/10 (borrador, VALIDATION_PENDING).
No hay merge a main, despliegue de producción ni ejecución de D08/D11/D12.
Se conserva abierto el bloqueo externo. El tercer dispatch se ejecutó después,
por la nueva instrucción expresa del titular, como se registra a continuación.


## Tercer intento de refresh solicitado expresamente

Ante la orden «Refresca tú tienes autorización expresa», se ejecutó de nuevo el
workflow con el secreto almacenado en Actions, sin leer ni exponer su valor.
Run: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40667896348
Job: 122746982676; commit f41128582c700afd702fe0aad3cae2d547605f58.
Inputs iguales: STAGING_ONLY, bootstrap_drive_vault=true, run_d1=true,
run_recovery=false y rotate_receipt_key=false.

Instalación, typecheck, coherencia de bundle, audit, suite y compilación completados.
Preflight FAIL: GOOGLE_REFRESH_HTTP_400_INVALID_GRANT. Bootstrap, secretos Worker,
despliegues y E2E SKIPPED. Google rechazó realmente el intercambio refresh; no se
emitió un token nuevo ni se alteró el vault. Autorización del titular y validez del
grant Google son controles distintos.

Artefacto 12807730006, 354 bytes; digest ZIP verificado:
`dcc96ce0392228575056b5ba5840818c84614fbb46b4c04f01c86f24d1f87ca6`.
Única entrada step-preflight.json, identidad/run/commit comprobados; copia saneada
remote-refresh-attempt3.json. El intento de consultar solo metadatos de GitHub
Secrets devolvió HTTP 403 Resource not accessible by integration; no se obtuvo
ningún secreto y ello no impidió que Actions usara su valor almacenado.

La intervención pendiente sigue siendo el consentimiento OAuth autenticado ante
Google y la actualización segura del refresh token. Las herramientas conectadas
no proporcionan un flujo de consentimiento del cliente FABLE ni exportan refresh
tokens del conector Drive. No se puede reemplazar el grant rechazado por una clave
inventada o por credenciales del conector. No se certifica integración remota.

## Continuación sin dependencia de Google

Commit 72fef9967b2691738d5ee49e2eda29f3b4643df5: modo diagnostics_only del workflow,
job separado sin token Cloudflare ni credenciales Google. Instalación con lock,
typecheck y suite local 119/119 PASS (diagnostics-tests.txt y diagnostics-typecheck.txt).
Dry-run frontal staging PASS, sin deploy. CI Node 22 40668946888 PASS.
Se reutiliza el helper firmado; no se sustituye por una comprobación de salud.

Run remoto 40668968744, job 122750602020: Access PASS, Python FAIL con
PYTHON_VERIFY_HTTP_401; job deploy SKIPPED. Google/Drive/service binding NOT_TESTED.
Artefacto 12807636647 descargado y verificado, digest
9e705819e23de4cf2769ae5fdcf1e606073cce1ce993bee1f3976d06b8acb5eb.
Recibo: access-python-diagnostics.json. El nuevo fallo es autenticación de transporte,
sin inferir que se conoce el secreto desplegado o que su firma haya sido evaluada.
Procedimiento de investigación: ACCESS_PYTHON_DIAGNOSTICS.md. Sin certificación FASE 4.

CI de evidencia publicada: 40669601687 PASS sobre f384809. El PR tenía un
conflicto add/add por la copia antigua del workflow añadida a main en 3871b42.
Se resolvió exclusivamente en integración, commit 09c2436, preservando su contenido
probado. Se comparó git write-tree con HEAD^{tree} antes de confirmar: ambos
`c84dbe3b4e2e6f7d496b8e494cd4cc5f4384bedc`. No cambió ningún byte del árbol
de trabajo por esa sincronización; no se repitieron pruebas locales idénticas.
main y la condición de PR en borrador se mantienen; sin fusión del PR.

## Reparación adicional D18: intención autenticada antes de CAS

Regresión reproducida antes del cambio: edición conjunta de contenido y su hash
después de CAS con respuesta perdida podía recibir PASS_READBACK al reintentar.
La prueba falló con Missing expected rejection (write-intent-before.txt).
Ahora la intención HMAC autentica el estado completo antes de CAS y se verifica
antes de crear un recibo pendiente. Incluye pruebas adversarias, compatibilidad
de recibos completos anteriores y cuarentena de pendientes sin firma.

npm ci y typecheck PASS. Suite total 124/124 PASS, sin skips
(write-intent-tests.txt). Dry-run frontal staging PASS; no hubo deploy
(write-intent-dryrun.txt). Detalles en D07_WRITE_INTENT_HARDENING.md.
Se conservan los bloqueos remotos y D07 sigue abierto como integración.
