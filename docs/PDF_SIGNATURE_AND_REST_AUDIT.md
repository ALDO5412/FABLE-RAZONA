# Firma PDF y contrato Stirling: estado verificable

Estado: VALIDATION_PENDING; READY_FOR_CASES=false. Rama de remediación únicamente.

## Alcance de auditoría
Se inspeccionaron src/index.ts, src/stirling-pdf.js y la configuración/documentación del servicio. La ruta de transformación identificada en el Worker es POST /api/pdf/ocr. No se ha demostrado exhaustividad de todas las rutas de conversión, UI o persistencia del repositorio; no se declara cobertura uniforme global.

## Política obligatoria
src/pdf-signature-policy.js exporta derivedSignatureMetadata(original, derivedSha256), que DESCARTA todos los campos del original y retorna NOT_VERIFIED, requiresNewVerification=true, inheritedFromOriginal=false, verificationMethod=NONE, verifiedArtifactSha256=null. La función canClaimSignatureValid devuelve false sin excepción. El adaptador OCR utiliza esta política para su respuesta. Ningún sistema consumidor debe convertir el estado a VALID. El PDF devuelto lleva x-fable-signature-status=NOT_VERIFIED, x-fable-signature-requires-verification=true y hashes de entrada/salida.

## Verificación criptográfica
NO IMPLEMENTADA. Un verificador real de PDF/PAdES debe validar ByteRange, integridad CMS/CAdES, cadena X.509, confianza, revocación, sellos de tiempo y vinculación criptográfica con el SHA-256 del PDF derivado. Se requiere motor especializado auditado, contrato de atestación, pruebas negativas y revisión de seguridad. Nunca inferir validez de la firma original.

## Contrato REST Stirling
La integración actual supone POST /api/v1/misc/ocr-pdf, multipart/form-data con fileInput (PDF), languages=spa, ocrType=skip-text, ocrRenderType=hocr; espera application/pdf. Estos nombres SON HIPÓTESIS DE INTEGRACIÓN hasta verificar el OpenAPI de una versión/digest concreto. No se seleccionó ni verificó una versión inmutable. La autenticación upstream X-API-KEY y el esquema de variables del contenedor también requieren contraste con la versión seleccionada.

## Comandos pendientes de ejecutar en Docker autorizado
```sh
git checkout remediation/cloudflare-and-validation
cd deploy/stirling
cp .env.example .env
# fijar STIRLING_IMAGE a digest inmutable aprobado
docker compose --env-file .env -f docker-compose.yml config
docker compose --env-file .env -f docker-compose.yml up -d
docker compose --env-file .env -f docker-compose.yml ps
docker compose --env-file .env -f docker-compose.yml logs --tail=100
cd ../..
npm ci
node --test tests/stirling-pdf.test.mjs tests/pdf-signature-policy.test.mjs
npm run check
npm test
```
No se ha ejecutado arranque Docker, OCR real ni suite completa. Para una prueba extremo a extremo debe existir un Worker de staging autorizado y un HTTPS privado autenticado desde Worker hasta Stirling; localhost no sirve para un Worker remoto. No habilitar ENABLE_SYNTHETIC_TESTS en producción. Usar únicamente PDF sintético y registrar hash, códigos HTTP, metadatos y fallo aislado.

## Bloqueos de certificación
- Imagen/digest y contrato OpenAPI no validados.
- Docker/healthcheck no ejecutados.
- OCR E2E no ejecutado.
- Suite completa y tests nuevos no ejecutados.
- Cobertura de UI, versiones almacenadas y rutas adicionales no auditada exhaustivamente.
- Verificador criptográfico de firmas pendiente.
- No hay backend de métricas certificado.
- No existe autorización de staging ni de producción.
