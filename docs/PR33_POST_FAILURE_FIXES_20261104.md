# PR #33 — Correcciones posteriores a la evidencia P0 (2026-11-04)

## Alcance y línea base

HEAD inicial: `517671ec4b527bd8286edadb18fceebc1b62203a`. Evidencia anterior: 196 pruebas, 177 aprobadas, 19 fallidas, 0 omitidas, en el merge sintético `004588eb8028e3bf4f3b7be284b899d7ab842d17`. Fuente: `docs/PR33_GITHUB_ACTIONS_EVIDENCE_20261104.md`.

## Cambios aplicados en la rama de remediación

1. `tests/d07-drive-frontend.test.mjs`: incorpora `D07_MEMORY_ENCRYPTION_KEY` sintética al fixture Miniflare, manteniendo el fail-closed del gateway.
2. `tests/d07-production-policy.test.mjs`: incorpora `D07_PROD_SYNTHETIC_ENCRYPTION_KEY` sintética separada.
3. `tests/fixtures/google-drive-api.mjs`: reutiliza la promesa de cifrado del estado inicial para evitar IV/ciphertext inconsistentes cuando dos lecturas concurrentes construyen el mismo snapshot antes del CAS.
4. `scripts/test-remote-e2e-drive.js`: añade `D07_MEMORY_ENCRYPTION_KEY` a la configuración obligatoria y al grupo de secretos del Worker frontal; inicializa Google Docs con `sealAtRest` y verifica readback con `openAtRest` y AAD específico del caso, estado, documento y pestaña. Se elimina la escritura de JSON de memoria en claro del bootstrap de prueba.
5. `tests/remote-drive-actions.test.mjs`: adapta claves sintéticas, descifrado del mock de bootstrap y constructores de proveedores; conserva la prueba de claves obligatorias.

No se modifica `src/d07-google-drive.mjs`, la política de rechazo de documentos históricos sin cifrar, `wrangler.production.toml` ni `READY_FOR_CASES`.

## Revalidación

Los commits de la PR activaron los workflows de validación **sin despliegue** asociados al HEAD de corrección `770bd492b603a62b26a7c512f34976901d79a7e6`:

- Auditoría P0: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41798419915
- Validación técnica: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41798419923
- Evidencia P0: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41798419925

**Estado al redactar:** ejecución en curso, sin conteos posteriores verificables. No declarar PASS, ni certificación de recibos, ni autorización de producción hasta obtener resultados y evidencia de los nuevos runs. Los tests se ejecutan sobre el merge sintético de PR, cuyo SHA debe extraerse del checkout de Actions, no suponerse igual al HEAD.

## Pendientes

- Obtener logs y conteos de los tres nuevos runs; revisar especialmente CAS concurrente y bootstrap cifrado.
- Si quedan fallos, identificar y corregir la causa raíz sin relajar la criptografía, las verificaciones de recibos ni los controles de acceso.
- Confirmar tests de lectura, escritura, replay, readback, recibos y rechazo de documentos legacy.
- Mantener la migración histórica sin autorizar y sin ejecutar.

**Estado:** `VALIDATION_PENDING`; `READY_FOR_CASES=false`; no producción, no expedientes reales, no merge.
