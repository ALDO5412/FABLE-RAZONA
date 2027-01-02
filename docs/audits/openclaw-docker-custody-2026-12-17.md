# Custodia Docker de OpenClaw: ejecución 10

**Estado:** corrección de código validada estáticamente; aceptación en anfitrión pendiente. `READY_FOR_CASES=false`.

## Evidencia y causa

La [ejecución 50133485744](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50133485744/job/154586761276) pasó el presupuesto y falló al abrir el socket Unix de Docker durante `docker version`: el kernel devolvió `connect: permission denied`. Se ejecutaba como UID/GID del runner con todos sus grupos suplementarios eliminados. No llegó a consultar el identificador del daemon, a Drive o a Llama. Esto ubica la causa en la pérdida de credenciales de acceso al socket antes de OpenClaw. El registro anterior no incluye propietario/modo/GID del socket; la prueba propuesta los obtiene y comprueba el diferencial con y sin el grupo existente para acreditar la causa, sin cambiar esos permisos.

## Cambio

[Workflow de la corrección](https://github.com/ALDO5412/FABLE-RAZONA/blob/2645335191bb82dc526eabad9db3e92bb2262aab/.github/workflows/openclaw-host-preflight.yml). El piloto admite solo el socket Unix root:docker 0660, con grupo ya asignado al runner y distinto de su GID primario. El cliente de control recibe exclusivamente ese grupo suplementario; no se amplían ACL, no se publica el socket ni se usa contenedor privilegiado. El grupo de un daemon Docker tradicional confiere autoridad equivalente a root al controlador de confianza: no constituye una API de mínimo privilegio y no se autoriza como patrón productivo. Véase [Docker, acceso posinstalación](https://docs.docker.com/engine/install/linux-postinstall/).

Llama tiene un UID de servicio distinto, sin grupos suplementarios ni variables Docker; recibe lectura del modelo y ejecución del binario, no permisos sobre el estado de OpenClaw. Ambos usan solo loopback dentro de un espacio de red aislado. El contenedor real de OpenClaw conserva usuario no root, red ninguna, raíz de solo lectura, sin socket, sin capacidades adicionales y con herramientas deshabilitadas. Separar al controlador que crea el contenedor no equivale a ejecutar el planificador o la inferencia dentro de ese contenedor.

## Prueba específica

`custody_only=true` (predeterminado): exige EACCES con el mismo UID y sin el grupo; exige acceso e identidad de custodia con solo el grupo existente; y comprueba en un contenedor desechable, de imagen fijada, la ausencia del socket, UID/GID 1000, cero capacidades efectivas, no-new-privileges y límites efectivos de CPU, memoria, swap y PIDs en cgroup v2. No hay consulta a Drive, descarga del modelo ni inferencia. No acredita el turno de OpenClaw.

Tras pasar custodia, `custody_only=false`, `openclaw_test=true` ejecuta solo el turno integrado que falta. Conserva validación de integridad y disponibilidad del servidor y exige una respuesta de OpenClaw, solicitud real al proveedor local e inspección del contenedor que creó OpenClaw. No repite la inferencia aislada ni la generación de control por curl. El presupuesto sigue siendo requisito preexistente; no se cambian servicios, planes, bases ni producción.

## Docker rootless

Es el mejor candidato para retirar la autoridad de root al controlador, si el anfitrión demuestra herramientas rootless, rangos subordinados para UID/GID, espacio de usuario y cgroups delegados. Docker documenta que sus límites de CPU, RAM y PIDs requieren cgroup v2 y systemd en modo rootless. El preflight inventaría herramientas/rangos/bus sin instalar ni cambiar políticas; su presencia no prueba delegación. No se ha comprobado esa compatibilidad en el runner. No se usa proxy general ni se modifica AppArmor o sysctls. Referencias: [requisitos](https://docs.docker.com/engine/security/rootless/), [límites rootless](https://docs.docker.com/engine/security/rootless/tips/).

## Evidencia local y pendiente

Actionlint 1.7.12; Bash exterior e interno, Python, esquema JSON de configuración y sintaxis del verificador Node: comprobados. El equipo de auditoría no dispone del daemon del runner. No se reejecutó el commit antiguo. Restan el resultado real de custodia (incluido el inventario rootless) y el turno integrado. La arquitectura MEMORY_V2_PR39 y el indicador no se modifican.
