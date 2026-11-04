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
