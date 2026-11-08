# OCR / firmas: auditoría de rutas y ejecución pendiente (2026-11-08)

Estado obligatorio: VALIDATION_PENDING, READY_FOR_CASES=false. Solo rama remediation/cloudflare-and-validation; sin main, merge, producción ni expedientes reales.

## Rutas inspeccionadas
- src/index.ts: POST /api/pdf/ocr protegido por Access y mediación; entrega PDF derivado sin persistencia en esta ruta.
- src/stirling-pdf.js: hashes SHA-256 de original y derivado, x-fable-signature-status=NOT_VERIFIED, manejo 503 y logs JSON. Timeout de 10 s durante fetch, pero no hay prueba real ni límite de memoria streaming en respuesta; logger no es backend de métricas.
- src/pdf-signature-policy.js: derivedSignatureMetadata no copia campos originales; canClaimSignatureValid devuelve false.
- src/pdf-derived-attestation.js: verificación WebCrypto ECDSA P-256 de atestación DESACOPLADA sobre SHA-256 del PDF derivado; NO es verificación de firma embebida PDF/PAdES, NO habilita estado VALID. El llamador debe suministrar clave pública confiable.
- src/d07-worker.ts: delega a index para rutas distintas de /api/d07/memory.
- src/d07-drive-gateway.ts: operaciones GET/POST de estado JSON; acepta content arbitrario bajo esquema, no impone la política de firmas a objetos PDF derivados dentro de content. HALLAZGO: no se puede declarar cobertura integral.
- src/d07-storage.ts: almacenamiento genérico bytes_base64, sin clasificación de firmas PDF. HALLAZGO: no se puede declarar cobertura integral.
- src/google-drive.js: puente OAuth/Drive; no se ha identificado una ruta de transformación PDF en la sección examinada.
- src/d07-google-drive.mjs: estado/ledger cifrado y recibos, no es verificador de firmas PDF.
- deploy/worker.js: artefacto generado del dashboard; no se ha acreditado su sincronización con los cambios OCR ni interfaz de estado de firma. HALLAZGO: requiere revisión de compilación y UI.
- tests/browser y demás rutas: enumeradas, no examinadas exhaustivamente. Cobertura integral NO ACREDITADA.

## Pruebas realmente ejecutadas
En copia local aislada: `cd /mnt/data/fable-validation && node --test tests/*.test.mjs`: 5/5 pass, 0 fail (2026-11-08). Estas pruebas corresponden a la copia local de módulos anteriores; las dos pruebas nuevas de atestación no fueron ejecutadas en ese comando y quedan pendientes de CI/ejecución. No se ejecutó npm test completo.

## Docker y healthcheck: comandos NO ejecutados
```sh
git switch remediation/cloudflare-and-validation
cd deploy/stirling
cp .env.example .env
# Establecer STIRLING_IMAGE=imagen@sha256:<digest> validada, y revisar variables del release.
docker compose --env-file .env -f docker-compose.yml config
docker compose --env-file .env -f docker-compose.yml up -d
docker compose --env-file .env -f docker-compose.yml ps
docker inspect --format '{{json .State.Health}}' "$(docker compose --env-file .env -f docker-compose.yml ps -q stirling-pdf)"
docker compose --env-file .env -f docker-compose.yml logs --tail=100
```
El healthcheck actual usa wget dentro del contenedor; comprobar su presencia y la ruta de salud del release. El Worker remoto no puede llamar 127.0.0.1 del host Docker: configurar gateway privado HTTPS autenticado, STIRLING_PDF_URL y STIRLING_PDF_API_KEY en staging, sin exponer expedientes.

## Prueba OCR E2E pendiente
Crear PDF sintético escaneado (sin capa de texto), enviar POST application/pdf a /api/pdf/ocr del Worker de staging con JWT Access válido; verificar 200, %PDF-, hashes distintos, firma NOT_VERIFIED, y texto OCR extraíble. Probar 503 al detener Stirling y que /healthz sigue respondiendo. Conservar logs sanitizados, digest de imagen y resultados. No se proporcionan credenciales ni se simula esta ejecución.

## Bloqueos
Docker/Podman ausentes en el entorno actual; imagen Stirling y contrato REST no validados; no OCR E2E; no suite completa; no exportador de métricas; no auditoría de UI ni persistencia completa; falta verificador embebido PDF/PAdES con ByteRange, CMS, confianza, revocación y timestamp. La atestación desacoplada NO sustituye dicho verificador.
