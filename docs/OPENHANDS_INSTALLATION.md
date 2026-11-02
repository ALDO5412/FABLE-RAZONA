# OpenHands para FABLE RAZONA — habilitación controlada

Estado: PREPARADO, NO INSTALADO OPERATIVAMENTE. La integración está en PR #20 sin fusionar y no hay ejecución del agente comprobada.

## Implementación actual

- Se utiliza la acción compuesta publicada `All-Hands-AI/openhands-github-action@v1`, según sus parámetros documentados.
- Evento: exclusivamente `workflow_dispatch`. Sin disparadores automáticos por issues.
- Gate: `FABLE_OPENHANDS_ENABLED == 'true'`, ausente o falso por defecto.
- Permiso GITHUB_TOKEN: `contents: read`; no permisos explícitos de escritura en GitHub.
- Rama de checkout y rama seleccionada: `integration/staging-deploy`.
- Acción externa aún NO fijada a SHA y su comportamiento de servicio no está auditado. Revisar antes de habilitar.
- OpenHands API es un servicio externo que recibe el prompt y acceso a la conversación configurada; no usar expedientes reales ni secretos.
- Ninguna capacidad de crear PR queda acreditada con esta configuración. Si se requiere, diseñar una etapa de creación de PR separada y revisada.

## Requisitos para la primera ejecución

1. Auditar y sustituir `@v1` por un SHA inmutable correspondiente a la acción oficial.
2. Confirmar condiciones y límites del servicio OpenHands. Software open source no equivale a inferencia gratuita.
3. Crear secreto `OPENHANDS_API_KEY` sin revelar aquí su valor.
4. Activar `FABLE_OPENHANDS_ENABLED=true` únicamente después de auditoría de los permisos y proveedor.
5. Fusionar la PR tras resolver verificaciones. Ejecutar manualmente `Actions > OpenHands manual TEST review > Run workflow`.
6. Revisar resultados antes de conceder capacidades de escritura o crear PR. Nunca automatizar fusión.

## Restricciones permanentes

No tocar `main`, producción, Cloudflare productivo, D1/KV de casos reales, secretos, documentos maestros ni expedientes administrativos.
Usar solo casos sintéticos y mantener `PROMOTE=false` y `readyForCases=false`.
La PR #14 y PR #19 siguen pendientes de resolución independiente.

Documentación oficial: https://github.com/OpenHands/openhands-github-action/
