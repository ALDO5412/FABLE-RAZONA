# FABLE RAZONA — Certificación de infraestructura de producción, Fase 6.2

**Fecha:** 2026-11-03 (Chile)  
**Estado:** **CERTIFICACIÓN DE DESPLIEGUE E INTERCEPCIÓN DE ACCESS — POR DECLARACIÓN DEL TITULAR**. No constituye certificación funcional E2E ni autorización de expedientes reales.  
**Rama:** `feature/production-ready`  
**Referencia de despliegue solicitado:** `dd339bef9fff2f26aa746741fc33f784257897b8` (commit que disparó el workflow de aprovisionamiento).  
**Referencia de limpieza:** `0932935cb44e94141be91af2c0dfcf5c63a918ed` (eliminación del disparador `push`).

## 1. Declaración y alcance de la evidencia

El Fiscal Instructor/titular declaró expresamente, el 2026-11-03, haber verificado en una ventana de incógnito:

1. Existencia y acceso a `https://fable-razona-prod.aldofloresp.workers.dev`.
2. Intercepción por Cloudflare Access, con pantalla **«Log in to FABLE RAZONA PRODUCCION»** en el Team Domain `odd-hat-efa1.cloudflareaccess.com`.
3. Despliegue de los tres Workers: `fable-razona-prod` (frontal, con URL), `fable-razona-d06-prod` y `fable-razona-d07-prod` (privados).

**Fuente de estos tres hechos:** declaración del titular en la conversación, no un acta independiente ni un volcado firmado de Cloudflare/GitHub Actions. **No se han obtenido aquí capturas, ID/conclusión del run productivo, script version ID de cada Worker ni inventario remoto de rutas.** La certificación se limita a registrar formalmente la constatación efectuada por el titular, no a sustituir auditoría técnica externa.

## 2. Matriz de certificación

| Criterio | Resultado | Fundamento / límite |
|---|---|---|
| URL frontal en `workers.dev` | **CONFIRMADO POR EL TITULAR** | Navegación privada declarada; no se ha realizado sondeo HTTP independiente en este cierre. |
| Cloudflare Access intercepta acceso anónimo | **CONFIRMADO POR EL TITULAR** | Pantalla de autenticación identificada con aplicación y Team Domain. No acredita ausencia de reglas Bypass en otras rutas ni pruebas de otras identidades. |
| Tres Workers presentes en producción | **CONFIRMADO POR EL TITULAR** | Frontal y dos servicios privados declarados presentes; sin inventario administrativo exportado. |
| Privacidad de D06 y D07 | **CONFIRMADA POR EL TITULAR / CONFIGURADA ESTÁTICAMENTE** | `workers_dev=false`, `preview_urls=false` y sin rutas en TOML; falta verificación externa de ausencia de otros disparadores. |
| `READY_FOR_CASES="false"` | **VERIFICADO EN CONFIGURACIÓN** | Es una guarda administrativa; no habilita expedientes. |
| `D07_DRIVE_POLICY="PRODUCTION_DISABLED"` | **VERIFICADO EN CONFIGURACIÓN** | Las operaciones Drive de producción deben permanecer denegadas. |
| `preview_urls=false` | **VERIFICADO EN CONFIGURACIÓN** | Frontal y privados. |
| Ruta de dominio propio | **NO ACTIVADA EN TOML** | `fable-razona.cl` se mantiene comentado; se usa `workers.dev`. |
| Disparador automático `push` | **RETIRADO Y REVISADO EN GITHUB** | Se conserva `workflow_dispatch` con autorización explícita. |
| `PROMOTE=false`, `readyForCases=false` | **POLÍTICA DE CIERRE** | No autorizados a cambiar; `READY_FOR_CASES="false"` y política Drive deshabilitada sí constan en TOML. El estado de `PROMOTE` externo requiere lectura independiente de su fuente. |
| E2E autorizado, D06 firmado, D07 escritura/lectura, recibo, AES-256-GCM | **NO PROBADO EN PRODUCCIÓN** | Los resultados TEST previos no acreditan producción. No se marca PASS funcional. |
| GitHub Actions productivo en SUCCESS | **NO CONSTA EN ESTA CERTIFICACIÓN** | El titular informa despliegue, pero no aportó run ID o conclusión firmada. |

## 3. Situación de defectos D05, D06 y D07

- **D05:** despliegue del Worker frontal y pantalla Access **validados en producción por el titular, solo en infraestructura**. Instalación/operación de runtime GPT extremo a extremo no probada.
- **D06:** Worker privado desplegado **según titular**, sin ensayo funcional de verificación firmada, JWT, anti-replay o servicio Python productivo; **no certificar funcionamiento D06**.
- **D07:** Worker privado desplegado **según titular**, sin ensayo funcional de memoria Drive, recuperación Chat A → Chat B, recibo firmado o cifrado productivo. La política `PRODUCTION_DISABLED` impide certificar escrituras Drive en este estado.

Estos registros conservan el cierre TEST previo y añaden un hito de infraestructura productiva, sin reemplazar los criterios de aceptación funcional.

## 4. Controles y prohibiciones vigentes

- `PROMOTE=false` y `readyForCases=false`: condición explícita del Fiscal para esta fase.
- `READY_FOR_CASES="false"`, `D07_DRIVE_POLICY="PRODUCTION_DISABLED"`, `ENABLE_SYNTHETIC_TESTS="false"`.
- Sin expedientes reales, importaciones, cambios de ACL productivas ni rutas personalizadas.
- Sin cambio en `main` ni en maestros o expedientes Drive.
- La firma de Fase 7 es una autorización **futura e independiente**; no se presume por este documento.

## 5. Evidencias faltantes para Fase 7

1. Identificador y conclusión del run GitHub Actions de despliegue; nombres/versions/URLs registrados en Cloudflare.
2. Export de configuración de la política Access asociada al hostname exacto y pruebas positivas/negativas de identidades y ausencia de Bypass.
3. E2E sintético D06/D07 mediante política de ensayo segregada, sin levantar la prohibición de expedientes reales.
4. Verificación de integridad de recibos, cifrado en reposo y recuperación del material sintético; auditoría de secretos productivos.
5. Firma expresa y comprobación de todos los gates de la Fase 7.

## 6. Dictamen

**Se documenta el hito de despliegue de infraestructura Fase 6.2 y la intercepción de Cloudflare Access, ambos acreditados por declaración expresa del titular.** No se certifica E2E productivo ni se autoriza el manejo de expedientes reales. El estado de liberación se mantiene **VALIDATION_PENDING**, `PROMOTE=false`, `readyForCases=false`.
