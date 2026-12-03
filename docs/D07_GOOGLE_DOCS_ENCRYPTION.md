# D07 Google Docs — cifrado aplicativo de memorias

Fecha: 2026-11-04. Rama: `remediation/cloudflare-and-validation`. Estado: **VALIDATION_PENDING — NO LISTO PARA PRODUCCIÓN**.

## Cambio

`src/d07-google-drive.mjs` utiliza ahora `sealAtRest` y `openAtRest` del módulo existente `src/at-rest.js` (AES-256-GCM, IV aleatorio de 96 bits, etiqueta de 128 bits, AAD). Se cifra **el estado JSON completo** antes de enviarlo a `documents:batchUpdate`. Al leer, se descifra el texto recuperado **antes** de validar esquema, identidad, revisiones y recibos.

El contexto autenticado AAD incluye `D07_GOOGLE_DOCS_V2:case_id:state_id:file_id:tab_id`. Los recibos HMAC y las verificaciones SHA-256 siguen proporcionando integridad del estado y la operación; no sustituyen al cifrado.

La representación persistida es un envelope JSON con campos `v`, `alg`, `iv`, `data`, cuyo contenido `data` es ciphertext Base64. El documento ya no debe contener el texto de la memoria.

## Secretos y configuración

El gateway `src/d07-drive-gateway.ts` exige claves independientes de 64 caracteres hexadecimales:
- Staging: `D07_MEMORY_ENCRYPTION_KEY`.
- Producción sintética: `D07_PROD_SYNTHETIC_ENCRYPTION_KEY`.

Las claves son **secretos del Worker**, nunca variables públicas ni valores versionados. No reutilizar `D07_RECEIPT_KEY` ni `D07_PROD_SYNTHETIC_RECEIPT_KEY`. No se han provisionado claves en Cloudflare durante esta intervención. En ausencia de clave válida, el gateway rechaza la operación sin consultar Google. No existe fallback a almacenamiento en claro.

## Compatibilidad y migración

**Cambio de formato incompatible:** los documentos anteriores con JSON en claro se rechazan al descifrar (`MEMORY_DECRYPTION_FAILED`); no existe lectura ni migración automática de plaintext. No usar el nuevo proveedor sobre un documento con datos que deban preservarse sin antes inventariar y aprobar una migración transaccional y auditable.

La representación `DOCS_SINGLE_TAB_TEXT_UTF8_V1` del recibo permanece como descriptor de la serialización del documento, pero su contenido pasa a ser un envelope cifrado. Antes de adoptar el cambio en entornos con recibos históricos, verificar la compatibilidad de hashes de snapshots, revisiones y recuperación; se recomienda un documento sintético nuevo.

La rotación de claves y la recuperación de documentos históricos requieren un procedimiento explícito de re-cifrado, inventario de versiones y custodia de claves. Perder la clave impide recuperar las memorias.

## Pruebas incorporadas

`tests/d07-google-drive.test.mjs` incluye:
- Verificación de que el documento sintético no contiene el marcador de texto en claro.
- Roundtrip escritura cifrada → lectura descifrada.
- Rechazo de clave ausente o incorrecta.
- Rechazo de envelope alterado.

`tests/fixtures/google-drive-api.mjs` simula un documento con ciphertext persistido y conserva la semántica de los casos sintéticos existentes.

### Ejecución local

```bash
npm ci
npm run check
node --test tests/d07-google-drive.test.mjs
npm test
node scripts/verify-production-contract.mjs
```

**Estado de ejecución:** no ejecutadas en esta intervención; no declarar PASS hasta contar con logs y código de salida del HEAD. Los mocks no prueban Google Docs real ni la configuración Cloudflare.

## Verificaciones externas pendientes

1. Aprovisionar secretos de cifrado aislados por entorno y comprobar permisos.
2. Probar sobre un **documento sintético nuevo** y verificar en Google Docs que el texto persistido sea un envelope AES-GCM.
3. Comprobar lectura, concurrencia, reintentos, recibos y continuidad tras reinicio.
4. Evaluar migración de documentos históricos, rotación de claves, copias de respaldo y auditoría de acceso.
5. Certificar Cloudflare Access, correspondencia de despliegue, E2E y seguridad.

**No habilitar expedientes reales.** `READY_FOR_CASES=false` permanece obligatorio.


## Revisión adicional de pruebas — 2026-11-04

Se reforzó `tests/fixtures/google-drive-api.mjs` para capturar el texto exacto `insertText.text` remitido a Google Docs (`lastBatchText`). Se añadieron seis escenarios a `tests/d07-google-drive.test.mjs`:

1. Verificar ausencia del marcador sensible en el cuerpo HTTP de `batchUpdate` y en el texto persistido; exigir envelope `v/alg/iv/data`.
2. Dos escrituras sucesivas y lectura con proveedor nuevo: hash del snapshot cifrado coincidente con recibo HMAC, dos recibos, dos escrituras.
3. Fallo de descifrado si cambia el contexto autenticado (state ID).
4. Rechazo de clave malformada antes de cualquier solicitud Google.
5. Rechazo explícito de documento legado en JSON sin cifrar.
6. Rechazo de ciphertext manipulado sin devolver contenido.

### Evidencia de ejecución

**Estado: NO EJECUTADO / NO CERTIFICADO.** El contenedor de trabajo no puede resolver `github.com` para obtener el checkout completo; la inspección y los cambios se hicieron mediante el conector GitHub. No se dispone de logs de `npm test` ni de códigos de salida; no se atribuyen pruebas PASS ni FAIL.

Reproducir en un checkout autorizado del SHA de la rama:

```bash
git rev-parse HEAD
npm ci
npm run check
node --test tests/d07-google-drive.test.mjs
node --test tests/memory-contract.test.mjs
npm test
```

Registrar resultado por prueba, versión Node/npm, SHA, código de salida y logs redactados. La prueba de recibos usa un mock y no acredita interoperabilidad con documentos o recibos existentes en Google Drive. Antes de ejecutar un E2E real deben aprobarse un documento sintético nuevo y el aprovisionamiento seguro de claves.

### Observaciones

- La fixture conserva estado JSON descifrado en memoria para permitir escenarios de mutación; por eso la inspección de `lastBatchText` y del cuerpo `batchUpdate` es el control determinante de confidencialidad en el límite del proveedor.
- `snapshot_sha256` y los recibos se calculan sobre el texto cifrado. La verificación de recibos antiguos contra documentos en claro no es compatible sin migración explícita.
- El código exige una clave por entorno y no tiene fallback a texto en claro.
- No se modificaron secretos de Cloudflare, rutas, despliegues ni `READY_FOR_CASES`.


## Revisión de compatibilidad y ejecución — 2026-11-04 (continuación)

### Resultado verificable de ejecución

El contenedor no puede resolver `github.com` (`git ls-remote` devuelve `Could not resolve host: github.com`), y no dispone de un checkout completo de la rama. Por tanto, **no se ha ejecutado `npm ci`, `npm run check`, `npm test`, las pruebas de integración ni el E2E sintético**. Totales de ejecución en esta intervención: **0 pasadas, 0 fallidas, 0 omitidas por runner; suite no ejecutada**. No interpretar ese resultado como ausencia de defectos. GitHub es accesible para inspección y cambios mediante el conector, pero no como entorno Node.js de ejecución.

### Recibos y compatibilidad

La firma HMAC del recibo sigue calculándose sobre el payload de la operación. El campo `snapshot_sha256` es el SHA-256 de los bytes UTF-8 de la representación del documento, incluido el salto de línea final. Después del cifrado, este hash se refiere al **envelope cifrado**, no al JSON descifrado. Las pruebas existentes de recuperación, CAS y recibos se mantienen; las nuevas pruebas incluyen dos escrituras, proveedor recreado y comparación de hash del recibo. **Pendiente de ejecución**. Los recibos de documentos históricos en claro no deben reinterpretarse ni reemitirse automáticamente.

### Política de documentos históricos

`snapshot()` identifica un documento anterior en claro cuando su JSON contiene estructura de estado v2 (`schema_version`, `case_id`, `state_id`, `operations`, `content`) y responde con `LEGACY_PLAINTEXT_DOC` (409), **sin exponer contenido ni permitir escritura**. El JSON inválido y los envelopes manipulados se rechazan como `MEMORY_DECRYPTION_FAILED`. Se incorporaron pruebas negativas para ambas condiciones.

**Migración no implementada por diseño:** una migración segura requiere autorización, inventario de documentos y recibos, copia de seguridad, lectura controlada de contenido legado por herramienta separada, cifrado con clave gestionada, actualización atómica con revisión nativa, validación de hashes y recibos, plan de reversión y destrucción segura de copias transitorias. No debe ejecutarse sobre expedientes reales ni hacerse un fallback en producción.

### Pendientes críticos

1. Ejecutar pruebas locales y conservar logs del SHA exacto.
2. Resolver cualquier fallo de suite, especialmente concurrencia, recibos y representaciones cifradas.
3. Verificar sintéticamente Google Docs y Cloudflare Access con claves provisionadas por entorno.
4. Diseñar, probar y aprobar una migración separada para documentos históricos.
5. Mantener `READY_FOR_CASES=false` y la PR en Draft.


## Auditoría de ejecución y decisión sobre legado — 2026-11-04

### Evidencia de pruebas

Se intentó obtener el repositorio desde el contenedor con `git ls-remote https://github.com/ALDO5412/FABLE-RAZONA.git HEAD`; el comando falló con `Could not resolve host: github.com`. No hay checkout completo disponible para ejecutar `npm ci`, `npm run check`, `npm test` ni E2E. La consulta de estados del commit `6815dd3b6e99c83123ff658c26b7ffa988d6f407` devolvió `statuses: []`; esto no demuestra que GitHub Actions no haya ejecutado workflows, solamente que ese endpoint no entregó evidencia de estados.

**Resultado reportable:** 0 pruebas aprobadas verificadas, 0 pruebas fallidas verificadas; todas las suites solicitadas sin ejecutar. No asignar una cifra ficticia de pruebas omitidas por el runner. No certificar PASS.

### Criterios de aceptación de recibos

- Una escritura cifrada debe producir un recibo firmado cuyo `snapshot_sha256` coincida con SHA-256 del texto exacto del documento recuperado, incluido el salto de línea final.
- Dos escrituras consecutivas deben mantener sus recibos anteriores y validar el recibo vigente frente al snapshot actual.
- Un reintento de `operation_id` ya confirmado debe devolver el recibo original sin una segunda mutación.
- La recuperación tras pérdida de respuesta de `batchUpdate` debe verificar la intención firmada antes de emitir recibo.
- Un cambio en el ciphertext, el contexto AAD, el recibo o el contenido preservado debe impedir certificación o lectura no autorizada.
- No se deben reemitir recibos antiguos sobre ciphertext nuevo sin un procedimiento de migración y una cadena de custodia verificables.

**Estado:** pruebas de estos escenarios disponibles en código, pero ejecución y certificación independientes pendientes.

### Decisión sobre documentos históricos

**Decisión provisional: rechazo seguro (fail closed), no migración automática.** El error `LEGACY_PLAINTEXT_DOC` impide lectura y escritura por el adaptador normal. Este rechazo es un control de confidencialidad, pero no elimina datos legados que pudieran permanecer en Google Docs.

Antes de decidir una migración, realizar un inventario autorizado de documentos **sintéticos**, identificar recibos y claves asociadas, estimar volumen y diseñar una herramienta separada con revisión nativa CAS, respaldo, registro de auditoría, cifrado, verificación criptográfica, recuperación y reversión. No utilizar expedientes reales en esta fase. La migración debe ser aprobada explícitamente; la mera presencia de un documento legado nunca debe activar descifrado, conversión ni sobreescritura.

### Procedimiento reproducible pendiente

```bash
git clone https://github.com/ALDO5412/FABLE-RAZONA.git
cd FABLE-RAZONA
git fetch origin remediation/cloudflare-and-validation
git checkout --detach 6815dd3b6e99c83123ff658c26b7ffa988d6f407
git rev-parse HEAD
node --version
npm --version
npm ci
npm run check
node --test tests/d07-google-drive.test.mjs
node --test tests/memory-contract.test.mjs
npm test
node scripts/verify-production-contract.mjs
node scripts/run-e2e-automated.js --plan
```

El modo `--plan` no equivale a E2E ejecutado. Registrar el SHA, código de salida, conteos reales y logs saneados. No ejecutar `--execute` ni usar secretos productivos o expedientes reales. Para un HEAD posterior a este documento, repetir contra el SHA exacto actualizado.

**Dictamen: VALIDATION_PENDING — NO LISTO PARA PRODUCCIÓN. READY_FOR_CASES=false.**
