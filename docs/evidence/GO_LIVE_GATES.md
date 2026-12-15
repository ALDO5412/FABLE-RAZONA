# FABLE RAZONA — Puertas de habilitación para expedientes reales
Estado: **NO APTO — operaciones reales bloqueadas**.
Fecha de preparación: 2026-10-21. Ejecutor: ChatGPT (conector GitHub).
Rama: fix/auditoria-p0. Entorno Cloudflare de producción no modificado.

## Hechos verificados
- Worker activo antiguo: Cloudflare versión eccba36b, `/api/health` responde `readyForCases:false`, memoria `NOT_CONNECTED`.
- `/api/diagnostics/d1` en Worker activo devuelve `NOT_FOUND`.
- Vinculaciones visualmente confirmadas: `FABLE_DB` → D1 `fable-razona-db`, `FABLE_AUTH_KV` → KV de autenticación.
- Pruebas sintéticas CI del código SHA `0ec3b14d7db0d2379d5b57fa9961206f1a5fdb88`: 43/43, EXIT=0, Node v20.20.2.
- Las pruebas CI no prueban aislamiento real, resiliencia ni autenticación de una implementación Cloudflare.

## Barreras que deben cerrarse ANTES de incorporar expedientes
1. Staging verdaderamente aislado: Worker con nombre distinto, D1 y KV exclusivos, política Cloudflare Access independiente. No usar credenciales/Drive de producción en pruebas.
2. Comprobar control negativo de acceso (usuario sin autorización) y acceso positivo con JWT firmado. Sin almacenar JWT/cookies en logs.
3. Verificar migraciones y esquema, escrituras y lecturas sólo sintéticas, concurrencia/versionado, integridad SHA-256, separación por case_id/state_id, lectura cruzada denegada.
4. Demostrar respaldos/restauración y manejo de fallo D1/KV sin filtración.
5. Revisar las políticas de clasificación, tratamiento de datos sensibles, autorización institucional y retención/ubicación de datos. Actuaciones sólo tras revisión del fiscal.
6. Aprobar revisión de seguridad y firma de auditor; recién después considerar despliegue controlado con interruptor `readyForCases=false` hasta autorización independiente.

## Riesgos del código actual
- `/api/health` declara `readyForCases:false` y memoria desconectada: ninguna función real de expedientes se encuentra habilitada.
- `synthetic-memory.ts` es sólo para fixtures y debe permanecer desactivado salvo pruebas aisladas; no es una API de expedientes.
- `d1Diagnostics` sólo comprueba tablas y recuento; no acredita integridad ni autorización sobre casos.
- La identidad en tablas audit_events y los mecanismos de trazabilidad real requieren revisión; NO inferir seguridad del hecho de tener D1.

## Criterios de aceptación
Para cada puerta: archivo de evidencia con comando o operación, salida real, timestamp UTC, SHA, ejecutor, resultados positivo y negativo, y conclusión [V]/[I]/[ND].
Sin evidencia, permanece [ND]. No subir expedientes, declaraciones, credenciales ni logs crudos a GitHub.
