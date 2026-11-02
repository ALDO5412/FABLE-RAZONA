# FABLE RAZONA — Gemini CLI, primera prueba controlada

Estado: PR #20 EN BORRADOR, no fusionada. El secreto `GEMINI_API_KEY` fue configurado por el titular (según declaración en el chat); su valor y funcionamiento no se han comprobado.

## Prueba configurada

El archivo histórico `.github/workflows/fable-openhands-resolver.yml` ejecutará **Gemini API smoke test** con `workflow_dispatch` y solo cuando `FABLE_GEMINI_ENABLED=true`.
- Acceso GitHub: `contents: read`.
- No hay checkout ni herramientas de archivos, terminal, escritura o GitHub otorgadas a Gemini (`tools.core=[]`).
- El prompt pide únicamente `FABLE_GEMINI_TEST_OK`, sin acceder a código ni expedientes.
- `telemetry.enabled=false` en settings de Gemini; no se configura despliegue ni se suben artefactos.
- La ejecución demuestra como máximo conectividad/autenticación y funcionamiento del proveedor. **No acredita revisión de PR, cambios de código, ni permiso para producción.**
- El uso de una clave API puede tener límites, cuotas o cobros: verificar nivel gratuito, modelo efectivo y facturación antes de activar.

## Control previo obligatorio

1. Revisar la referencia `google-github-actions/run-gemini-cli@v0.1.22` y fijar un SHA inmutable auditado; no activar con dependencia mutable no auditada.
2. Confirmar las políticas de uso y el carácter gratuito aplicable a la clave, el modelo y la cuota.
3. Validar que el job no tiene accesos adicionales por configuraciones del repositorio/organización.
4. Confirmar CI de la PR #20 y fusionarla a `integration/staging-deploy` solo después de estas revisiones.
5. Para ejecutar manualmente: habilitar `FABLE_GEMINI_ENABLED=true` en Actions variables y usar Actions > FABLE Gemini API smoke test > Run workflow. El workflow debe existir en la rama por defecto para que GitHub lo muestre de forma habitual en la interfaz.
6. La primera fase NO permite corregir código. El objetivo de automatizar mejoras mediante PR requiere otra etapa separada con rama aislada y permisos auditados.

## Prohibiciones

Sin acceso a producción, `main`, migraciones, archivos maestros, secretos, D1/KV ni expedientes reales. Mantener `PROMOTE=false` y `readyForCases=false`.
No confundir la ejecución de `typecheck` de la PR con el funcionamiento del agente.

Referencias:
- https://github.com/google-github-actions/run-gemini-cli
- https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md
