# Estado global — FABLE RAZONA

**Fecha:** 5 de noviembre de 2026  
**Repositorio:** `ALDO5412/FABLE-RAZONA`  
**Rama de trabajo:** `remediation/cloudflare-and-validation`  
**Estado global:** `VALIDATION_PENDING`  
**READY_FOR_CASES:** `false`  
**Dictamen:** NO LISTO PARA PRODUCCIÓN; sin autorización de expedientes reales.

## P0 — Cerrado a nivel de código

Los tres bloques P0 están cerrados documentalmente a nivel de código, no a nivel de certificación operativa:

| Bloque | Alcance | Referencia |
|---|---|---|
| P0-1 | Política de cifrado `at_rest` e instrumentación de gateway | `7b6f218a` |
| P0-2 | AAD, descifrado y control de concurrencia CAS | `13ffb57f` |
| P0-3 | ACL y controles de Cloudflare Access en código | `5254756a` |

Documento fuente: [P0-STATUS.md](./P0-STATUS.md). Commit documental: `e5ecf26ac4274aeaa27636c8508d9ad70e1da0b5`.

## P1 — Cierre parcial de código y pruebas sintéticas

- Persistencia y recuperación: revisión de Google Drive, D1 y Durable Objects/SQLite; refuerzo de integridad de recibos de Drive y pruebas de revisiones y lectura posterior.
- KV (`FABLE_AUTH_KV`): revisión del almacenamiento cifrado de estados OAuth y credenciales; pruebas sintéticas de corrupción, ausencia de estado y fallo de escritura.
- E2E sintético: modo `node scripts/run-e2e-automated.js --plan` con salida `PLAN_ONLY`, sin escrituras ni autorización de ejecución. Prueba automatizada integrada en `npm test`.
- CI para `dacec5cc4e6b1ff86f28b002a13c22286cc55a7e`: `npm ci --no-audit --no-fund`, `npm run check` y `npm test` reportados PASS en https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/42001040809. La aprobación de estos pasos no certifica un E2E integral.

Referencias P1:
- `6663b9e2cdc15843c0047ff8f80ffd8a1b88e8ed` — integridad de recibos Drive.
- `69e29536c8e964dc0aa3a294f264d421001a6759` — regresiones sintéticas Drive.
- `8f9beb7c5545338fd071cbbdcd1234ab58ee2546` — regresiones KV.
- `415743037481b9ec0fb13a7a631ab0a154826b62` — plan E2E seguro.
- `dacec5cc4e6b1ff86f28b002a13c22286cc55a7e` — prueba del modo `--plan`.
- `0b74006cc83bb83b0121a46ce74ec115415381f4` — documentación P1 actualizada.

Documento fuente: [P1-STATUS.md](./P1-STATUS.md).

## Pendientes operativos obligatorios

1. **Cloudflare Access real:** verificar políticas, identidad, autorizaciones, correspondencia entre configuración y despliegue y pruebas negativas en staging.
2. **Recuperación ante fallos reales:** ensayar indisponibilidad, restauración y consistencia de Google Drive, D1, Durable Objects/SQLite y KV; validar respaldos y trazabilidad.
3. **E2E integral en staging:** ejecutar un flujo autorizado exclusivamente sintético que abarque ingreso, Access/D06, ACL, persistencia cifrada, recibos, readback y salida verificable. El ejecutor histórico `--execute` apunta a producción y no constituye una ruta aprobada para este fin.

## Restricciones vigentes

- Mantener `VALIDATION_PENDING` y `READY_FOR_CASES=false`.
- No hacer merge a `main`, no desplegar ni modificar Cloudflare sin autorización específica.
- No utilizar expedientes reales ni inferir certificaciones operativas a partir de pruebas unitarias o sintéticas.
- Este documento consolida evidencia de código y CI, no representa habilitación productiva.
