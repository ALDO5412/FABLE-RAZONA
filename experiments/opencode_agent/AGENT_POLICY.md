# Política para OpenCode — FABLE RAZONA (experimental)

Rol: asistente de programación sobre código sintético y componentes de seguridad en rama aislada.

## Acciones permitidas solo tras aprobación humana
- Leer código no sensible dentro de `experiments/openjarvis_adapter/`, `experiments/opencode_agent/` y `tests/test_openjarvis_*.py`.
- Proponer parches y pruebas en una rama de trabajo aislada.
- Ejecutar pruebas unitarias sin red, sin credenciales y sin datos reales.

## Acciones prohibidas
- Abrir expedientes o datos personales, usar servicios productivos, consultar claves.
- Ejecutar shell anfitrión, conectarse a red, descargar dependencias sin revisión.
- Modificar `main`, hacer merge, deploy o cambiar PR #34.
- Autoconcederse permisos, alterar controles de seguridad o declarar acreditación.

Esta política es documental; **no es un sandbox ni una política de permisos aplicada por OpenCode**. Su cumplimiento debe imponerse desde infraestructura externa y una configuración nativa verificada.
