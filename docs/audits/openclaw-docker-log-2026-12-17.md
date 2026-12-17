# OpenClaw–Llama: descriptor de registro y continuidad de imagen Docker

[Registro 50138235045](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50138235045/job/154603470079), base `8b0f908`. [Corrección `e98207b`](https://github.com/ALDO5412/FABLE-RAZONA/commit/e98207b7077b97bbb2b38fb2df3448470a9a6321).

## Causas acreditadas

1. Bash reporta `_: line 17: 3: Bad file descriptor` en la redirección del proceso que debía iniciar Llama. Para entonces FD 3 ya no estaba abierto. No se puede atribuir a uno de los intermediarios con ese registro. La línea del supervisor corría en segundo plano y el fallo podía quedar oculto mientras OpenClaw seguía iniciándose. El pico de 112.287.744 bytes de esa corrida no corresponde a carga concurrente de Llama.
2. `docker image inspect` devolvió `No such image` para el SHA fijado. En esa ejecución `CUSTODY_ONLY=false`; el paso terminaba con éxito tras verificar el perfil del socket, **antes de descargar la imagen**. Una prueba de custodia en otro job no deja su imagen en una nueva VM de [GitHub-hosted runners](https://docs.github.com/en/actions/how-tos/manage-runners/github-hosted-runners/use-github-hosted-runners). El registro no demuestra un cambio de daemon. No se cambia el digest.

## Corrección y prueba conjunta

- El runner precrea el log privado; grupo dedicado al usuario del modelo, modo 0620. El proceso abre el log por ruta tras bajar a su UID/GID y limpiar sus grupos y entorno. No hereda FD 3 y no puede reemplazar el archivo (el directorio padre no es escribible por el grupo). El mismo lanzador se ejerce en la prueba conjunta con el FD explícitamente cerrado. Se preserva stdout/stderr y el supervisor comprueba si el modelo se detiene antes de estar listo.
- Cada job prepara su propia imagen `linux/amd64` con repositorio y SHA exactos antes de considerar Drive. Se coteja `RepoDigests`, plataforma, ID de imagen y daemon por el mismo socket Unix desde el runner y el espacio aislado. La prueba conjunta vuelve a comparar los ID en el ámbito systemd y exige un contenedor real sin volver a descargar la imagen (`--pull never`). El turno verifica nuevamente el daemon, el ID y la imagen exacta del contenedor creado por OpenClaw.
- `custody_only=false`, `bootstrap_only=true` ejecuta solo la prueba conjunta, con el binario fijado sin pesos, sin Drive ni sesión de inferencia. El flujo integrado exige el ID de una prueba conjunta exitosa **del mismo commit**, con acceso autenticado de solo lectura a GitHub Actions. Debe acreditar el paso conjunto y la limpieza, y mostrar Drive e inferencia omitidos. Un ID inválido, de otra revisión o de una prueba incompleta no permite el turno.
- Se conserva el contador nativo de tokens generado por el único turno, controles reales del contenedor, `memory.peak` del ámbito OpenClaw/Llama (no de toda la VM) y limpieza de contenedores, cuenta y archivos temporales. El turno del modelo sigue siendo requisito separado. Costo incremental autorizado USD 0; producción y MEMORY_V2_PR39 intactos; `READY_FOR_CASES=false`.

## Evidencia reproducible y pendiente

Actionlint y sintaxis Bash, Python, JavaScript y JSON aprobados. Once pruebas de la puerta de aceptación con respuestas sintéticas de la API: una aceptación y diez rechazos. El binario real escribió `--help` en el log con FD 3 cerrado; el patrón anterior reprodujo exactamente `Bad file descriptor`. El SHA local del manifiesto de plataforma coincide con el digest fijado. La prueba conjunta todavía debe ejecutarse en GitHub para acreditar el cambio de identidad, acceso por ruta y daemon real en el mismo job. No se reejecutó el turno integrado ni se presentan las pruebas locales como certificación.
