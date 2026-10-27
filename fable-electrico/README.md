# FABLE ELÉCTRICO — instalación aislada (scaffold)

Este directorio es un Worker separado y NO está desplegado. No contiene expedientes reales.

1. `npm install`, `npm run check`, `npm test` dentro de este directorio.
2. Crear recursos Cloudflare **nuevos** D1/KV y configurar bindings exclusivos; nunca copiar IDs de RAZONA.
3. Configurar ELECTRICO_API_TOKEN como secreto propio. Sustituir token simple por Access JWT verificado y autorización por expediente antes de permitir casos.
4. Ejecutar pruebas negativas de acceso cruzado y auditoría. Hasta entonces readyForCases=false.
5. Desplegar solo tras aprobación explícita y verificación de aislamiento. No usar deploy del proyecto raíz.

No compartir memoria, índices, logs, claves, bases de datos ni expedientes con RAZONA.
