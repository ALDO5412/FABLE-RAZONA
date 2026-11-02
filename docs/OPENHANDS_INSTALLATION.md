# FABLE RAZONA — agente GitHub gratuito, preparación controlada (02-11-2026)

## Decisión

Se reemplazó el uso directo de la acción archivada de OpenHands por la acción oficial de Google:
https://github.com/google-github-actions/run-gemini-cli

Archivo de workflow: `.github/workflows/fable-openhands-resolver.yml` (nombre histórico; su contenido ahora ejecuta Gemini CLI).
PR #20 sigue como borrador, sin fusionar; NO se ha ejecutado el agente.

## Seguridad

- Activación exclusivamente manual mediante workflow_dispatch.
- Gate de habilitación: variable `FABLE_GEMINI_ENABLED` igual a `true`. Ausente o falso = job omitido.
- GitHub token: `contents: read`; checkout de `integration/staging-deploy` sin persistir credenciales.
- Solo análisis de código y fixtures sintéticos; no producción, secretos ni expedientes.
- Prompt prohíbe escribir, desplegar y abrir PR; configuración de herramientas `tools.core=[]` como defensa adicional, pendiente de comprobar en una primera ejecución.
- Versión referenciada de acción: `v0.1.22`, publicada en GitHub Marketplace; antes de activar en entorno sensible auditar y fijar SHA inmutable.
- Mantener `PROMOTE=false` y `readyForCases=false`.

## Requisitos de activación

1. Revisar que el workflow y la versión de la acción sean compatibles; pasar el tag a SHA inmutable auditado.
2. Obtener una clave API de Google AI Studio en https://aistudio.google.com/apikey usando exclusivamente un modelo con cuota gratuita disponible. La cuota está sujeta a condiciones; no se garantiza costo cero universal.
3. Guardar la clave en GitHub: Settings > Secrets and variables > Actions > New repository secret > `GEMINI_API_KEY`.
4. Crear variable `FABLE_GEMINI_ENABLED=true` solo después de completar la auditoría anterior.
5. Tras fusionar la PR, abrir Actions > FABLE Gemini CLI manual TEST audit > Run workflow y revisar logs.
6. No conceder `contents: write` ni `pull-requests: write` hasta contar con ensayo sintético exitoso y revisión de seguridad.
7. Para que un agente efectúe modificaciones y genere PR será necesaria una segunda fase explícita, con autorización acotada y revisión humana. Esta primera fase solo analiza.

Fuentes oficiales: https://github.com/google-github-actions/run-gemini-cli y https://blog.google/innovation-and-ai/technology/developers-tools/introducing-gemini-cli-github-actions/

PR #14 y #19 continúan independientes.
