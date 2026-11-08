# Stirling-PDF — preparación y acreditación pendiente (2026-11-08)

## 1. Dictamen
**VALIDATION_PENDING — READY_FOR_CASES=false — SERVICIO NO ACREDITADO.**
Preparación de configuración en rama temporal, sin ejecución Docker, REST, despliegue ni expedientes reales. No se modificó main ni se hizo merge.

## 2. Inspección y hallazgos
Repositorio privado: `ALDO5412/FABLE-RAZONA`. Base: `remediation/cloudflare-and-validation`; rama de trabajo: `validation/stirling-pdf-acreditacion-20261108`.

- `src/index.ts` contiene import de `./stirling-pdf.js`, declara `STIRLING_PDF_URL` y `STIRLING_PDF_API_KEY`, y deriva `/api/pdf/ocr` a `runStirling` tras autorización y mediación.
- `src/stirling-pdf.ts` no existía en la rama revisada; se creó adaptador provisional fail-closed. **No efectúa OCR**.
- `wrangler.staging.toml` tiene como entrypoint `src/d07-worker.ts`, no `src/index.ts`; por ello **la ruta OCR de index.ts no queda acreditada como ruta desplegada**. No se modificó el entrypoint.
- `docker-compose.yml`, `docker-compose.yaml`, `compose.yaml` no existían en la raíz examinada.
- `.env.example` no declaraba configuración Stirling-PDF. Se preparó archivo de variables independiente.
- Búsqueda GitHub `stirling` sin resultados indexados: no es una enumeración exhaustiva de todo el árbol.
- No se pudo inspeccionar el servidor Docker ni validar las interfaces REST de una versión específica.

## 3. Archivos preparados
1. `compose.stirling.validation.yaml`: imagen `stirlingtools/stirling-pdf@sha256:${STIRLING_IMAGE_DIGEST:?…}`, `restart: unless-stopped`, healthcheck HTTP `/api/v1/info/status`, puerto limitado a loopback, límites de recursos. **El endpoint y disponibilidad de curl dentro de la imagen son hipótesis técnicas pendientes de comprobar**. El digest obligatorio no tiene valor inventado.
2. `config/stirling.validation.env.example`: `STIRLING_IMAGE_DIGEST` vacío, `STIRLING_PDF_ENABLED=false`, `STIRLING_PDF_URL=http://127.0.0.1:8080`, `STIRLING_PDF_TIMEOUT_MS=30000`. Copiar a archivo local ignorado; no versionar secretos.
3. `src/stirling-pdf.ts`: exporta `runStirling` y responde 503 si está deshabilitado; también responde 503 si se habilita sin contrato REST validado. **No es un cliente REST funcional ni un timeout operativo probado**.

No se modificó `src/index.ts`, `wrangler.staging.toml` ni configuración de producción. Los valores de entorno preparados son propuestas, no valores activos.

## 4. Checklist manual para operador con Docker y clon local
Todos los comandos siguientes son **PENDIENTES; NO EJECUTADOS**. Usar solo PDF sintético sin datos personales. Confirmar antes el manifiesto SHA256 para una versión específica y arquitectura correcta en el registro de imágenes; no usar `:latest`.

```bash
git fetch origin
git switch validation/stirling-pdf-acreditacion-20261108
git status --short
cp config/stirling.validation.env.example .env.stirling.validation
# Editar .env.stirling.validation: STIRLING_IMAGE_DIGEST=<64 hex verificados>.
# Revisar endpoint real de salud y curl disponible en la imagen antes de ejecutar.
set -a; . ./.env.stirling.validation; set +a
docker compose -f compose.stirling.validation.yaml config
docker compose -f compose.stirling.validation.yaml pull stirling-pdf
docker compose -f compose.stirling.validation.yaml up -d stirling-pdf
docker compose -f compose.stirling.validation.yaml ps
CID="$(docker compose -f compose.stirling.validation.yaml ps -q stirling-pdf)"
docker inspect "$CID" --format '{{json .State.Health}}'
docker logs --timestamps "$CID" > stirling-startup.log 2>&1
docker image inspect "$(docker inspect "$CID" --format '{{.Image}}')" --format '{{json .RepoDigests}}'
```

**Pruebas REST con archivos sintéticos**: consultar `/swagger-ui/index.html` o especificación OpenAPI de la imagen efectivamente fijada para identificar rutas y parámetros de OCR y conversión. Confirmar el contrato antes de lanzar:
```bash
# EJEMPLOS PENDIENTES DE VALIDAR CONTRA LA VERSIÓN ELEGIDA:
curl -fsS http://127.0.0.1:8080/api/v1/info/status
curl -fsS -X POST -F 'fileInput=@tests/fixtures/synthetic.pdf' -F 'languages=spa' \
  http://127.0.0.1:8080/api/v1/misc/ocr -o /tmp/stirling-ocr.pdf
curl -fsS -X POST -F 'fileInput=@tests/fixtures/synthetic.pdf' \
  http://127.0.0.1:8080/api/v1/convert/pdf/img -o /tmp/stirling-converted.bin
```
**Advertencia:** los endpoints y campos de estos ejemplos no se han verificado para un digest concreto; corregirlos según OpenAPI antes de ejecutarlos. La conversión debe comprobar formato de salida y contenido, no solo HTTP 200. El fixture `tests/fixtures/synthetic.pdf` debe existir o generarse localmente.

**Timeout**: implementar primero un cliente real con `AbortSignal.timeout` y la variable `STIRLING_PDF_TIMEOUT_MS` en un entorno autorizado; usar servidor sintético que retrase respuesta por encima del límite y capturar error, duración y logs. El adaptador actual no envía solicitudes y **no acredita timeout**.

**Recuperación**:
```bash
CID="$(docker compose -f compose.stirling.validation.yaml ps -q stirling-pdf)"
docker kill "$CID"
# Esperar reinicio automático; comprobar RestartCount, health y nueva petición sintética.
docker inspect "$CID" --format '{{.RestartCount}} {{json .State.Health}}'
docker compose -f compose.stirling.validation.yaml ps
curl -fsS http://127.0.0.1:8080/api/v1/info/status
```
**Métricas**: inspeccionar la versión fijada para determinar si expone endpoint Prometheus; si no, usar logs estructurados de peticiones, duración, errores, reinicios y estado de salud, con recolector explícito. No afirmar scrapeabilidad sin prueba.
```bash
docker stats --no-stream "$CID"
docker logs --since 10m "$CID" > stirling-observability.log 2>&1
# curl -fsS http://127.0.0.1:8080/actuator/prometheus  # SOLO si la versión lo documenta
```

## 5. Evidencias requeridas para retirar [ND]
| Control | Evidencia concreta | Estado |
|---|---|---|
| Digest | Referencia tag→manifest digest SHA256, arquitectura, `RepoDigests`, identificación de contenedor | [ND] |
| Arranque/salud | `docker compose ps`, `docker inspect .State.Health`, logs fechados, HTTP exitoso | [ND] |
| Timeout | Config de timeout aplicada, servidor que demore, respuesta de aborto y duración medidas | [ND] |
| Recuperación | `docker kill`, reinicio autónomo, health posterior y petición sintética exitosa | [ND] |
| Métricas | Endpoint scrapeado o logs verificables con datos operativos y método de recolección | [ND] |
| OCR/conversión | PDF sintético, request/response, status, formato y contenido comprobado | [ND] |

## 6. Gaps críticos
- Digest de imagen no resuelto: el Compose está preparado pero no es arrancable hasta fijarlo.
- Healthcheck y rutas REST pendientes de contrastar con imagen seleccionada.
- Falta cliente REST funcional con timeout y control de errores; adaptador temporal falla cerrado.
- El Worker de staging tiene entrypoint distinto del `src/index.ts` que referencia OCR; falta decisión de integración y pruebas de seguridad/autorización.
- Falta compilación, regresión, integración y evidencia operativa; no se ejecutaron pruebas.

## 7. Estado final
**SERVICIO NO ACREDITADO. VALIDATION_PENDING. READY_FOR_CASES=false.**
La configuración está preparada exclusivamente para revisión y validación manual futura. No habilitar expedientes reales, no desplegar, no hacer merge y no modificar main.
