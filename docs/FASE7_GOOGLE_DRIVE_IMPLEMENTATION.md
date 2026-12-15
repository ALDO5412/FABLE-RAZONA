# Fase 7 — proveedor privado Drive/Docs v2

2026-10-23. Desarrollo TEST; RELEASE_STATUS=VALIDATION_PENDING.

## Implementación

`src/d07-google-drive.mjs` implementa transporte HTTP real a las APIs Drive y Docs y `GoogleDriveMemoryStorage`, contrato 2. No utiliza SQLite. Está separado del contrato v1 `MemoryStorage`: no convierte texto JSON local en supuestos bytes del documento nativo ni anuncia capacidades de Drive en el gateway v1.

El host privado debe construir el proveedor después de Access, D06, ACL y política de destinos, con un mapeo servidor `case_id/state_id/file_id/tab_id/actor_sub`. Solo acepta namespace TEST. Requiere un Google Doc ya provisionado y autorizado, de una sola pestaña, con un JSON schema_version=2, logical_revision=0, operations=[], created_at, content={}, case_id y state_id coincidentes. La creación/bootstrap del Doc y la vinculación de identidad Google requieren el flujo OAuth staging; no se asumen completados aquí.

Dependencias inyectadas: `GoogleDriveTransport({accessToken})`, donde accessToken obtiene un token vigente del almacén privado OAuth; `receiptKey`, CryptoKey HMAC SHA-256 con usos sign/verify; binding resuelto por servidor. No hay credenciales ni IDs reales en el código. No reutiliza los callbacks de producción. La clave de recibos debe mantenerse entre instancias; rotación de claves con recibos históricos queda pendiente de diseño operativo.

Métodos: `read()` devuelve estado y snapshot fresco; `write({operation_id, expected_native_revision, expected_logical_revision, content})` devuelve recibo firmado leído de Drive. El hash del snapshot corresponde exclusivamente al texto UTF-8 realmente extraído de la pestaña (`DOCS_SINGLE_TAB_TEXT_UTF8_V1`), no al Google Doc completo.

El proveedor verifica identidad, permisos de edición, pestaña única, contenido textual e índices continuos. Cambia contenido, revisión lógica y ledger en un solo batch con requiredRevisionId. Preserva campos ajenos al cambio. Guarda recibos JSON mediante multipart create con IDs preasignados, verifica firma y readback y nunca actualiza recibos existentes. Una operación comprometida sin recibo bloquea nuevas escrituras; su reintento reconstruye el estado desde Drive. Replays históricos devuelven el recibo original. Alteraciones de contenido o campos preservados bloquean entrega acreditada. El ledger es acotado: al alcanzar 256 KiB falla cerrado y requiere un protocolo de archivado futuro, sin eliminar historial automáticamente.

## Límites de integración

Este cambio entrega el proveedor, no su activación. El frontal `/api/d07/memory` sigue usando el contrato v1. Faltan gateway privado v2/service binding, OAuth staging y almacén cifrado de credenciales, política de destinos efectiva, aprovisionamiento TEST autorizado, recuperación/backup Drive, pruebas remotas con Google y E2E. No hay despliegue, cambio de rutas, modificación de maestros, ni habilitación de expedientes reales. Los tests con mocks no acreditan CAS remoto ni permisos reales de Drive.

## Validación de esta sesión

- `node tests/d07-google-drive.test.mjs`: 11/11 PASS. Mocks sobre el transporte HTTP: CAS, Unicode, dos escritores, cambio externo, cortes antes/después del CAS, recibo ausente, respuesta de recibo perdida, replays tras reinicio y operaciones posteriores, corrupción, revocación, mezcla de identidad, pestaña inesperada y lectura parcial.
- `node --check src/d07-google-drive.mjs`: PASS.
- `npm ci`: BLOCKED por EPERM/conexión al proxy 172.31.2.77:8080 al descargar dependencias.
- `npm run check` y `npm test`: BLOCKED, tsc no instalado tras fallo npm ci.
- Wrangler dry-run: no completado; ejecutable/dependencias no instalados.

## Parte A: D01/D02/D13

No cerrar defectos. El mensaje recibido contiene `[PEGA AQUÍ EL NUEVO TOKEN]`, no una credencial; environment_status no declara secretos y CLOUDFLARE_API_TOKEN no está configurado. Ambos scripts se intentaron y terminaron antes de invocar Cloudflare por dependencia esbuild ausente. No son pruebas remotas ejecutadas ni fallos del servicio. Se necesita credencial real por configuración privada del entorno y restaurar acceso a dependencias antes de reintentar. Cloudflare Access configurado por el usuario no sustituye el token de administración D1/KV.
