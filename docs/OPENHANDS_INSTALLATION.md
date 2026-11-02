# Integración de agente para FABLE RAZONA — decisión de seguridad (02-11-2026)

Estado: PR #20 EN BORRADOR. Ningún agente instalado ni ejecutado. No fusionar esta PR ni habilitar FABLE_OPENHANDS_ENABLED.

## Hallazgo bloqueante

El workflow propuesto en esta PR invoca `All-Hands-AI/openhands-github-action@v1`.
El repositorio oficial que hospeda esta acción fue archivado el 22-12-2025 y es de solo lectura:
https://github.com/OpenHands/openhands-github-action

La documentación aún publica esa acción, pero el soporte no está vigente.
La validación CI de la PR únicamente acreditó el typecheck del proyecto, **no** una ejecución del agente.
La acción recibe `OPENHANDS_API_KEY`; OpenHands Cloud no tiene costo cero garantizado.
Por tanto, NO activar el workflow ni configurar secretos hasta seleccionar implementación mantenida y un esquema de inferencia sin costo verificable.

## Alternativa mantenida investigada

OpenHands Agent Canvas sigue en desarrollo:
https://github.com/OpenHands/OpenHands

No equivale a una acción GitHub gratuita lista para instalar: exige infraestructura/entorno de ejecución (local o remoto) y un modelo de inferencia.
No se ha confirmado compatibilidad para uso exclusivamente desde navegador sin infraestructura adicional y sin costos.
No sustituir automáticamente la dependencia archivada por otra ruta no verificada.

## Requisitos antes de la siguiente intervención

1. Identificar una integración actual, mantenida, auditada y compatible con el uso exclusivo desde navegador.
2. Verificar cuota gratuita real del modelo, sus límites y condiciones, sin introducir cargos.
3. Auditoría de permisos, provenance y SHA inmutable de acciones de terceros.
4. Probar inicialmente solo lectura con datos sintéticos; sin permisos de escritura, secrets de producción ni acceso a expedientes.
5. Después diseñar PR en borrador exclusivamente sobre integration/staging-deploy, con revisión humana obligatoria.

## Restricciones vigentes

PROMOTE=false; readyForCases=false.
No producción, main, Cloudflare prod, D1/KV reales, migraciones ni documentos maestros.
Las PR #14 y #19 son independientes; no automatizar su fusión.
