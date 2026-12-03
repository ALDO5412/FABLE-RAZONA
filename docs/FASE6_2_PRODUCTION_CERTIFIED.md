# FABLE RAZONA — Certificación acotada del hito de infraestructura de producción (Fase 6.2)

**Fecha de cierre:** 2026-11-03 (Chile)  
**Emisor de la declaración de aceptación:** Fiscal Instructor / titular del proyecto  
**Estado del hito:** **CERRADO POR ACEPTACIÓN DEL TITULAR — INFRAESTRUCTURA Y ACCESO**.  
**Estado del producto:** **VALIDATION_PENDING / NO-GO para expedientes reales**.  
**Rama de trabajo:** `feature/production-ready`.

> **Alcance probatorio:** Este certificado registra la aceptación formal del titular y contrasta las configuraciones versionadas en GitHub. No equivale a un certificado de seguridad emitido por Cloudflare, a una auditoría independiente de reglas Access ni a una certificación E2E. La ausencia de bypass en todas las rutas, la integridad HMAC, la disponibilidad continua y el cifrado de datos Drive en reposo no se han comprobado de forma independiente en este cierre.

## 1. Objeto y criterio de cierre

Se da por concluida **exclusivamente la Fase 6.2**, entendida como habilitación de la infraestructura frontal y de sus dependencias privadas, configuración básica de Cloudflare Access y aprovisionamiento declarado de cuatro secretos destinados al ensayo sintético de Drive. El sistema queda **preparado para futuras pruebas controladas**, sujeto a sus gates, pero **no autorizado para expedientes reales ni operación funcional de producción**.

## 2. Componentes y evidencias

| Criterio | Situación al cierre | Fuente o limitación |
|---|---|---|
| Worker frontal `fable-razona-prod` | **Desplegado según constatación del titular** | URL `https://fable-razona-prod.aldofloresp.workers.dev`; `workers_dev=true` en `wrangler.production.toml`. No consta sondeo independiente de disponibilidad sostenida |
| Cloudflare Access | **Pantalla de autenticación constatada por el titular** | Aplicación productiva y team domain `odd-hat-efa1.cloudflareaccess.com`. No equivale a auditoría íntegra de reglas, exclusiones ni bypass |
| Dependencia `fable-razona-d06-prod` | **Presencia/despliegue declarado** | Binding de servicio privado; `workers_dev=false`, `preview_urls=false` configurados. Sin verificación funcional D06 productiva |
| Dependencia `fable-razona-d07-prod` | **Presencia/despliegue declarado** | Binding de servicio privado; `workers_dev=false`, `preview_urls=false` configurados. Sin E2E remoto de Docs |
| D1 y KV productivos | **Configurados en el manifiesto** | `FABLE_DB` y `FABLE_AUTH_KV` vinculados en `wrangler.production.toml`; no se certifica contenido ni migraciones |
| Cuatro secretos Drive sintéticos | **Cargados, según declaración del titular** | `D07_PROD_SYNTHETIC_DOC_ID`, `D07_PROD_SYNTHETIC_ACCESS_SUB`, `D07_PROD_SYNTHETIC_CASE_ACL`, `D07_PROD_SYNTHETIC_RECEIPT_KEY`. No se lee ni exporta su valor desde Cloudflare |
| Despliegue de política sintética | **GitHub Actions verde según declaración del titular** | Commit `684ed538c6b6f793dd0d9bba3dccc16688ee1db4`; consulta de runs asociados no entregó run ID. No se inventa evidencia ni versión efectiva de Worker |
| CI contrato de IDs | **Verificado en GitHub** | Run [#277](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41663567873), `completed/success`: valida código, no sustituye despliegue ni E2E |
| Disparador `push` de despliegue | **Retirado en la rama** | `.github/workflows/provision-prod-workers-no-routes.yml` mantiene solo `workflow_dispatch`; commit `79af3a8f541d149c957a7a6649ffd8039d1dfeb4` |
| `READY_FOR_CASES` / tests D1 | **Deshabilitados en configuración** | `READY_FOR_CASES="false"`, `ENABLE_SYNTHETIC_TESTS="false"` |
| Política D07 | **Sintética acotada, no deshabilitada** | `D07_DRIVE_POLICY="PRODUCTION_SYNTHETIC_DRIVE_V1"`. Solo identifica un flujo de prueba potencial; no existe PASS E2E productivo |
| `PROMOTE` y `readyForCases` | **Sin autorización para elevar** | Condición explícita de gobierno: `PROMOTE=false`, `readyForCases=false`; la fuente externa no ha sido comprobada en este documento |

## 3. Alcance técnico y límites de certificación

**Certificado por aceptación:** se deja constancia de que el titular declaró infraestructura activa, Access configurado y cuatro secretos presentes en el Dashboard. La configuración versionada respalda la topología y los controles administrativos previstos. **No se declara acreditado mediante prueba independiente** que todas las URL estén protegidas frente a bypass ni que las operaciones de aplicación funcionen.

El texto anterior que indicaba `D07_DRIVE_POLICY="PRODUCTION_DISABLED"` queda **sustituido** por el estado actual del manifiesto: `PRODUCTION_SYNTHETIC_DRIVE_V1`, con `READY_FOR_CASES="false"` y únicamente los identificadores sintéticos fijados por código `FABLE-TEST-PROD-2026` / `FABLE-TEST-STATE-2026`.

Esta aceptación de infraestructura **no acredita** verificación D06 v2 en producción, rechazo de replay, continuidad POST/GET de Docs, readback, verificación independiente de recibos, cifrado AES-256-GCM del contenido persistido, restauración integral, ni autorización para incorporar expedientes reales.

## 4. Pendientes derivados a ingeniería posterior (Fase 7)

1. Ejecutar con autorización y credenciales privadas el E2E sintético de `scripts/run-e2e-automated.js`: revisión nativa Docs, emisión de atestaciones D06 v2, POST, GET, SHA-256 y recibo HMAC.
2. Verificar políticas Cloudflare Access, cobertura del hostname y rutas, sesiones autorizadas/no autorizadas, ausencia de bypass y privacidad efectiva de D06/D07.
3. Verificar versión del despliegue, metadatos y conclusión del workflow productivo con evidencia exportable.
4. Resolver y probar el tratamiento del contenido de Google Docs en reposo: el proveedor D07 actual escribe JSON legible y no permite afirmar cifrado AES-256-GCM del documento.
5. Completar recuperación/rollback, controles de denegación, revisión independiente y el acta de decisión operativa de Fase 7.

## 5. Decisión de cierre

**DECISIÓN:** **CERRAR FASE 6.2 SOLO COMO HITO DE INFRAESTRUCTURA, POR ACEPTACIÓN DEL TITULAR.** Se registra que la plataforma se encuentra **preparada para pruebas controladas**, no que las haya superado.

El E2E de Google Docs **se posterga expresamente** a una fase posterior de ingeniería. No se ejecuta en este cierre, no se promueve la aplicación y no se incorporan expedientes reales.

**Estado de liberación:** `VALIDATION_PENDING`; `PROMOTE=false`; `readyForCases=false`; `READY_FOR_CASES="false"`.

**Naturaleza de la certificación:** documental de hito y alcance delimitado; no auditoría independiente ni habilitación funcional.
