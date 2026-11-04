# FABLE RAZONA — Evidencia GitHub Actions de validación P0

Fecha: 2026-11-04. PR #33. HEAD de rama inspeccionado: `811a0f0224f098c73e7e79654e5d2af95aad9800`.

## Procedencia y SHA exacto

Las ejecuciones de GitHub Actions se asociaron al HEAD de PR #33, pero **checkout ejecutado fue el merge sintético de la PR**: `004588eb8028e3bf4f3b7be284b899d7ab842d17`, generado por GitHub al combinar el HEAD `811a0f0...` con base `3871b42f977403bcbdf5fd3102b0acb05f503741`. No afirmar que se ejecutó directamente el árbol aislado del HEAD.

## Resultados observados

Tres workflows independientes, con dependencias instaladas en runner GitHub:

| Workflow | Run | Resultado |
|---|---:|---|
| P0 audit validation (no deploy) | 41797376316 | FAILURE |
| Validación técnica FABLE RAZONA | 41797375844 | FAILURE |
| Evidencia P0 (sin despliegue) | 41797376065 | FAILURE |

Los tres registros de `node --test` informan el mismo conteo por ejecución: **196 tests, 177 pass, 19 fail, 0 skipped, 0 cancelled, 0 todo**, salida 1. Son tres ejecuciones del mismo conjunto; **no sumar 588 como tests distintos**. En el workflow de validación técnica, `npm ci`, `npm run check` y el control del bundle terminaron con éxito; `npm test` falló. En el workflow de evidencia P0 se publicó un artefacto con logs, metadatos y lista de runs, pero el job terminó en fallo de suite.

## Evidencia verificable

- https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41797376316
- https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41797375844
- https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41797376065
- Artefacto ZIP de ejecución (ID 13306390611): https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41797376065/artifacts/13306390611
- SHA256 del ZIP reportado por upload-artifact: `5e9adc79c5602c2732406d374c8da86d8a706337c91c4056de0151ce03a246e6`.

Los logs originales permanecen en GitHub Actions y en el artefacto; este documento resume los resultados sin reproducir posibles secretos ni trazas completas.

## Diagnóstico de los 19 fallos

- **5 fallos** en `tests/d07-drive-frontend.test.mjs` (tests 34, 36, 38, 39, 40): `DRIVE_SETUP_REQUIRED` porque el fixture no define `D07_MEMORY_ENCRYPTION_KEY`, ahora exigida por el gateway.
- **1 fallo** en `tests/d07-google-drive.test.mjs` (test 45): concurrencia CAS esperaba status 409 y obtuvo 503. Requiere análisis de serialización del mock y de la ruta de error; no degradar el contrato CAS.
- **5 fallos** en `tests/d07-production-policy.test.mjs` (tests 72, 73, 75, 76, 77): fixture `base()` no define `D07_PROD_SYNTHETIC_ENCRYPTION_KEY`; el gate previo devuelve `DRIVE_SETUP_REQUIRED` en lugar de alcanzar los controles de ACL.
- **8 fallos** en `tests/remote-drive-actions.test.mjs` (tests 139, 140, 142, 143, 146, 148, 149, 150): los tests antiguos esperan estado Google Docs en claro o crean `GoogleDriveMemoryStorage` sin `encryptionKey`. Deben adaptar el bootstrap, el mock y los secretos sintéticos sin permitir plaintext en producción.

**Total: 5+1+5+8 = 19.** Estos diagnósticos se basan en las trazas y en la inspección del código; no constituyen correcciones ya probadas.

## Recibos y cifrado

No hay certificación completa: la suite tiene 19 fallos y los escenarios de integración frontal/E2E sintéticos no están todos verdes. El módulo de cifrado y las pruebas unitarias de ciphertext no bastan para acreditar el flujo completo. Mantener firmas HMAC y SHA-256 del envelope cifrado; no modificar recibos históricos sin migración auditada.

## Históricos

`LEGACY_PLAINTEXT_DOC` bloquea lectura y escritura de documentos antiguos sin cifrar. **Decisión vigente: rechazo seguro y migración histórica no autorizada**. Inventariar y ensayar con documentos sintéticos antes de considerar migración separada, con respaldo, control CAS, verificación de recibos y trazabilidad.

## Acciones siguientes

1. Actualizar fixtures y tests sintéticos con claves de cifrado separadas, sin cambiar el gate de producción.
2. Investigar el status 503 en concurrencia CAS; distinguir carrera del mock de defecto real.
3. Ejecutar de nuevo la PR y registrar logs y conteos sobre el nuevo merge SHA.
4. Certificar recibos únicamente cuando la suite esté verde y las pruebas de integridad y E2E sintéticas se hayan completado.
5. Mantener `READY_FOR_CASES=false`; no hacer merge, despliegue ni usar expedientes reales.

**Estado: VALIDATION_PENDING — NO LISTO PARA PRODUCCIÓN.**
