# OpenHands — FABLE RAZONA (instalación en revisión)

Este workflow es opt-in y permanece inactivo mientras la variable de repositorio `FABLE_OPENHANDS_ENABLED` no sea exactamente `true`.
No está autorizado para desplegar, promover, acceder a secretos de producción ni procesar expedientes reales.

## Requisitos antes de habilitarlo
1. Revisar la referencia externa `All-Hands-AI/OpenHands/.github/workflows/openhands-resolver.yml@main` y preferir un SHA inmutable auditado para impedir cambios inesperados.
2. Confirmar que el workflow remoto respeta los permisos y no transmite el contenido de secretos o expedientes a terceros.
3. Configurar `FABLE_OPENHANDS_LLM_API_KEY` como secreto; `FABLE_OPENHANDS_LLM_BASE_URL` solo si el proveedor lo requiere. Configurar `LLM_MODEL` como variable de repositorio con el modelo compatible elegido. No comprometer costos sin verificar las cuotas del proveedor.
4. Limitar la credencial a la finalidad de desarrollo; nunca compartir las credenciales existentes de Google, Cloudflare, producción, D1 o KV.
5. Revisar protección de ramas y autorización de GitHub Actions para crear PR.
6. Solo después, establecer `FABLE_OPENHANDS_ENABLED=true` y agregar `fix-me` a un issue sintético de bajo riesgo.

## Restricciones de trabajo
- Base exclusiva para cambios: `integration/staging-deploy`; abrir PR en borrador, nunca fusionar automáticamente.
- No tocar `main`, producción, migraciones reales, configuraciones maestras ni datos personales/expedientes.
- Ejecutar CI y aportar evidencias reproducibles, distinguiendo TEST de producción.
- Conservar `PROMOTE=false` y `readyForCases=false`.
- Revisar PR #14 y PR #19 para evitar trabajo duplicado.
- El workflow externo puede crear PR hacia una base no deseada; revisar y corregir manualmente su destino antes de cualquier fusión.

Referencia: https://docs.openhands.dev/openhands/usage/run-openhands/github-action
