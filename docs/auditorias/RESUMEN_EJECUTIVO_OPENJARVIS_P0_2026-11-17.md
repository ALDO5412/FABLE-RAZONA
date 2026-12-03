# Resumen ejecutivo final de evidencia — OpenJarvis PR #35
**Corte:** 17-11-2026 · **Rama:** `audit/openjarvis-isolation-20261114` · **Estado:** `VALIDATION_PENDING` · **Decisión:** revisión técnica senior, NO aprobación productiva.

## Evidencia acreditada [V]
- **Run #50:** https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/44104760955 — job `p0-contract-tests` SUCCESS; comando `python -m unittest -v tests/test_openjarvis_p0_contracts.py tests/test_openjarvis_p0_crypto.py`; log `Ran 14 tests in 0.003s / OK`. Son **14/14 pruebas sintéticas de contratos**, no pruebas de servicios institucionales.
- **Run #58:** https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/44105365879 — **4/4 jobs SUCCESS**; aislamiento negativo en contenedor: escrituras a `/etc` y `/model` rechazadas (`EROFS=30`), red externa rechazada (`ENETUNREACH=101`), `unshare(CLONE_NEWNS)` rechazada (`EPERM=1`), UID no privilegiado, cero capabilities efectivas y rutas institucionales comprobadas ausentes. E2E: modelo real ejecutado, caso no sintético rechazado, ejecutor principal bloqueado. **Solo se acredita este subhito P0-4**, no el aislamiento universal.
- Artefacto run #58: `openjarvis-real-model-e2e-evidence`, ID `14337019877`, digest ZIP `sha256:beb6b29053eddce585e669746972800096717f60e07a988508f691aaf9c17dc5`; retención declarada hasta 01-12-2026.

## Pendiente [ND] — todos los P0 siguen ABIERTOS
| Control | Pendiente de acreditación institucional |
|---|---|
| P0-1 | Verificador de identidad real, ACL servidor y autorización efectiva de endpoints. |
| P0-2 | KMS institucional, rotación/rewrap/revocación y pruebas de integración. |
| P0-3 | Auditoría WORM externa, consulta segregada, no modificabilidad y atomicidad/reconciliación. |
| P0-4 | Integración institucional, pruebas negativas adicionales de lectura/syscalls y evaluación independiente del sandbox. |

## Contratos que debe revisar el ingeniero senior
Documento: `docs/auditorias/CONTRATOS_INTEGRACION_OPENJARVIS_P0_2026-11-17.md`.
1. `InstitutionalTokenVerifier.verify(token) -> subject`: firma, issuer/audience, expiración, revocación y denegación por defecto.
2. `ServerAuthorization.is_synthetic_case(case_id)` y `can_read_case(subject, case_id)`: ACL servidor confiable, permisos explícitos y coherencia transaccional.
3. `KeyManagementService.encrypt_data_key/decrypt_data_key`: wrapping/unwrap con contexto autenticado, versión `key_id`, rotación y rewrap administrativo separado.
4. `AppendOnlyAuditSink.append_and_ack(event)`: trazas, recibo durable, WORM/RBAC, denegación de modificación y diseño pendiente de `PREPARED` previo a ejecución para atomicidad.

## Restricciones ratificadas
**PR #35 permanece Draft; `VALIDATION_PENDING`; `READY_FOR_CASES=false`; ejecutor principal bloqueado; sin expedientes reales, merge, despliegue ni operación autónoma.** No se conectaron servicios institucionales reales. No hubo avances a firma electrónica, notificaciones ni Human Gate. La revisión senior es documental y técnica, **sin convertir PR a Ready for review**.
