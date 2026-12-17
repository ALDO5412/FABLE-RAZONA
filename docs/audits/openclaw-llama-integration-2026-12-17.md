# OpenClaw–Llama: ejecución 12 y revisión de aceptación

Base: `61e743bd4a48d8c83acba094ddc2ae954778b5b6`. [Ejecución 50135996463](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50135996463/job/154595585303). [Corrección `835a2ed`](https://github.com/ALDO5412/FABLE-RAZONA/commit/835a2ed543fdc373eff4162b47ceeab6d61f782c).

## Lo probado y lo que no revela el registro

El runner acreditó el modo 0660 del socket, rechazo al retirar el grupo, acceso del controlador y un contenedor de prueba sin socket y con límites efectivos. GitHub confirmó el modelo privado contra su SHA-256, validó el binario fijado e instaló OpenClaw. Se registró código 1 150,49 ms después de cerrar la cabecera de integración. GitHub imprimió **el texto** del guion, no los comandos efectivamente ejecutados. No hay marca de lo que terminó ni salida de ayuda del binario. El código colapsaba a 1 en un envoltorio y ocultaba errores de la sustitución de comandos de `--help`. No se puede atribuir el fallo histórico a un comando exacto. Un `setfacl` ausente, el acceso a un ancestro del binario o un fallo previo a lanzar el servidor son hipótesis, no hechos. La reproducción local muestra que `set -e` con una sustitución que captura stderr puede terminar con 1 sin mensaje; no identifica la causa del runner ni invalida otros candidatos.

## Corrección y prueba focalizada

La inicialización comparte los mismos UID, GID, grupo efectivo vacío, entorno, binario fijado, espacio de red sin egress y contabilidad que necesita la integración. No depende de `setfacl` ni de permisos de ancestros del checkout: un directorio temporal propio tiene grupo exclusivo del usuario de servicio, no se concede escritura a ese usuario y la lectura del GGUF (solo en la integración) se otorga mediante 0640 al grupo dedicado. Se comprueba recorrido de todos los ancestros, binario y bibliotecas desde la identidad real, ejecución de `--help`, flags y disponibilidad del contador de memoria del cgroup. Los errores informan etapa y código original, con comando cuando el shell lo puede identificar; no hay xtrace ni salida de credenciales. Llama no recibe el grupo del socket. En el modo integrado el proceso empieza en el mismo ámbito contable y red cerrada.

Con `custody_only=false` y `bootstrap_only=true`, la prueba focal descarga solo el runtime b11600 de 17.733.967 bytes, no consulta Drive ni vuelve a validar el contenedor genérico Docker. Conserva el control de presupuesto. Al aprobar ese paso en el runner, el turno integrado requiere `custody_only=false`, `bootstrap_only=false`, `openclaw_test=true`. Solo ese modo carga el GGUF para OpenClaw; no repite la inferencia CLI acreditada.

## Evidencia que se exige al turno

- Proveedor explícito, escucha solo loopback, contexto de 4.096 y salida limitada a 32 tokens; se conserva el contraste de `/v1/models` con el alias. No hay fuente externa ni herramienta habilitada. La advertencia de ventana pequeña no acredita capacidad para programar.
- La [fuente b11600](https://github.com/ggml-org/llama.cpp/blob/b11600/tools/server/server-http.cpp#L179-L182) tiene desactivado el access logger: buscar la cadena de un POST era un posible falso negativo. Se exige que aumente el [contador nativo de tokens generados](https://github.com/ggml-org/llama.cpp/blob/b11600/tools/server/server-task.cpp#L1525-L1543) durante el único turno OpenClaw del espacio aislado, sin otro consumidor generativo, junto con respuesta sintética afirmativa. El contador demuestra inferencia causal de esa sesión, no un registro literal de cada ruta HTTP.
- Inspección del contenedor realmente creado por OpenClaw y verificación efectiva desde dentro, bajo usuario no root: sin socket ni capacidades, no-new-privileges, límites de CPU, memoria, swap y PIDs; inspección externa exige red deshabilitada y raíz de solo lectura.
- Pico kernel `memory.peak` del ámbito concurrente OpenClaw y Llama. El contenedor gestionado por Docker tiene su cgroup separado: no se contabiliza dentro de ese número; sus límites se verifican por separado. No presentar el pico como RAM de toda la VM.
- Código de salida del turno, terminación del modelo, y verificación de eliminación de contenedores, cuenta y directorio temporal. No confundir el checklist local con una aprobación remota.

## Regresión y dictamen

Actionlint 1.7.12; sintaxis del workflow, Bash exterior e interior y bloques incrustados de Bash, Python, JavaScript y JSON; ejecutado `llama-server --help` de la distribución fijada con entorno limpio, código 0, flags requeridos presentes. Reproducido el patrón de error silenciado, no el error exacto de GitHub. El entorno local no tiene sudo ni Docker y no puede probar UID/namespace/cgroups con las condiciones del runner. No consta ejecución remota nueva sobre esta revisión ni sesión OpenClaw–Llama aprobada.

La custodia y la inferencia aislada acreditadas sostienen la viabilidad de un piloto sintético. No habilitar OpenClaw como programador de FABLE: la sesión local de integración sigue sin acreditar, el margen de RAM es estrecho y las herramientas del piloto están deshabilitadas. El uso como agente de código necesitaría una aceptación separada de sus permisos, dependencias, operaciones y revisión humana.

```yaml
ARCHITECTURE: MEMORY_V2_PR39
ADDITIONAL_COST_AUTHORIZED: 0
SECURITY_BYPASS: PROHIBITED
PRODUCTION_DEPLOYMENT: NOT_AUTHORIZED
REAL_CASES: PROHIBITED
CERTIFICATION: NOT_GRANTED
READY_FOR_CASES: false
```
