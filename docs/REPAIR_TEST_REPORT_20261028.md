# Pruebas de reparación — 2026-10-28

RELEASE_STATUS=VALIDATION_PENDING. Evidencia local sintética y un preflight remoto fallido.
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
no se altera su resultado. Los identificadores de CI posteriores se añaden tras su ejecución. No hay merge
a main, despliegue en producción ni ejecución de D08/D11/D12.
