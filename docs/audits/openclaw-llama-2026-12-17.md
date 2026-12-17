# Auditoría OpenClaw y Llama, 17 de diciembre de 2026

Rama experimental: `feature/fable-agents-pr39`. Base `bda3d8b`; [corrección del workflow](https://github.com/ALDO5412/FABLE-RAZONA/commit/3262d507e234505117ff304b32448f62dcf67d9d).
No acredita FABLE para casos reales. `READY_FOR_CASES=false`.

## Nueve ejecuciones originales

| # | Registro | Resultado acreditado |
|---|---|---|
| 1 | [50058061100](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50058061100) | Falló el mínimo de recursos del anfitrión; no llegó a OIDC. |
| 2 | [50060350516](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50060350516) | OIDC y metadatos privados del GGUF correctos. No hubo inferencia. |
| 3 | [50061986920](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50061986920) | OIDC/Drive correctos; inferencia omitida. |
| 4 | [50063390892](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50063390892) | OIDC/Drive correctos; inferencia omitida. |
| 5 | [50064966578](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50064966578) | SHA-256 del modelo y runtime correctos. Bloque CPU terminó con código 1; no se preservó salida suficiente para afirmar el comando exacto. |
| 6 | [50066245388](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50066245388) | CPU: timeout 124 tras 4m48s. RSS máximo 7.127.772 KiB. |
| 7 | [50068552701](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50068552701) | Llama aislado: código 0, contexto 512, 20,34 s, RSS máximo 7.213.092 KiB. |
| 8 | [50069761319](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50069761319) | CPU y API local de chat correctos; llama-server de 4.096 tokens. OpenClaw rechazó el destino Docker por custodia; no hubo respuesta integrada. |
| 9 | [50071140936](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50071140936) | OIDC y SHA-256 del GGUF correctos. El primer curl a la API de releases devolvió 403; Docker y OpenClaw no se ejecutaron. |

## Descarga e integridad

El 403 se produjo en la consulta REST anónima a `releases/tags/b11600` antes de descargar el archivo del runtime. Los límites de [GitHub REST](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) hacen plausible un límite por IP; el registro no contiene cuerpo, `x-ratelimit-remaining` ni `retry-after`, por lo que no distingue cuota primaria, secundaria u otra denegación. No fue un 403 de Google Drive ni Docker. El workflow usa el [artefacto fijo b11600](https://github.com/ggml-org/llama.cpp/releases/tag/b11600) y compara SHA-256 contra `a5ce0dfd864e2acad5922e0d508fe56aaa18298e79327f511efa93b16dcbfbcc`, que coincide con metadatos upstream y con el archivo de 17.733.967 bytes descargado independientemente. No hay consulta REST en ejecución ni mecanismo alterno que acepte una huella dinámica.

## Custodia y modelo

En [Docker target v2026.12.1](https://github.com/openclaw/openclaw/blob/v2026.12.1/src/agents/sandbox/docker-persistent-target.ts), la inicialización resuelve el socket Unix y obtiene el identificador efectivo con `docker info --format '{{.ID}}'`; [el validador](https://github.com/openclaw/openclaw/blob/v2026.12.1/src/agents/sandbox/persistent-exec.types.ts) exige un identificador no vacío y un formato restringido. La sucesión de llamadas y el mensaje de la ejecución 8 delimitan el punto del rechazo anterior al aprovisionamiento. No quedó registrado el ID que vio el proceso, por lo que no corresponde atribuirlo a un formato o permiso específico. Se comprueba socket, versión e ID bajo el mismo UID, grupos y espacio de red, antes de descargar el GGUF. No se modifica la biblioteca ni se inventa un ID; si no coincide el contrato, la prueba se detiene. El piloto usa imagen Node Docker fijada al manifiesto Linux amd64 cotejado y exige contenedor no privilegiado, usuario 1000:1000, red ninguna, raíz de solo lectura, sin socket montado, capacidades eliminadas, no-new-privileges, CPU, memoria/swap y PIDs limitados.

El modelo se mantiene local, con proveedor explícito, sin herramientas ni fallback externo. El API de chat funcionó con 4.096 tokens y OpenClaw advirtió que es una ventana baja; no es un criterio de capacidad de producción ni explica el rechazo de custodia. El runner reportó alrededor de 7,0 GiB disponibles y el pico aislado fue de hasta 6,88 GiB, antes de medir concurrencia con OpenClaw. No se promete margen en el runner gratuito. El flujo integrado no repite la inferencia CLI: conserva el healthcheck y el turno real de OpenClaw a través de llama-server. El menú mantiene una modalidad de inferencia independiente.

## Validaciones de la corrección

- Actionlint v1.7.12 y chequeo de sintaxis de nueve bloques Bash y bloques internos Bash/Python/JSON: aprobados.
- Configuración de OpenClaw 2026.12.1: válida, sin advertencias de esquema; `sandbox explain` devuelve el backend Docker activo para la sesión y sin elevación.
- Paquete OpenClaw oficial cotejado con npm SHA-512; parser publicado: acepta un identificador UUID local y rechaza ID vacío, ID con formato inválido y transporte no Unix.
- Validación integrada del nuevo commit: **pendiente**. No se ejecutó la corrección en Docker host real. El entorno de auditoría no tiene daemon Docker y el navegador no tenía sesión GitHub para iniciar el workflow privado. No se reejecutaron versiones antiguas. Las dependencias transitivas de npm todavía no tienen un lock verificado por el proyecto; fijar la versión principal no hace hermética la instalación.
- Una futura ejecución de aceptación debe utilizar este workflow revisado, con presupuesto ya acreditado y solo datos sintéticos. Para aprobar debe constar la custodia previa, una respuesta real de OpenClaw a través del API local, la inspección del contenedor real y la limpieza. Registrar memoria del turno completo antes de declarar capacidad estable. Sin rutas públicas, nuevos costos ni cambios de producción.
