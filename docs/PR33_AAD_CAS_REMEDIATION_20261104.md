# PR #33 — Remediación de AAD y concurrencia CAS, 2026-11-04

## Base y hallazgos

Base: `b6340ad0b3f02408d2153e9f0d8eacc33e288be1`. La ejecución anterior registró 196 pruebas: auditoría P0 189 PASS/7 FAIL y validación técnica 188 PASS/8 FAIL. Los fallos de `MEMORY_DECRYPTION_FAILED` afectan fixtures de frontend y E2E remoto; el test de CAS concurrente registró dos escrituras exitosas cuando se esperaba una.

## Cambios

- `tests/fixtures/google-drive-api.mjs` (commit `226b19d7`): mock de Google Docs con `encryptionKey` y `encryptionContext` configurables; cifra/descifra con la clave y AAD correspondientes a cada fixture. El control CAS verifica y reserva la revisión nativa antes de continuar con el procesamiento asíncrono; una segunda escritura con revisión obsoleta no puede resultar aceptada por el mock.
- `tests/d07-drive-frontend.test.mjs` (commit `8368ff64`): contexto AAD del mock derivado de case/state/file/tab de la ACL sintética; clave consistente con el gateway.
- `tests/remote-drive-actions.test.mjs` (commit `ce087aa2`): contexto AAD y clave del mock alineados con bootstrap y proveedor remoto sintético.

**Alcance:** únicamente tests y fixtures. No se ha modificado el código de cifrado productivo, los recibos, la política `LEGACY_PLAINTEXT_DOC`, el archivo Wrangler productivo ni el flag `READY_FOR_CASES`.

## Nueva ejecución CI

Commit de código para revalidación: `ce087aa22294319ed7f2dc0cea7f47572e3161f1`.

- Auditoría P0: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41799291448
- Validación técnica: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41799291457
- Evidencia P0: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41799291643

**Estado en la última consulta:** dos jobs en ejecución; evidencia P0 pendiente. No existen aún conteos posteriores verificables ni un PASS. Se debe consultar el merge SHA efectivo en los logs y conservar artefactos de las ejecuciones concluidas.

## Dictamen

`VALIDATION_PENDING` — cifrado y recibos **NO CERTIFICADOS** hasta aprobar todas las pruebas pertinentes y verificar CAS, readback, integridad HMAC, idempotencia y rechazo de legacy. No realizar despliegues, merge, migración histórica ni uso de expedientes reales. Mantener `READY_FOR_CASES=false`.
