# Memoria y Drive — FQ-P06

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — evaluación del código actual y brechas.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Dependencia:** FQ-P05 para cierre formal.

### Requisitos de aceptación (Issue #54)
- Integrar recuperación documental privada con MEMORY_V2_PR39 y D1 exclusiva.
- Trazabilidad y aislamiento.
- Recuperación íntegra de expedientes sintéticos entre conversaciones independientes.

### Estado actual del código

**Memoria de proyecto (`src/project-memory.ts`)**
- Reglas versionadas de solo lectura.
- `caseMemory.enabled = false` (status: NOT_CONNECTED).
- Canonical store declarado: GOOGLE_DRIVE.
- Conversation history: NOT_IMPLEMENTED.

**Memoria sintética (`src/synthetic-memory.ts`)**
- Solo activa si `ENABLE_SYNTHETIC_TESTS=true`.
- Usa D1 (`FABLE_DB`) para `case_states`.
- Validación estricta de IDs sintéticos (`TEST-...`).
- Control de versión (optimistic locking) y checksum SHA-256.
- Triggers de auditoría mencionados.

**Drive**
- Rutas presentes en `src/index.ts` (`/oauth/google/`, `/api/drive`).
- Documentación en `docs/GOOGLE_DRIVE_SETUP.md`.
- No acreditada la recuperación completa de expedientes sintéticos entre sesiones independientes.

**D1**
- Diagnóstico en `src/d1-diagnostics.ts`.
- Migraciones en `migrations/`.
- Binding no confirmado en producción según documentos previos.

### Brechas para acreditar FQ-P06
1. Habilitar y probar recuperación de expediente sintético completo (estado + documentos Drive) entre conversaciones independientes.
2. Demostrar aislamiento (un case_id no contamina otro).
3. Trazabilidad de lectura/escritura con recibo verificable.
4. Confirmar que D1 es exclusiva y no hay almacenes paralelos.
5. Evidencia remota reproducible (logs, artefactos, SHA).

### Criterios de aceptación pendientes
- [ ] Prueba de recuperación íntegra entre sesiones.
- [ ] Prueba de aislamiento A/B.
- [ ] Trazabilidad documental sintética.
- [ ] Evidencia en CI o acta remota.
- [ ] Revisión humana de los flujos críticos.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Evaluación basada en código y documentos existentes. No acredita la recuperación entre conversaciones.
