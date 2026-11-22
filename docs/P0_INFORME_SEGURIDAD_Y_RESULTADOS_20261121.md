# FABLE — Informe P0 de seguridad y acreditación parcial

Fecha: 21 de noviembre de 2026 (Chile). Evidencia de CI: 22 de noviembre de 2026 UTC.
PR #37: https://github.com/ALDO5412/FABLE-RAZONA/pull/37

## Dictamen
**LOCAL SYNTHETIC PASS / REMOTE & CHATGPT INTEGRATION NOT ACCREDITED.**
VALIDATION_PENDING. READY_FOR_CASES=false.

## Evidencias verificadas
- GitHub Actions run #488: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/44968242080, **success**.
- Suite Node: **61/61 PASS, 0 FAIL**.
- Trabajos: check TypeScript; D1 con persistencia local y reinicio; migración local; compilación seca de Worker; pruebas de navegador Playwright.
- Recibo HMAC sintético durable, firma comprobada, idempotencia, lectura después de reinicio, rollback de auditoría y pruebas de concurrencia.
- Código: `src/synthetic-signed-memory.ts`; suite `tests/signed-memory-d1.test.mjs`; fixture `tests/fixtures/0002_synthetic_receipts.sql` (no migración productiva).
- Identidad: `authorizePrincipal` obtiene `sub` de JWT validado; el endpoint sintético recibe el valor ya verificado y lo incorpora a la auditoría. Prueba `tests/synthetic-actor.test.mjs`: identidad vacía rechazada y `actor_sub` auditado.
- Recibo E2E de CI: `SIGNED_RECEIPT_EVIDENCE`, hash del caso sintético `deddebcb553c2e4e01d11867958b4106ce377bef0647984ade5b24415b5d94a8`.

## Matriz de las cinco exigencias
| P0 | Estado | Evidencia | Pendiente |
|---|---|---|---|
| 1. D1 remota exclusiva | NO ACREDITADA | D1 local sintética, no remota | Cuenta Cloudflare conectada; crear D1 aislada y ejecutar pruebas remotas |
| 2. Access + ACL + D06 | PARCIAL | JWT y principal propagado, denegación de casos local | Prueba HTTPS remota con Access y D06 reales; verificación ACL servidor por identidad |
| 3. ChatGPT A → ChatGPT B | NO ACREDITADA | Workerd A→B simulado por pruebas | Conector FABLE disponible en 2 chats reales, autenticados, con readback |
| 4. Recibo durable + auditoría | ACREDITADO SOLO LOCAL | 61 tests CI, HMAC, idempotencia, rollback, concurrencia | Clave gestionada remotamente, rotación, immutable audit, recuperación remota |
| 5. Revisión final seguridad | PENDIENTE | Matriz de riesgos y rechazo por defecto | Controles P0 remotos, cifrado, respaldo, retención legal y aprobación competente |

## Riesgos bloqueantes aún abiertos
1. No hay interfaz ChatGPT–FABLE que invoque el servicio automáticamente en nuevos chats. No confundir la memoria interna de ChatGPT con recuperación verificada de FABLE.
2. Falta control de mediación D06 E2E antes de las rutas experimentales; no debe darse por supuesto por validación JWT.
3. Recibos y estado residen en la misma D1 sintética; se requiere protección de administración, inmutabilidad/anclaje externo para la cadena de auditoría y control de restauración.
4. Sin verificación remota de ACL, disponibilidad, límites, aislamiento de credenciales y fallas de conectividad.
5. **Ninguna prueba realizada habilita expedientes reales ni autoriza integración a main.**

## Criterio de cierre
Para declarar TOTAL PASS deben existir cinco evidencias primarias comprobadas, con firmas/identificadores de run, entorno y hash; la ausencia de cualquiera significa NO ACREDITADA. La autorización de expedientes reales requiere decisión humana expresa y separada del verde de CI.

No se han expuesto secretos ni se ha desplegado a producción.
