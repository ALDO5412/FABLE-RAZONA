# Stirling-PDF — acreditación de validación (08-11-2026)

## Estado
**NO ACREDITADO.** `VALIDATION_PENDING`; `READY_FOR_CASES=false`. Documento de evidencias negativas y controles pendientes; no es certificado de puesta en marcha.

## Alcance y restricciones
Rama temporal: `validation/stirling-pdf-acreditacion-20261108`, creada desde `remediation/cloudflare-and-validation`. No se modificó `main`, no hubo merge ni despliegue, y no se emplearon expedientes reales. Solo se consultaron configuraciones y metadatos del repositorio.

## Comprobaciones efectivamente ejecutadas
En el contenedor de ejecución disponible:
```sh
pwd
command -v docker || true
git status --short --branch
find /mnt/data /home/oai/share -maxdepth 4 -name .git -type d 2>/dev/null | head
which podman docker compose || true
```
Resultados observados: directorio de trabajo `/`; `git status` respondió `fatal: not a git repository`; no se encontró ejecutable `docker`, `podman` ni `compose`, ni copia local del repositorio.

Mediante conexión autenticada GitHub se verificó el repositorio privado `ALDO5412/FABLE-RAZONA` y la rama `remediation/cloudflare-and-validation`. Se intentó leer en esa rama:
- `docker-compose.yml`: 404 Not Found.
- `docker-compose.yaml`: 404 Not Found.
- `compose.yaml`: 404 Not Found.
- `.env.example`: disponible; contiene variables Cloudflare/D07, sin configuración Stirling-PDF.
- `README.md`: disponible; declara `VALIDATION_PENDING` y prohibición de expedientes reales.

La búsqueda de código GitHub por `stirling` no devolvió coincidencias; esto **no acredita** ausencia de configuraciones en archivos no indexados ni en servidores externos.

## Cinco evidencias requeridas

| Evidencia | Estado | Motivo |
|---|---|---|
| Digest SHA256 inmutable de imagen ejecutada | [ND] No obtenido | Sin motor Docker ni acceso verificable a imagen local/remota; no se inventa digest |
| Log de arranque y healthcheck OK | [ND] No obtenido | Servicio no arrancado |
| Timeout configurado y prueba forzada | [ND] No ejecutado | No hay endpoint operativo comprobado |
| Recuperación tras `docker kill` y nueva petición | [ND] No ejecutada | Docker no disponible; no se pudo probar restart |
| Métricas o logs scrapeables | [ND] No obtenidos | Servicio no ejecutado ni instrumentación confirmada |

## Comandos exigidos, NO ejecutados
```sh
docker compose config
docker compose up -d stirling-pdf
docker compose ps stirling-pdf
docker inspect --format '{{json .State.Health}}' <container>
docker kill <container>
```
No se reportan outputs de comandos no ejecutados. Tampoco se ejecutaron pruebas REST de OCR/conversión ni timeout.

## Configuración final aplicada
**Ninguna configuración de servicio aplicada.** No es posible fijar un digest real sin resolver y verificar una imagen específica. No se ha creado un compose ficticiamente operativo. Los requisitos pendientes de implementación son: imagen por `@sha256:<digest verificado>`, `restart: unless-stopped`, healthcheck de endpoint real, límites y timeout efectivos, pruebas REST con PDF sintético, recuperación autónoma y métricas observables.

## Dictamen
**No acreditado:** servicio activo, digest, arranque, healthcheck, timeout, recuperación, OCR/conversión REST y métricas. **Acreditado:** inspección limitada del repositorio, aislamiento en rama temporal y ausencia de operaciones sobre `main`, producción o expedientes reales. No modificar el estado de certificación hasta ejecución en host Docker autorizado.
