# Cierre de hallazgos OCR/PDF — 2026-11-08

Estado: VALIDATION_PENDING, READY_FOR_CASES=false. Sin certificación.

## Matriz de cierre
1. Adaptador OCR: mitigación en código existente, salida derivada con NOT_VERIFIED. Prueba unitaria simulada aprobada; integración real pendiente. Estado PARCIAL.
2. Política central: no copia metadatos de firma original. Pruebas aprobadas. Estado CERRADO para el módulo, NO para el sistema.
3. src/d07-storage.ts: almacenamiento genérico sin esquema PDF. No se cambió el contrato de estados D07 por riesgo de regresión; un consumidor puede almacenar contenido arbitrario. Estado ABIERTO.
4. src/d07-drive-gateway.ts: acepta content JSON arbitrario bajo ACL, no impone clasificación PDF derivado. Estado ABIERTO.
5. src/d07-google-drive.mjs: almacena estado JSON cifrado; no se demostró persistencia de PDF derivado. Estado ABIERTO para auditoría completa.
6. src/d07-worker.ts y src/index.ts: rutas delegadas; OCR aislado en index, no hay verificador PAdES enrutado. Estado PARCIAL.
7. src/google-drive.js: OAuth/Drive; no se acreditó transformación PDF. Estado ABIERTO para inspección integral.
8. deploy/worker.js y UI: bundle generado sin evidencia de actualización ni controles de presentación de firmas. Estado ABIERTO.
9. Verificación PDF/PAdES: src/pdf-pades-verifier.js incorpora frontera fail-closed, no motor especializado. Estado ABIERTO. No confundir con atestación ECDSA desacoplada.

## Evidencia de pruebas
Ejecutado en copia local aislada: node --test tests/*.test.mjs; 8 passed, 0 failed, 0 skipped. NO es suite completa de repositorio. No se ha ejecutado npm test. Las pruebas de Stirling utilizan fetch simulado.

## Comandos Docker (NO ejecutados; falta Docker)
```sh
git switch remediation/cloudflare-and-validation
cd deploy/stirling
cp .env.example .env
# Seleccionar digest STIRLING_IMAGE aprobado y validar variables/healthcheck del release
docker compose --env-file .env -f docker-compose.yml config
docker compose --env-file .env -f docker-compose.yml up -d
docker compose --env-file .env -f docker-compose.yml ps
docker inspect --format '{{json .State.Health}}' "$(docker compose --env-file .env -f docker-compose.yml ps -q stirling-pdf)"
docker compose --env-file .env -f docker-compose.yml logs --tail=100
```

## OCR E2E pendiente
Crear PDF sintético basado en imagen sin texto seleccionable; configurar gateway HTTPS privado autenticado y variables STIRLING_PDF_URL y STIRLING_PDF_API_KEY en Worker staging autorizado. POST /api/pdf/ocr con JWT Access válido y content-type application/pdf. Verificar PDF resultante, capa OCR, hashes de origen/derivado, estado NOT_VERIFIED. Detener contenedor, verificar respuesta 503 OCR_NOT_AVAILABLE y continuidad de /healthz. Guardar logs y códigos. Ninguna de estas acciones se ha ejecutado.

## Bloqueos para certificación
Docker/Podman ausente; digest y contrato REST no fijados; OCR E2E no probado; suite completa no ejecutada; persistencia/UI sin política obligatoria de firmas; motor PAdES real no integrado; observabilidad sin métricas certificadas. Prohibido declarar READY_FOR_CASES=true.
