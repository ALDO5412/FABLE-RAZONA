# FABLE RAZONA — Fase 7: autorización operativa y cierre E2E productivo

**Estado documental: PENDIENTE DE ENSAYO Y FIRMA.** Este archivo es una plantilla de acta; su incorporación a GitHub NO constituye autorización ni certificación. Fecha de preparación: 2026-11-03.

## 1. Antecedentes
- Fase 6.2: infraestructura desplegada y pantalla de Cloudflare Access constatadas por el titular; ver `docs/FASE6_2_PRODUCTION_CERTIFIED.md`.
- URL: `https://fable-razona-prod.aldofloresp.workers.dev`.
- Entornos privados D06/D07: configurados sin `workers.dev` ni preview URLs.
- Estado operativo vigente: `READY_FOR_CASES="false"`; `D07_DRIVE_POLICY="PRODUCTION_SYNTHETIC_DRIVE_V1"` (fail-closed si faltan secretos); `ENABLE_SYNTHETIC_TESTS="false"`; `PROMOTE=false`, `readyForCases=false`.
- Una pantalla de login Access **no demuestra** cifrado de datos, integridad de recibos, inexistencia de bypass ni capacidad operativa.

## 2. Hallazgo previo bloqueante (corregido en código; pendiente de provisionar secretos)
`src/d07-drive-gateway.ts` solo acepta `D07_DRIVE_POLICY="TEST_DRIVE_DOCS_V1"` **Y** `GOOGLE_OAUTH_ORIGIN="https://fable-razona-staging.aldofloresp.workers.dev"`. Se implementó una nueva política productiva compatible con su origen en el código actual; NO se debe sustituir la política TEST de staging en producción. Cambiar solamente `D07_DRIVE_POLICY` a TEST en producción NO permite el flujo. En cambio, `ENABLE_SYNTHETIC_TESTS="true"` activa el endpoint `/api/tests/synthetic-memory` que puede escribir en D1 productivo: no prueba Drive y aumenta su superficie de escritura. **No cambiar estas dos variables en producción hasta implementar y revisar una política FASE7 segregada**, con ACL de únicamente identificadores TEST y Docs exclusivos, restricciones por usuario, D06, revocación, expiración y desactivación posterior.

## 2A. Implementación de política sintética productiva (2026-11-03)

Cambios versionados:

- `src/d07-drive-gateway.ts` reconoce `PRODUCTION_SYNTHETIC_DRIVE_V1` y exige origen HTTPS exacto `https://fable-razona-prod.aldofloresp.workers.dev`. Conserva JWT Access verificado y mediación D06 v2 antes de entrar al gateway, y reutiliza la implementación existente de CAS, recibo HMAC-SHA-256 y lectura posterior.
- `wrangler.production.toml` selecciona `D07_DRIVE_POLICY="PRODUCTION_SYNTHETIC_DRIVE_V1"`, conserva `READY_FOR_CASES="false"` y `ENABLE_SYNTHETIC_TESTS="false"`. Este último mantiene deshabilitado el endpoint D1 sintético: **la política nueva solo abarca D07 Drive**.
- La entrada requiere, como secretos exclusivos del Worker frontal: `D07_PROD_SYNTHETIC_DOC_ID`, `D07_PROD_SYNTHETIC_ACCESS_SUB`, `D07_PROD_SYNTHETIC_CASE_ACL`, `D07_PROD_SYNTHETIC_RECEIPT_KEY`. Nunca utilizar IDs/credenciales de staging. `D07_GOOGLE_ACCESS_SUB` debe corresponder al principal autorizado en producción. El ACL productivo debe contener exactamente **una** fila, con un Doc previamente creado, un tab válido, el único principal permitido y par caso/estado `TEST-PROD-*`.
- Adicionalmente, el Worker exige \`D07_STAGING_DOC_ID\` y \`D07_STAGING_ACCESS_SUB\` como secretos de comparación: rechazará la activación si el Doc o principal productivo coincide con staging. No copiar otros secretos, tokens ni permisos de staging.\n- No se acepta el ID del Doc desde la solicitud; se usa el secreto del servidor y se exige concordancia con el ACL privado. El gateway da **503 DRIVE_SETUP_REQUIRED** cuando falta configuración. Un token/secret de staging no debe usarse para completar los requisitos.
- Los campos `case_id` y `state_id` deben comenzar por `TEST-PROD-`. La firma D06 se emite por el servicio autorizado para cada solicitud y no se omite.

**Pendientes reales para prueba productiva:** crear y acreditar Doc/tab exclusivos, configurar secretos sin divulgarlos, autenticar un principal Access exclusivo para esta política, conceder OAuth en producción, verificar protección Access para toda la URL, verificar hash y firma HMAC por un segundo procedimiento. Un principal distinto no se puede inventar ni deducir de un correo. Hasta contar con esos recursos, la política produce denegación; **no existe PASS E2E**.

Comandos para cargar los secretos desde una consola privada autenticada (solicitan valores sin mostrarlos):

```bash
npx wrangler secret put D07_PROD_SYNTHETIC_DOC_ID --config wrangler.production.toml --env=""
npx wrangler secret put D07_PROD_SYNTHETIC_ACCESS_SUB --config wrangler.production.toml --env=""
npx wrangler secret put D07_PROD_SYNTHETIC_CASE_ACL --config wrangler.production.toml --env=""
npx wrangler secret put D07_PROD_SYNTHETIC_RECEIPT_KEY --config wrangler.production.toml --env=""\nnpx wrangler secret put D07_STAGING_DOC_ID --config wrangler.production.toml --env=""\nnpx wrangler secret put D07_STAGING_ACCESS_SUB --config wrangler.production.toml --env=""
```

El formato ACL de producción es un **esquema**, no un dato autorizado:

```json
[{
  "case_id": "FABLE-TEST-PROD-2026",
  "state_id": "FABLE-TEST-STATE-2026",
  "storage_kind": "GOOGLE_DRIVE",
  "file_id": "<NEW_PRODUCTION_DOC_ID>",
  "tab_id": "<NEW_PRODUCTION_TAB_ID>",
  "principals": ["<ACTUAL_PRODUCTION_ACCESS_SUB>"]
}]
```

`file_id` debe ser exactamente el mismo Doc ID que `D07_PROD_SYNTHETIC_DOC_ID`; la identidad debe coincidir con el JWT Access y con el secreto `D07_GOOGLE_ACCESS_SUB`. El Doc nuevo requiere una única pestaña y estructura v2 con revisión lógica inicial cero. No copiar Docs, vaults, recibos, keys ni ACL del entorno de staging.

## 3. Gates y evidencia requerida para firma
| Gate | Resultado | Identificador de evidencia / responsable |
|---|---|---|
| GitHub CI y despliegue Fase 7 controlado | PENDIENTE | __________________ |
| Access para URL exacta; pruebas de identidad autorizada y no autorizada, sin bypass | PENDIENTE | __________________ |
| D06 v2 Python firmado, emisión separada por solicitud, anti-replay y rechazo de token inválido | PENDIENTE | __________________ |
| Policy Drive FASE7 segregada, secretos de producción exclusivos, ACL/Doc/Tab TEST | PENDIENTE | __________________ |
| POST Chat A y GET Chat B independientes, CAS y continuidad | PENDIENTE | __________________ |
| Recibo: HMAC verificado con material de confianza; SHA-256 contenido y snapshot | PENDIENTE | __________________ |
| Cifrado AES-256-GCM en reposo: inspección autorizada del material persistido, descifrado probado | PENDIENTE | __________________ |
| Recuperación/rollback y controles de denegación | PENDIENTE | __________________ |
| `PROMOTE=false` y `readyForCases=false` hasta firma y comprobación | VIGENTE POR INSTRUCCIÓN | __________________ |

**Ninguna celda PENDIENTE se considera PASS por silencio ni por el hito Fase 6.2.** Las credenciales, recibos firmados o documentos con datos personales no deben adjuntarse a este archivo.

## 4. Instrucciones para E2E sintético después de reparar y desplegar la policy
El harness `scripts/e2e-production-synthetic.js` consume dos peticiones HTTP exactas ya firmadas por un emisor D06 v2 de confianza, con sesiones Access autorizadas. El comando `--plan` **no ejecuta red**.

```bash
node scripts/e2e-production-synthetic.js --plan
```

El archivo privado `/private/fase7-requests.json` se prepara **fuera de Git**, con la forma:

```json
{
  "post": {
    "url": "https://fable-razona-prod.aldofloresp.workers.dev/api/d07/memory",
    "headers": {
      "content-type": "application/json",
      "cookie": "<COOKIE_ACCESS_AUTORIZADA>",
      "x-fable-verification": "<ATESTACION_D06_V2_EXACTA_PARA_POST>"
    },
    "body": {
      "case_id": "FABLE-TEST-PROD-2026",
      "state_id": "FABLE-TEST-STATE-2026",
      "operation_id": "TEST-PROD-FASE7-OPERATION01",
      "expected_revision": 0,
      "expected_native_revision": "<REVISION_REAL_DOC_TEST_EXISTENTE>",
      "content": {"marker": "Prueba de producción FASE 7"},
      "storage_kind": "GOOGLE_DRIVE"
    }
  },
  "get": {
    "url": "https://fable-razona-prod.aldofloresp.workers.dev/api/d07/memory?case_id=FABLE-TEST-PROD-2026&state_id=FABLE-TEST-STATE-2026",
    "headers": {
      "cookie": "<COOKIE_ACCESS_AUTORIZADA>",
      "x-fable-verification": "<ATESTACION_D06_V2_EXACTA_PARA_GET>"
    }
  }
}
```

Nota: los marcadores son intencionales, **no credenciales utilizables**. La firma D06 v2 depende de método, URL, bytes de body, `principal_sub` autorizado y headers funcionales efectivos. Usar `scripts/issue_d06.js` exclusivamente en el host emisor privado, con el `D06_SIGNING_KEY` y `envelope` aprobados; generar **dos** tokens diferentes con expiración corta y nonce único, uno para POST y otro para GET. No registrar tokens ni cookies en CI/archivos compartidos. La evidencia de Chat A y Chat B con sesiones independientes exige una segunda ejecución/cliente autenticado; el harness por sí solo **no la acredita**.

Una vez concluida la revisión de Fase 7, preparado el Doc autorizado y abiertas exclusivamente las pruebas sintéticas:

```bash
FABLE_FASE7_E2E_APPROVED=SYNTHETIC_DRIVE_TEST_ONLY \
node scripts/e2e-production-synthetic.js --execute /private/fase7-requests.json
```

El script compara `SHA-256(JSON canónico(content))` contra `receipt.payload.content_sha256` y contra la lectura GET. **No valida la firma HMAC del recibo ni el cifrado at-rest**; sus resultados requieren pruebas independientes en gates anteriores. Si la política Drive permanece deshabilitada, debe fallar cerrado y **no se debe modificarla para forzar PASS**.

## 5. Activación futura de expedientes (no autorizada en esta acta)
Tras concluir todos los gates con evidencia y **firma expresa**, elaborar un cambio separado de configuración, sujeto a revisión y despliegue controlado. Para el guard conocido, la modificación sería `READY_FOR_CASES = "true"` en `wrangler.production.toml`, seguida del workflow autorizado; **NO ejecutarlo actualmente**.

`PROMOTE` y `readyForCases` no están definidos como variables mutables en este TOML: verificar sus fuentes maestras y mecanismo de autorización antes de cambiarlas. No equivale a ejecutar `wrangler secret put` ni a cambiar un valor de dashboard. La activación real requiere comprobar gates efectivos en código/ACL/Drive, no solo marcar booleanos.

## 6. Declaración del Fiscal Instructor (SIN FIRMA)
«Declaro haber examinado los resultados individualizados de Access, D06, D07, integridad de recibos, cifrado, recuperación y controles de autorización documentados en esta acta. Reconozco que cualquier activación de expedientes reales requiere una orden expresa y comprobación técnica posterior al cambio».

- Fiscal Instructor: **Aldo Enrique Flores Puentes**
- Fecha y hora de firma: **____________________**
- Identificador del expediente/acta de autorización: **____________________**
- Evidencias adjuntas, hashes de informes saneados: **____________________**
- Firma: **____________________**
- Decisión de habilitar operación real: **NO EMITIDA / PENDIENTE**

**No se presume ni simula la firma. La Fase 7 continúa NO-GO para expedientes reales.**

## 7. Estado de ejecución

Implementación de código incorporada. La configuración de política está seleccionada pero falla cerrada sin los secretos exclusivos y el Doc nuevo, cuya existencia no consta en este proceso. Despliegue y E2E remoto **NO CERTIFICADOS**. El acta permanece SIN FIRMA.

## 8. Simplificación de alta manual (2026-11-03)

**Cuatro secretos nuevos obligatorios:** `D07_PROD_SYNTHETIC_DOC_ID`, `D07_PROD_SYNTHETIC_ACCESS_SUB`, `D07_PROD_SYNTHETIC_CASE_ACL`, `D07_PROD_SYNTHETIC_RECEIPT_KEY`. `D07_STAGING_DOC_ID` es opcional y `D07_STAGING_ACCESS_SUB` se eliminó de los requisitos de código. Permite el mismo `sub` Access si es real y verificado. Continúan los requisitos independientes ya existentes de OAuth, `D07_GOOGLE_ACCESS_SUB`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, cifrado y clave D06.

Inicialización de un **Google Doc nuevo de una sola pestaña**, como texto puro, sin tablas ni formato rico, con un JSON **en una sola línea** (no `{}`):

```json
{"schema_version":2,"case_id":"FABLE-TEST-PROD-2026","state_id":"FABLE-TEST-STATE-2026","logical_revision":0,"created_at":"2026-11-03T12:00:00.000Z","updated_at":"2026-11-03T12:00:00.000Z","content":{},"operations":[]}
```

Google Docs termina su texto con un salto de línea natural. No agregar títulos, tablas, contenido fuera del JSON ni pestañas adicionales. El `tab_id` debe extraerse del propio documento/API y no inventarse; `expected_native_revision` se obtendrá de Docs API antes del POST, no de la URL ni de este acta. La ACL debe ser una matriz de un único objeto y contener el **sub** de Access, no el correo (aunque ambos representen al mismo usuario).

Configurar con Cloudflare Dashboard → Workers & Pages → Worker frontal `fable-razona-prod` → Settings → Variables and Secrets → Add → Type `Secret`, ingresar name/value para cada uno y seleccionar Deploy. No incluir esos valores en GitHub. `D07_PROD_SYNTHETIC_RECEIPT_KEY` requiere 32 bytes de aleatoriedad criptográfica, preferentemente guardados directamente en el Dashboard.

**Requisito pendiente importante:** el método `gdOrigin` de `src/google-drive.js` debe admitir el origen productivo para que OAuth pueda funcionar. Su lista de orígenes se actualizó en la rama junto con esta corrección; verificar nuevo deploy antes de usarlo.

## 9. Automatización E2E productiva — control de cierre (2026-11-03)

Se incorporó `scripts/run-e2e-automated.js`, con procedimiento técnico en `docs/FASE7_AUTOMATED_E2E_RUNBOOK.md`. Obtiene la revisión nativa de Google Docs por OAuth, solicita atestaciones D06-2 frescas para cada método desde el emisor privado, ejecuta POST y GET y verifica SHA-256 y HMAC del recibo con la clave productiva local. No se publica una solicitud firmada ni credenciales en GitHub.

**Estado:** IMPLEMENTADO EN CÓDIGO; prueba remota NO EJECUTADA / SIN EVIDENCIA. El documento de firma permanece PENDIENTE. Un eventual `PASS_CONTENT_HASH_AND_HMAC` **no acredita cifrado de Google Docs en reposo**, porque el proveedor `src/d07-google-drive.mjs` escribe JSON de estado en texto al Doc. La fila de cifrado del gate 3 no debe pasar a verde sin evidencia e implementación separadas. No cambiar `PROMOTE=false` ni `readyForCases=false`.

## 10. CI del ejecutor automatizado — verificado 2026-11-03

PR de validación técnica [#31](https://github.com/ALDO5412/FABLE-RAZONA/pull/31), ejecución GitHub Actions [#267](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41650441863): job `typecheck` `completed/success` sobre commit `1464a9c6f728be80cef0c4401c5f2abc1742781b`. Incluye las pruebas locales sintéticas de revisión nativa Google Docs, recibo HMAC y denegación sin autorización, además de la suite existente. **No ejecuta E2E productivo real ni verifica cifrado en reposo**. Las evidencias funcionales y la firma final permanecen **PENDIENTES**.

## 11. Alineación de IDs FableGuard–D07 — 2026-11-03

Por instrucción expresa del Fiscal se selecciona **exclusivamente** el par `FABLE-TEST-PROD-2026` y `FABLE-TEST-STATE-2026`. La expresión Python `CASE_RE` permite el `case_id`. D07 Gateway, proveedor Drive y ejecutor Node se alinearon para aceptar únicamente dicho par durante la política productiva sintética; la ACL y el documento deben actualizarse. Véase `docs/FASE7_AUTOMATED_E2E_RUNBOOK.md` sección 7.

El `envelope` propuesto contiene hashes sintéticos calculados, útiles para la validación estructural de FableGuard; **no demuestra aprobación por el servicio Python remoto ni identidad de release real**. El cambio de código debe superar CI y ser desplegado en producción antes de modificar el Doc y la ACL. Se conserva el rechazo de expedientes reales. **No se emite certificación de E2E ni firma de Fase 7 por este cambio**.
