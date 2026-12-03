# ADR-001: FABLE Memory V2 — arquitectura canónica sin implementaciones superpuestas

Fecha: 2026-11-21 (Chile). Estado: **propuesta aislada, no productiva**.

## Decisión
Un solo servicio de estado por expediente, alojado en `src/memory-v2/service.ts`, con una única ruta `/v2/memory` en `src/memory-v2/worker.ts`. Solo se admite un D1 **nuevo y exclusivo de pruebas** mediante el binding `DB`.

No se incorpora ni se modifica `src/index.ts`, `src/memory-guard.ts`, `src/synthetic-signed-memory.ts`, `src/d07-memory.ts` ni el manejador antiguo de `/api/memory`. Estos componentes son históricos o responden a otras funciones; no se mezclan con el contrato V2. La rama nueva parte de `main` y no arrastra commits del PR #37.

## Contrato mínimo
- **Identidad:** JWT de Cloudflare Access validado en el Worker; el `sub` no se acepta desde el cuerpo HTTP.
- **Mediación:** un solo control D06 fail-closed, antes de leer o escribir estado.
- **Autorización:** tabla `grants`, comprobada en servidor para cada operación.
- **Persistencia:** `heads`, con revisión optimista; `operations`, como historial inmutable; `audit`, para eventos.
- **Integridad:** el recibo HMAC liga principal, expediente, estado, operación, revisión y hash del contenido.
- **Reintentos:** `operation_id` determina idempotencia; payload distinto con mismo ID se rechaza.
- **Continuidad:** la conversación B lee directamente de D1, sin confiar en el contexto previo del modelo.
- **Aislamiento:** únicamente nombres sintéticos `TEST-*` y bandera `MEMORY_V2_TEST_ONLY=true`. La clave del fixture nunca es válida para producción.

## Redundancias eliminadas de la nueva arquitectura
| Antes (ramas experimentales) | Ahora (Memory V2) |
|---|---|
| Diversos adaptadores y fuentes de estado | Solo `service.ts` |
| D1 sintética y adaptador D07 coexistentes | Solo D1 exclusiva y un esquema V2 |
| Recibos en módulo paralelo | Recibo generado por la transacción canónica |
| Identidad booleana o actor fijo | Principal JWT verificado y ACL del servidor |
| Diversas rutas de memoria experimental | Una ruta `/v2/memory` |
| Pruebas aisladas por parche | Suite `memory-v2.test.mjs` para el contrato V2 |

## Controles excluidos deliberadamente
La presente rama **no contiene** scripts de despliegue remoto, credenciales, migración de expedientes reales ni cambios sobre la base productiva. No propone eliminar todavía el código antiguo de `main`: hacerlo antes de demostrar paridad y aprobar migración afectaría funcionalidades existentes.

## Riesgos P0 aún sin acreditación
1. Cloudflare D1 remota aislada y autenticación Access real.
2. Ejecutor remoto del verificador D06 y controles de tiempo/falla de red.
3. Dos conversaciones reales independientes de ChatGPT invocando el nuevo servicio mediante un conector autorizado.
4. Cifrado/retención/restauración, protección de claves, anclaje externo de auditoría, control de administradores.
5. Aprobación de seguridad y habilitación humana.

## Regla de promoción
Las pruebas locales verdes validan el contrato sintético, no autorizan `main`, despliegue ni expedientes. `VALIDATION_PENDING`, `READY_FOR_CASES=false`.
Una única implementación será promovida cuando existan evidencia remota, E2E ChatGPT y revisión P0; las otras rutas se retirarán en una migración posterior revisada.
