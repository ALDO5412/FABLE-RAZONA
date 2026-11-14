# OpenCode — montaje controlado de agente de programación

Estado: **PREPARADO / NO EJECUTADO**. VALIDATION_PENDING; READY_FOR_CASES=false.

## Alcance
Esta carpeta incorpora un perfil de trabajo, una política de rutas y un verificador local de disponibilidad de OpenCode. **No instala ni ejecuta OpenCode automáticamente.** No hay conexión con OpenJarvis ni permisos sobre expedientes.

## Activación local manual
1. Revisar y aprobar la política de seguridad.
2. Instalar OpenCode por el canal oficial elegido y verificar su versión/procedencia; no ejecutar scripts de instalación sin revisión.
3. Desde un checkout aislado de la rama `audit/openjarvis-isolation-20261114`, ejecutar `python experiments/opencode_agent/check_mount.py`.
4. Solo tras autorización adicional, iniciar OpenCode manualmente dentro de un contenedor efímero sin secretos ni acceso a otros repositorios, con la configuración de permisos revisada para la versión instalada.

## Restricciones
- No modificar `main`, PR #34 ni otros proyectos FABLE.
- No leer expedientes, bases reales, credenciales ni archivos de usuario.
- No desplegar, hacer merge, publicar ni acceder a servicios externos.
- Cualquier cambio propuesto requiere revisión humana y pruebas reproducibles.
- No se afirma aislamiento efectivo hasta demostrarlo mediante pruebas de runtime.

## Pendientes
Instalación verificable del binario; política nativa de permisos compatible con la versión elegida; sandbox de filesystem/red; revisión de permisos de GitHub; pruebas adversariales; trazabilidad de prompts/salidas; Human Gate.
