Fecha: 22-10-2026. Alcance: candidato sintético local. RELEASE_STATUS=VALIDATION_PENDING. Sin modificación de producción, maestros Drive ni plugin publicado.

# Registro único de defectos
| ID | Gravedad | Inicial | Reparación / evidencia | Final / riesgo residual |
|---|---|---|---|---|
| D01 | P1 | Sin idempotencia durable | 0005 + handler real; scripts/test-remote-d1.js: replay, operation_id y CAS | Implementado localmente / Pendiente validación remota |
| D02 | P1 | INSERT fraccional y REPLACE | Guardas SQL; scripts/test-remote-d1.js: INSERT/revisión/REPLACE y rollback | Implementado localmente / Pendiente validación remota |
| D03 | P1 | Auditoría modificable por DML | 0006 | [V] protegido por triggers; DDL privilegiado fuera de garantía |
| D04 | P1 | JWT sin exp podía ser aceptado | requiredClaims exp | [V] prueba JWT firmada local; Access remoto [ND] |
| D05 | P0 | Runtime remoto no acreditado | whoami: no autenticado | Pendiente intervención para sesión Cloudflare |
| D06 | P0 | Verificador host no exigible | diseño de mediación SECURITY_VALIDATION | Pendiente servicio ejecutable integrado al host |
| D07 | P0 | Memoria Worker/Drive incompleta | se mantiene deshabilitada | Pendiente adaptador y E2E remoto |
| D08 | P1 | Canon/release desalineados | propuesta documental | Pendiente aprobación; originales preservados |
| D09 | P1 | 119 archivos históricos | inventario actual y archivo: 115/115 | Discrepancia explicitada; no se afirma que falten cuatro |
| D10 | P1 | Actor auditado SYSTEM_TRIGGER | sub del JWT propagado al ledger y trigger; prueba firmada local | [V] cerrado local; identidad Access remota pendiente |
| D11 | P1 | Catálogos y aprobación no acreditados | sin promoción | Pendiente evidencia aprobatoria |
| D12 | P1 | Falta revisión independiente | segunda pasada local del mismo agente | Pendiente auditor distinto |
| D13 | P1 | Respaldo remoto no ensayado | scripts/backup-restore-remote.js; SQL completo en clon D1 y prefijo KV sintético; integridad/FK/readback local PASS | Implementado localmente / Pendiente validación remota |

Actualización FASE 6, 2026-10-23: los scripts remotos se implementaron y probaron localmente; no se ejecutaron contra Cloudflare. D13 restaura en recursos desechables, conserva intacto el origen y no acredita restauración integral de KV de autenticación ni del Durable Object D07. La rotación efectiva de claves sigue pendiente de carga y aplicación humana. Ver docs/FASE6_SECURITY_AND_REMOTE_TESTS.md.
