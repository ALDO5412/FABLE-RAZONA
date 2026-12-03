# Estado P1 — Persistencia y recuperación — FABLE RAZONA

**Fecha:** 5 de noviembre de 2026  
**Rama:** `remediation/cloudflare-and-validation`  
**Estado global:** `VALIDATION_PENDING`  
**READY_FOR_CASES:** `false`  
**Estado P1:** Cierre parcial a nivel de código y pruebas sintéticas; sin certificación de infraestructura real.

## Alcance revisado

| Subsistema | Evidencia a nivel de código | Límite |
|---|---|---|
| Google Drive (`GoogleDriveMemoryStorage`) | Cifrado AES-GCM, AAD, CAS por revisión nativa, readback, recibos firmados, reconciliación de operaciones y rechazo de repetición del último recibo si cambia el hash del documento | Sin ensayo de caída real del proveedor |
| D1 (`FABLE_DB`) | Pruebas sintéticas con SQLite/Miniflare: persistencia tras reinicio, concurrencia, revisiones, integridad y rollback ante fallo de auditoría | No equivale a recuperación de D1 productivo |
| Durable Objects / SQLite | Pruebas sintéticas de persistencia entre instancias, CAS y rechazo de entradas inválidas | Sin prueba de recuperación regional o desastre real |
| KV (`FABLE_AUTH_KV`) | Estados OAuth temporales y credenciales de actualización cifradas; pruebas de estado alterado, escritura fallida y estado ausente | Sin certificación de consistencia distribuida, propagación o indisponibilidad real |

## Correcciones y pruebas P1

- `6663b9e2cdc15843c0047ff8f80ffd8a1b88e8ed`: se refuerza el rechazo de la repetición del último recibo de Google Drive si el hash del documento ya no coincide con el hash certificado.
- `69e29536c8e964dc0aa3a294f264d421001a6759`: pruebas sintéticas de rechazo de documento modificado y repetición legítima de recibos históricos.
- `8f9beb7c5545338fd071cbbdcd1234ab58ee2546`: pruebas sintéticas de corrupción del estado cifrado KV, fallo de escritura y ausencia del estado OAuth.

## Evidencia CI

**Commit evaluado:** `8f9beb7c5545338fd071cbbdcd1234ab58ee2546`  
**Ejecución:** https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/42000538643

| Etapa | Resultado observado |
|---|---|
| `npm ci --no-audit --no-fund` | PASS |
| `npm run check` | PASS |
| `npm test` | PASS |

Los tres pasos terminaron con éxito. Al momento de documentar, el workflow global seguía `in_progress`. Los logs detallados del job no estuvieron disponibles (`BlobNotFound`), por lo que no se certifica un desglose independiente de cada test KV; sí su inclusión en la suite aprobada.

## Pendiente fuera de código

- Ensayos controlados de indisponibilidad y recuperación real de Google Drive, D1, Durable Objects y KV.
- Verificación de comportamiento de KV bajo consistencia eventual y propagación entre ubicaciones.
- Validación de respaldos, restauración, observabilidad, retención, revisión de credenciales y continuidad operacional.
- Certificación de Cloudflare Access real y controles de staging antes de considerar habilitación operativa.

## Restricciones

- Sin despliegues ni cambios de configuración de Cloudflare durante P1.
- Sin expedientes reales; pruebas con datos sintéticos.
- `VALIDATION_PENDING` y `READY_FOR_CASES=false` se mantienen sin cambios.
- Este cierre parcial no implica autorización para producción.

## E2E sintético — validación de planificación segura

**Commit de código y prueba:** `dacec5cc4e6b1ff86f28b002a13c22286cc55a7e`  
**CI:** https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/42001040809

| Comprobación | Resultado observado |
|---|---|
| `npm ci --no-audit --no-fund` | PASS |
| `npm run check` | PASS |
| `npm test` | PASS |
| Prueba de `node scripts/run-e2e-automated.js --plan` incluida en `npm test` | PASS a nivel de suite; sin desglose individual de logs |
| Workflow completo | En ejecución al momento de la consulta |

El modo `--plan` genera una descripción JSON de solo planificación (`PLAN_ONLY`) y la prueba sintética exige `network_calls=0`, `write_operations=0`, `deployments=0`, `execution_authorized=false` y `ready_for_cases=false`. No se invocó `--execute`.

**Alcance:** planificación segura y cobertura sintética por componentes (ingreso, ACL, persistencia Drive/D1/DO/KV, recibos, trazabilidad y salida). **No** existe todavía certificación de un flujo E2E integral en staging.

**Bloqueos:** el ejecutor histórico `--execute` apunta a producción y espera JSON inicial sin cifrar, incompatible con el adaptador actual de Google Docs cifrado. Debe prepararse y autorizarse separadamente un E2E integral de staging con identidades, políticas Access, D06, ACL, almacenamiento y recibos reales de prueba, exclusivamente sintéticos. Continúan pendientes las pruebas de recuperación ante fallos reales de infraestructura.

**Estado:** P1 cerrado parcialmente a nivel de código y pruebas sintéticas; `VALIDATION_PENDING`, `READY_FOR_CASES=false`. Sin despliegues ni expedientes reales.
