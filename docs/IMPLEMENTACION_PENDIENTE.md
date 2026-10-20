# FABLE RAZONA — lista de verificación (20-10-2026)

Estado: configuración en rama de preparación; NO desplegado ni autorizado para expedientes reales.

## Hallazgos verificables en main
- Worker `src/index.ts` valida JWT de Cloudflare Access y correo autorizado.
- `wrangler.toml` declara KV `FABLE_AUTH_KV`; no declara D1.
- `src/project-memory.ts` contiene solo reglas estáticas: memoria de expedientes desactivada.
- La ruta `/api/analyze` devuelve NOT_ENABLED; no hay ejecución DeepSeek comprobada.
- `src/index.ts` importa `./google-drive.js`, pero el archivo `src/google-drive.ts` no fue encontrado en main. Debe resolverse antes de desplegar.
- No se han verificado secretos, DNS, políticas Access, Worker activo, ni almacenamiento remoto desde Cloudflare.

## Procedimiento pendiente, sin exponer secretos
1. Verificar en Cloudflare que el Worker `fable-razona` pertenece a la cuenta correcta.
2. Crear o localizar una base D1 exclusiva, comprobar que esté vacía, obtener database_id real y agregar binding `FABLE_DB` en wrangler.toml; NO inventar ID.
3. Aplicar `migrations/0001_initial.sql` en un entorno de prueba antes de producción.
4. Inspeccionar y configurar secretos `DEEPSEEK_API_KEY` y credenciales Google mediante Cloudflare Secrets; no copiarlos a GitHub.
5. Resolver el módulo Google Drive faltante o retirar sus rutas de forma explícita; no fingir conexión.
6. Implementar acceso D1 con consultas parametrizadas; obligar al contexto de autorización a filtrar por `case_id`. Usar control de versiones para evitar escrituras perdidas.
7. Incorporar proveedor DeepSeek con timeout, límites de tokens, gasto máximo y exclusión de contenidos reservados hasta aprobación.
8. Pruebas con identificadores y textos totalmente sintéticos: lectura posterior a nueva sesión, concurrencia, aislamiento A/B, respuestas 401 sin Access, auditoría y fallos cerrados.
9. Revisar manualmente resultados y autorizar despliegue antes de insertar un solo expediente real.

## Política de seguridad
D1 no sustituye a Google Drive como fuente documental canónica. Hasta validar trazabilidad, cifrado, retención y permisos, la carga de expedientes reales permanece deshabilitada.
