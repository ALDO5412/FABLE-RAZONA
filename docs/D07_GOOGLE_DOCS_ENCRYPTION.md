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
