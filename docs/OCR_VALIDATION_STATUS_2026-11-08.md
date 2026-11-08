# Estado verificable OCR, firmas y ejecución (2026-11-08)

VALIDATION_PENDING; READY_FOR_CASES=false. Sin certificación, sin main/merge/deploy/expedientes reales.

## Matriz de rutas y hallazgos
| Ruta | Estado | Evidencia / limitación |
|---|---|---|
| src/stirling-pdf.js | PARCIAL | Emite hashes y NOT_VERIFIED; upstream simulado en pruebas. No timeout real probado. |
| src/pdf-signature-policy.js | CERRADO (módulo) | No hereda estado de firma. |
| src/pdf-derived-record-policy.js | CERRADO (módulo) | Normaliza DERIVED_PDF y descarta claims heredados; no conectado aún a almacenamiento/API/UI. |
| src/pdf-derived-attestation.js | CERRADO (módulo) | ECDSA de atestación desacoplada; NO PDF/PAdES. |
| src/pdf-pades-verifier.js | ABIERTO | Fail-closed, no proveedor criptográfico PDF/CMS configurado. |
| src/index.ts, src/d07-worker.ts | PARCIAL | OCR protegido por Access; rutas D07 delegadas; sin verificador PDF integrado. |
| src/d07-storage.ts | ABIERTO | Persistencia genérica sin invocar normalización de PDF derivado. |
| src/d07-drive-gateway.ts | ABIERTO | JSON content arbitrario; no invoca normalización. |
| src/d07-google-drive.mjs, src/google-drive.js | ABIERTO | No se ha probado cobertura transversal de metadatos PDF. |
| deploy/worker.js, tests/browser | ABIERTO | Bundle/UI sin auditoría completa ni pruebas de visualización de firmas. |

No se puede afirmar cobertura integral ni cierre global de hallazgos. No cambiar contratos D07 sin ejecutar regresión completa.

## Pruebas
Comando EJECUTADO en copia local aislada: `cd /mnt/data/fable-validation && node --test tests/*.test.mjs`. Resultado: 10 pass, 0 fail, 0 skip. NO es npm test de todo el repositorio. Las pruebas de OCR utilizan upstream simulado.

## Docker: comandos preparados, NO ejecutados
```sh
git switch remediation/cloudflare-and-validation
cd deploy/stirling
cp .env.example .env
# Completar STIRLING_IMAGE con imagen inmutable verificada y aprobada.
docker compose --env-file .env -f docker-compose.yml config
docker compose --env-file .env -f docker-compose.yml up -d
docker compose --env-file .env -f docker-compose.yml ps
docker inspect --format '{{json .State.Health}}' "$(docker compose --env-file .env -f docker-compose.yml ps -q stirling-pdf)"
docker compose --env-file .env -f docker-compose.yml logs --tail=100
```
La versión exacta/digest de Stirling-PDF sigue SIN VERIFICAR. Contrato REST supuesto por el adaptador: POST /api/v1/misc/ocr-pdf, multipart fileInput + languages=spa + ocrType=skip-text + ocrRenderType=hocr, cabecera X-API-KEY, respuesta application/pdf. Este contrato debe cotejarse contra la versión fijada. El healthcheck usa wget dentro de la imagen, cuya disponibilidad tampoco se ha comprobado.

## OCR E2E: NO ejecutado
Preparar PDF sintético escaneado sin texto; disponer de gateway privado HTTPS desde Worker staging hasta Stirling, JWT Cloudflare Access y credenciales de pruebas. POST application/pdf a /api/pdf/ocr; comprobar 200, PDF con texto extraíble, hashes de original/derivado y NOT_VERIFIED. Detener upstream, verificar 503 OCR_NOT_AVAILABLE y que /healthz permanece operativo. Capturar logs y métricas externas reales. La URL localhost de Docker NO es accesible desde Worker remoto.

## Aislamiento y observabilidad
Prueba unitaria de excepción upstream aprobada: devuelve 503 y log JSON con metric=fable_ocr_failures_total. No existe evidencia de contador exportado, timeout real o continuidad en falla de contenedor. Estos requisitos siguen ABIERTOS.

## Certificación
Bloqueada por Docker/OCR real, suite completa, rutas D07 y UI, motor PDF/PAdES especializado, contrato REST versionado y observabilidad/aislamiento E2E.


## Actualización de integración (2026-11-08, revisión posterior)
- src/stirling-pdf.js ahora invoca normalizeDerivedPdfRecord para generar la política de firma de la respuesta OCR. Cierre LOCAL de esta ruta, no cierre transversal.
- src/d07-storage.ts, src/d07-drive-gateway.ts, src/d07-google-drive.mjs y UI permanecen ABIERTOS: no se ha conectado normalización ni ejecutado regresión completa. No declarar cobertura integral.
- src/pdf-pades-verifier.js continúa como frontera fail-closed; no valida CMS/ByteRange/PAdES y no debe denominarse verificador especializado operativo.
- Pruebas locales ejecutadas: 11 pass, 0 fail, 0 skip con node --test tests/*.test.mjs. Incluyen fallo upstream y solicitud posterior exitosa; NO prueban timeout real ni métricas exportadas. No se ejecutó npm test del repositorio.
- Imagen Stirling-PDF: versión exacta y digest NO DETERMINADOS; no se inventa referencia. STIRLING_IMAGE debe fijarse a un digest de una versión validada.
- Contrato REST ESPERADO NO VERIFICADO: POST /api/v1/misc/ocr-pdf; multipart fileInput, languages=spa, ocrType=skip-text, ocrRenderType=hocr; cabecera X-API-KEY; salida application/pdf. Confirmar parámetros, autenticación y healthcheck frente a la imagen elegida.
- Docker y Podman no disponibles en este entorno. Arranque/healthcheck y OCR E2E reales NO ejecutados. Comandos y secuencia documentados arriba. No hay certificación.


## Verificación actual 2026-11-08
Comando ejecutado en el entorno local: `cd /mnt/data/fable-validation && node --test tests/*.test.mjs`.
Resultado observado: 11 aprobadas, 0 fallidas, 0 omitidas, duración 154.887667 ms.
La copia local no es el checkout íntegro del repositorio; no atribuir este resultado a npm test.

### Hallazgos de seguridad que NO deben darse por cerrados
- La normalización de DERIVED_PDF existe, pero solo se invoca desde src/stirling-pdf.js; no se invoca en los contratos genéricos de almacenamiento, gateway D07 ni interfaz.
- La función normalizeDerivedPdfRecord conserva campos no reconocidos del objeto mediante rest spread; si contienen afirmaciones de firma en subobjetos o nombres alternativos, no garantiza eliminación recursiva. Requiere esquema de lista permitida, clasificación obligatoria del artefacto y pruebas adversariales antes de conectar a persistencia.
- El endpoint OCR verifica el prefijo %PDF-, no valida estructura PDF completa; no se ha probado límite de memoria de respuesta por streaming.
- El verificador PDF/PAdES actual es un stub de rechazo seguro. Integrar biblioteca especializada con verificación de ByteRange, CMS, política de confianza, revocación y sellos de tiempo; nunca aceptar éxito basado solo en atestación desacoplada.
- El log `metric:fable_ocr_failures_total` es un campo JSON, NO evidencia de exportación de contador.

### Secuencia exacta preparada (sin ejecución)
```sh
git switch remediation/cloudflare-and-validation
cd deploy/stirling
cp .env.example .env
# Editar .env: STIRLING_IMAGE=<imagen aprobada>@sha256:<digest verificado>
docker compose --env-file .env -f docker-compose.yml config
docker compose --env-file .env -f docker-compose.yml up -d
docker compose --env-file .env -f docker-compose.yml ps
docker inspect --format '{{json .State.Health}}' "$(docker compose --env-file .env -f docker-compose.yml ps -q stirling-pdf)"
docker compose --env-file .env -f docker-compose.yml logs --tail=100
```
No se dispone de versión/digest aprobado. La ruta REST del adaptador `POST /api/v1/misc/ocr-pdf`, con `X-API-KEY` y multipart `fileInput`, `languages=spa`, `ocrType=skip-text`, `ocrRenderType=hocr`, es expectativa de código, NO contrato verificado. Cotejar OpenAPI del release aprobado. El healthcheck usa wget dentro del contenedor; verificar disponibilidad y ruta.

Para OCR E2E: producir PDF sintético escaneado, habilitar conexión HTTPS privada autenticada del Worker de staging, POST /api/pdf/ocr con JWT Access de prueba y application/pdf; comprobar PDF válido, texto reconocido, SHA-256 y NOT_VERIFIED. Para aislamiento: detener upstream, verificar 503 OCR_NOT_AVAILABLE y respuesta independiente de /healthz, con logs sanitizados y contador exportado. No ejecutar sin Docker y autorización del staging.


## Revisión de seguridad y regresión adicional (2026-11-08)
Cambios en rama remediation/cloudflare-and-validation:
- src/pdf-derived-record-policy.js: lista permitida de campos para PDF derivado; rechazo de afirmaciones de firma heredada; validador recursivo de JSON de estado; validación de registro canónico (incluye metadatos de firma regenerados).
- src/d07-drive-gateway.ts: aplica assertSafeDerivedPdfState al contenido de POST antes de escribir y a GET antes de responder; en caso de incumplimiento devuelve PDF_METADATA_UNSAFE, sin exponer estado inseguro.
- tests/pdf-derived-record-policy.test.mjs: pruebas de registro canónico, hash inválido y firma heredada anidada.
- tests/pdf-pades-verifier.test.mjs: confirma que un proveedor inyectado no puede forzar estado VALID en el stub.

Evidencia ejecutada localmente: `cd /mnt/data/fable-validation && node --test tests/*.test.mjs`: 13 pruebas, 13 aprobadas, 0 fallidas, duración 153.110958 ms. Es una COPIA LOCAL, no la suite completa GitHub. No hay evidencia de compilación TypeScript de src/d07-drive-gateway.ts ni de tests D07 de regresión.

Estado de cierre:
- OCR + política de metadatos: mitigación local implementada.
- D07 Drive gateway GET/POST: guardia de rechazo implementada, pendiente regresión integral.
- D07 almacenamiento genérico, rutas alternativas, UI y bundle: ABIERTOS; no hay prueba de que todas las rutas usen la guardia.
- Verificador PAdES: sigue NO IMPLEMENTADO. src/pdf-pades-verifier.js solo calcula hash y devuelve NOT_VERIFIED; no analiza ByteRange ni CMS. Se requiere comprobar estructura PDF y revisiones incrementales, cobertura exacta de ByteRange, contenido firmado CMS, certificados y cadena de confianza, estado de revocación (OCSP/CRL), sellos de tiempo y política de validación; vincular éxito al SHA-256 exacto del documento DERIVADO. No afirmar VALID hasta superar estas etapas.
- Aislamiento: excepción/timeout simulado en pruebas unitarias y solicitud posterior exitosa. No timeout de 10 segundos real ni caída de contenedor. El campo de log `metric` no constituye un contador exportado.

Ejecución real sigue NO REALIZADA: Docker/Podman no disponible. Imagen Stirling-PDF, versión y digest inmutable sin seleccionar/verificar. Contrato REST del adaptador `POST /api/v1/misc/ocr-pdf`, multipart `fileInput`, `languages=spa`, `ocrType=skip-text`, `ocrRenderType=hocr`, `X-API-KEY`, respuesta PDF es EXPECTATIVA, no evidencia de compatibilidad. Arranque, healthcheck y OCR sintético E2E: usar comandos de la sección anterior en staging autorizado.

Certificación NO OTORGADA. VALIDATION_PENDING y READY_FOR_CASES=false; sin main, merge, producción ni expedientes reales.


## Revisión posterior: ruta sintética D07 (2026-11-08)
- src/d07-memory.ts ahora invoca assertSafeDerivedPdfState antes de persistir content y antes de responder GET. Los metadatos derivados no canónicos se rechazan con PDF_METADATA_UNSAFE.
- La ruta D07 Google Drive ya tenía controles GET/POST, pendientes de pruebas de regresión.
- No se ha probado ni acreditado cobertura de todas las interfaces, bundle compilado, RPC de almacenamiento, ni rutas que eviten la capa de memoria. Estado global: ABIERTO.
- Resultado ejecutado en copia local: `node --test tests/*.test.mjs`: 13 aprobadas, 0 fallidas, 0 omitidas, 160.454547 ms. Las pruebas NO cubren la modificación TypeScript de src/d07-memory.ts.
- Compilación TypeScript del repositorio: NO EJECUTADA, al no disponer en el directorio local del checkout íntegro con sus dependencias. Deben ejecutarse `npm ci`, `npm run check`, `npm test`, `npm run build:dashboard` y `npx wrangler deploy --dry-run` en un checkout aislado de esta rama. El último comando es solo validación sin despliegue.
- Verificación PDF/PAdES: módulo fail-closed, pruebas locales del rechazo aprobadas; NO hay motor especializado que verifique ByteRange, CMS, cadena de confianza, revocación y sellos de tiempo. El éxito solo podrá vincularse al hash exacto del PDF derivado después de una validación completa.
- Aislamiento: excepción upstream y recuperación posterior simuladas; log JSON de fallo probado, pero métrica exportada y caída/timeout reales sin verificar.
- Docker/Podman: ausentes; imagen Stirling-PDF y digest sin determinar, contrato REST sin contraste. Comandos y procedimiento OCR sintético E2E anteriores siguen preparados y NO ejecutados.
- Sin main, merge, deploy, expedientes reales. VALIDATION_PENDING, READY_FOR_CASES=false. Certificación NO OTORGADA.


## Auditoría de compilación y regresión (revisión 2026-11-08)
[V] Ejecutado localmente sobre copia parcial: `node --test tests/*.test.mjs`; 13/13 aprobadas, 0 fallidas, duración 154.990398 ms. No es una prueba del checkout íntegro.
[ND] Compilación `npm run check` y suite `npm test` del repositorio NO ejecutadas: la copia local contiene solamente cinco módulos de prueba, no incluye node_modules, árbol completo, package-lock ni configuraciones de subproyectos.
[V] Revisado workflow `.github/workflows/d07-synthetic-validation.yml`: está preparado para `workflow_dispatch` con `npm ci`, `npm run check`, pruebas D07 de at-rest y `npm test`, sin deploy. No se dispone de una acción habilitada para despacharlo desde esta sesión. NO declarar éxito de CI.
[V] Revisados `src/d07-storage.ts` y `src/d07-memory.ts`: el almacenamiento RPC genérico transporta bytes_base64 de envelopes, no documentos PDF como entidad tipada; `src/d07-memory.ts` valida content en GET/POST, pero el RPC directo no tiene guardia independiente. No se ha demostrado que todos los productores pasen por el gateway. Estado ABIERTO.
[ND] `deploy/worker.js` e interfaces no fueron compilados ni validados en navegador. No afirmar cierre de UI.
[ND] Verificador PDF/PAdES sigue fail-closed; no motor de ByteRange/CMS/cadena de confianza/revocación/sellos de tiempo.
[ND] Docker/Podman, imagen Stirling-PDF inmutable, compatibilidad del contrato REST y OCR E2E continúan pendientes. Mantener comandos documentados en este archivo.
Restricciones intactas: VALIDATION_PENDING, READY_FOR_CASES=false; sin cambios main, merge, despliegue ni expedientes reales. Certificación NO OTORGADA.


## Auditoría de seguimiento: compilación, RPC y PAdES
- Pruebas EJECUTADAS en copia local aislada (Node 22): `node --test tests/*.test.mjs` => 13 passed, 0 failed, 0 skipped, 148.762601 ms. TypeScript disponible globalmente 5.8.3.
- `npm run check`, `npm test`, `npm run build:dashboard` y regresión integral D07: NO EJECUTADOS sobre checkout completo. No existe en la copia local el repositorio íntegro con sus dependencias. No afirmar compilación satisfactoria ni errores de TypeScript inexistentes.
- Revisión de `src/d07-storage.ts`: RPC transporta bytes_base64 y no comprueba de forma autónoma metadatos PDF; la validación en `src/d07-memory.ts` no acredita que otros consumidores del RPC estén protegidos. Hallazgo ABIERTO.
- Interfaces y bundle: NO AUDITADOS ni reconstruidos en esta revisión. Hallazgo ABIERTO.
- Nuevo contrato de extensión especializado: `docs/PADES_VERIFICATION_EXTENSION_CONTRACT.md`. El motor actual es fail-closed y no valida firmas PDF/PAdES. Rechazo seguro probado localmente; no prueba positiva con firmas auténticas.
- Docker/Podman: no disponible; imagen, digest y contrato REST Stirling sin verificar. Comandos de arranque, healthcheck y OCR sintético continúan preparados en este documento; NO ejecutados.
- Certificación NO OTORGADA. VALIDATION_PENDING; READY_FOR_CASES=false. Sin main, merge, producción ni expedientes reales.


## Última intervención: control RPC Durable Object y procedimiento operativo
- `d07-storage-worker/src/index.ts`: guardia `assertSafeDerivedPdfState` sobre el contenido del envelope decodificado, antes de `write` y antes de responder `read`. Una carga no canónica se rechaza (400 escritura, 409 lectura). El código RPC no puede declarar una firma heredada como verificada a través de esas operaciones. Implementado, **no validado con TypeScript ni regresión del Worker**.
- `src/d07-memory.ts` y `src/d07-drive-gateway.ts`: controles previos de lectura/escritura. Las interfaces `deploy/worker.js` y navegadores no han sido auditadas ni reconstruidas; no declarar cierre global.
- `src/pdf-pades-verifier.js`: rechazo seguro vigente; `docs/PADES_VERIFICATION_EXTENSION_CONTRACT.md` especifica ByteRange, CMS, confianza, revocación, timestamp y hash de PDF derivado. Motor especializado ausente.
- Pruebas realmente ejecutadas en copia local aislada: `node --test tests/*.test.mjs` -> 13 passed, 0 failed, 0 skipped, 149.567694 ms; NO incluye la nueva ruta RPC ni la suite D07.
- TypeScript completo y `npm test` del repositorio: no ejecutados; checkout parcial sin `node_modules` ni `package-lock.json`. Docker y Podman no instalados; OCR real no ejecutado.

### Ejecución autorizada pendiente (no ejecutada)
```sh
git switch remediation/cloudflare-and-validation
npm ci --no-audit --no-fund
npm run check
npm test
npm run build:dashboard
npx wrangler deploy --dry-run
cd deploy/stirling
cp .env.example .env
# Fijar STIRLING_IMAGE a una versión aprobada @sha256:<digest verificado>.
docker compose --env-file .env -f docker-compose.yml config
docker compose --env-file .env -f docker-compose.yml up -d
docker compose --env-file .env -f docker-compose.yml ps
docker inspect --format '{{json .State.Health}}' "$(docker compose --env-file .env -f docker-compose.yml ps -q stirling-pdf)"
docker compose --env-file .env -f docker-compose.yml logs --tail=100
```
OCR real: verificar primero OpenAPI del contenedor aprobado y confirmar POST /api/v1/misc/ocr-pdf con multipart fileInput, languages=spa, ocrType=skip-text, ocrRenderType=hocr y X-API-KEY. El contrato sigue [ND] sin contraste. Usar PDF sintético escaneado y gateway HTTPS privado autorizado hacia Worker staging, JWT Access de prueba; POST application/pdf a /api/pdf/ocr, comprobar PDF con texto OCR, hashes y NOT_VERIFIED. Detener servicio y comprobar 503 OCR_NOT_AVAILABLE, continuidad de /healthz y métricas exportadas. Sin Docker/Podman y autorización de staging no ejecutar.

Certificación NO OTORGADA. VALIDATION_PENDING; READY_FOR_CASES=false. Sin cambios en main, merge, producción ni expedientes reales.


## Evidencia adicional de integración sintética RPC (2026-11-08)
- `tests/pdf-derived-record-policy.test.mjs`: se agregaron dos casos: envelope JSON codificado en base64 que conserva metadatos canónicos y rechaza una firma alterada; rechazo de firma anidada y profundidad excesiva.
- Ejecutado sobre copia local de módulos JavaScript, incluyendo los dos casos nuevos: `node --test tests/*.test.mjs` -> **15 passed, 0 failed, 0 skipped**, 131.860498 ms. No constituye ejecución del Worker Durable Object ni regresión integral.
- Intento `npm run check` en copia parcial -> `Missing script: "check"`; el package.json local no es el del repositorio. NO es un fallo del compilador del proyecto.
- Intento de `git ls-remote` desde contenedor -> DNS `github.com` no resoluble. Checkout completo no disponible; `npm ci`, TypeScript del proyecto y regresión D07 siguen NO EJECUTADOS.
- `d07-storage-worker/src/index.ts` guardia RPC implementada, no compilada ni probada con Durable Object. Interfaz navegador y bundle siguen sin cierre acreditado.
- `docs/PADES_VERIFICATION_EXTENSION_CONTRACT.md`: contrato de verificación especializado vigente; no hay motor CMS/PKI/PAdES operativo. Fail closed.
- Docker/Podman y OCR real siguen pendientes; verificar versión/digest inmutable y contrato REST en entorno autorizado. Mantener comandos de arranque y healthcheck de las secciones anteriores.
- Sin main, merge, despliegue, expedientes reales. VALIDATION_PENDING; READY_FOR_CASES=false. Certificación NO OTORGADA.
