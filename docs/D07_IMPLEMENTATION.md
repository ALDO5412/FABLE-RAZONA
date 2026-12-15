# D07 — Memoria Worker–almacenamiento y continuidad local

## Estado y alcance
Base publicada: fix/d06-mediation, `8213e05124b919a20b612bc0456dd076fab832d7`.
Rama de implementación: fix/d07-memory-adapter.

[V] Ciclo local ejecutado: Chat A sintético -> entrada fetch del Worker en
workerd -> gateway con archivos durables -> destrucción de Worker y gateway ->
Chat B sintético con instancias nuevas -> recuperación y verificación de bytes.
Chat A y Chat B representan solicitudes de dos conversaciones del mismo principal
autenticado; x-chat-id es descriptivo y nunca concede permisos.

[V] La identidad Access y la mediación D06 se reutilizan sin editar sus archivos.
[ND] No se conectó Drive real, no se desplegó, ni se habilitaron expedientes.
La aceptación de FASE 2 cubre implementación y pruebas locales con el sustituto
autorizado. No acredita cierre del P0 operativo contra Google Drive ni continuidad
de conversaciones reales de ChatGPT. RELEASE_STATUS=VALIDATION_PENDING.

## Arquitectura existente y decisión
src/google-drive.js ya implementa OAuth, una prueba sintética de creación y
readback de archivos y lectura de estados. No ofrece continuidad entre chats
con control condicional de revisión y recibos independientes persistidos.
El contrato Python drive_contract.py solo construye requiredRevisionId y valida
campos de recibos; no hace llamadas de red. No existe actualmente un transporte
Python–Drive que pueda darse por conectado.

Se añaden exclusivamente archivos nuevos:
- src/d07-worker.ts: entrada local optativa que conserva Access -> D06 -> D07.
- src/d07-memory.ts: ACL, revisión, bytes, sellado, recibos y reconciliación.
- src/d07-storage.ts: interfaz MemoryStorage y transporte a un gateway del host.
- tests/fixtures/d07-file-store.mjs: implementación durable SOLO TEST del gateway.
- tests/d07-continuity.test.mjs: integración con JWT RS256 y workerd reales locales.

La configuración actual sigue apuntando a src/index.ts. Esa entrada no incorpora
/api/d07/memory: activarla exigiría seleccionar src/d07-worker.ts en una fase
posterior autorizada. La prueba sí ejecuta fetch del nuevo Worker completo, no
invoca directamente el adaptador ni omite Access/D06. Las rutas anteriores se
delegan al Worker existente. No se modificó FASE 0 ni FASE 1.

## Interfaz y autorización
POST /api/d07/memory recibe únicamente:
case_id, state_id, operation_id, expected_revision,
expected_native_revision y content (JSON de hasta 64 KiB).
Creación: revisión lógica esperada 0 y revisión nativa esperada null.
Actualización: ambas revisiones deben coincidir con el objeto vigente.
La revisión lógica y la revisión nativa son campos separados.

GET /api/d07/memory exige solo case_id y state_id: Chat B descubre el objeto y el
recibo desde el almacenamiento, sin memoria del recibo de Chat A. Opcionalmente
se puede fijar una referencia previa con operation_id, expected_revision y
native_revision (los tres juntos). Si se proporciona, una discrepancia produce
conflicto en lugar de aceptar otra versión silenciosamente.

El sub procede exclusivamente del JWT verificado por authorizePrincipal.
D07_CASE_ACL es configuración del host: lista JSON de
{case_id,state_id,file_id,principals:[sub,...]}. Exige una asignación única por
pareja y por file_id. El cuerpo no puede elegir un file_id, actor o ACL.
Cada acceso y cada escritura comprueban permisos antes de llamar al almacenamiento.
La implementación local limita case_id a FABLE-TEST-...-AAAA y state_id/file_id
a TEST-..., evitando que el sustituto local se use para expedientes reales.

D07_STORAGE es un service binding del host; no se acepta una URL del cliente.
D07_RECEIPT_KEY es un secreto HMAC de al menos 32 bytes que no debe guardarse
en Git ni entregarse al cliente. Las claves y JWT de pruebas son sintéticos.
Configuración ausente -> 503; ACL inválida/no autorizada -> 403.
Access inválido -> 401; D06 ausente/rechazado -> 403 antes de cualquier efecto D07.

## Bytes, identidad, revisión y recibo
Se serializa un sobre JSON canónico en UTF-8 con schema_version, case_id,
state_id, actor_sub, operation_id, request_sha256, revisión lógica, revisión
nativa anterior, created_at, updated_at y content. La actualización conserva
case_id/state_id/created_at; una revisión obsoleta produce 409.
El sobre lleva un sello HMAC previo a la escritura, separado del recibo final.
Este sello impide legitimar contenido manipulado durante la recuperación de una
operación cuyo recibo no llegó a persistirse.

El gateway devuelve file_id/revisión nativa/saved_at de la operación almacenada;
file_id debe coincidir con la asignación autorizada. Después del write se vuelve
a leer el mismo objeto y se cotejan identidad, bytes exactos, revisión lógica,
revisión nativa y campos preservados. Solo entonces se emite el recibo firmado:
schema_version, storage_kind, operation_id, file_id, case_id, state_id, actor_sub,
revision_before, logical_revision_after, native_revision_before/after,
request_sha256, post_sha256, readback_sha256, byte_length, saved_at, readback_at,
preserved_fields y status PASS_READBACK.

El recibo se guarda en un ledger por file_id/operation_id y se relee antes de
devolver PASS. Chat B recupera ese recibo durable y el objeto, verifica la firma,
vuelve a calcular SHA-256 sobre los bytes recuperados y compara todos los campos
de identidad y revisión. Solo entrega content si todo coincide. El readback de
Chat B informa además su propio timestamp y hash calculado.
El hash representa bytes efectivamente almacenados del sobre JSON; no es un hash
de un Google Doc nativo ni una afirmación de persistencia remota.

Un SHA-256 aislado no demuestra quién escribió: por eso se firma el recibo y se
sella el sobre con una clave del host. Host, clave, ACL y gateway son fronteras de
confianza. No hay anclaje externo que detecte la reversión conjunta de todo el
almacenamiento; una referencia esperada explícita rechaza revisiones distintas.

## Concurrencia e idempotencia
MemoryStorage expone read, write(expectedNativeRevision), receipt y saveReceipt.
El gateway debe garantizar compare-and-swap atómico, recibos durables y creación
inmutable del recibo por operation_id. Una lectura seguida de escritura sin esa
primitiva no cumple el contrato: FAIL_SAFE_CONCURRENCY, nunca PASS.
La capacidad se configura en el host de confianza; no la declara el cliente.

El proveedor TEST usa bloqueo exclusivo de archivo, escritura temporal, fsync y
rename dentro del bloqueo para cada operación. No usa una caché de continuidad.
Un reintento del mismo operation_id/cuerpo/principal devuelve el recibo original
sin escribir otra vez. Un cuerpo distinto o una operación histórica cuyo objeto
ya avanzó produce conflicto. No se vuelve a aplicar una escritura histórica.

Si el objeto se guardó pero falló la persistencia del recibo, se devuelve error
sin recibo PASS. El reintento con la misma operación reconcilia los bytes y el
sello ya almacenados, realiza readback y persiste el recibo, sin repetir write.
Si falla readback, no se emite recibo ni se repara contenido silenciosamente.
Los errores del gateway/timeout de 2 segundos producen 503 y no activan fallback.

## Contrato de gateway y futura conexión Drive
POST interno /rpc recibe method y file_id, más:
- read: devuelve null o {file_id,native_revision,saved_at,bytes_base64}.
- write: expected_native_revision y bytes_base64; conflicto -> HTTP 409.
- receipt.read: operation_id; devuelve recibo firmado o null.
- receipt.create: operation_id y receipt; creación inmutable/idempotente.

HTTP 200 usa {capabilities:{kind:"LOCAL_SYNTHETIC",compareAndSwap:true,
durableReceipts:true},data:...}. Se rechazan redirects, fallos, capacidades ausentes
y respuestas excesivas. La marca LOCAL_SYNTHETIC impide presentar el proveedor
de pruebas como persistencia Drive acreditada.

Para producción hace falta implementar el mismo contrato contra Drive dentro de
un gateway privado, resolver file_id desde la ACL y guardar el ledger en Drive.
Las credenciales han de ser exclusivas de ese servicio y con el alcance mínimo.
Debe demostrar control de concurrencia real de la API elegida: para Docs,
requiredRevisionId conforme al contrato Python existente; una comparación local
de version/revision antes de un upload no basta. Para Docs nativo se identifican
documentId/revisionId y snapshot; no se inventa un hash de bytes del documento.
También deben acreditarse atomicidad o reconciliación, permisos remotos, política
vigente, lectura posterior y el flujo D06 con su servicio real.

Por tanto, no basta con cambiar una credencial: el proveedor Drive, su primitiva
condicional, la configuración del binding y la activación de la nueva entrada
requieren implementación/validación posterior. Mientras tanto todo ese acceso
permanece cerrado. No se trasladaron expedientes a archivos locales.

## Pruebas reproducibles
Framework existente: node:test, esbuild, jose y Miniflare/workerd.
Solo JWKS y servicio D06 se simulan mediante bindings locales; la autenticación
RS256, la llamada a mediate, el handler, la serialización, la firma de recibos,
el gateway, el disco y el reinicio son ejecutados. La suite D06 existente sigue
probando por separado el verificador Python real, sin modificaciones.

Comandos: npm ci --no-audit --no-fund; npm run check; npm test.
Prueba enfocada (tras compilar): node --test tests/d07-continuity.test.mjs.
En este Windows se define D06_PYTHON al intérprete disponible y
PYTHONDONTWRITEBYTECODE=1. workerd requiere loopback habilitado.
Compilación local de esta entrada, sin modificar configuración:
`npx wrangler deploy src/d07-worker.ts --dry-run`.
XDG_CONFIG_HOME apunta a un directorio de trabajo y WRANGLER_SEND_METRICS=false.

Cobertura ejecutada: continuidad tras reinicio, permisos/caso/estado, bytes
corruptos, recibo manipulado, revisión nativa manipulada, referencia obsoleta,
dos escritores concurrentes, idempotencia tras reinicio, fallo del ledger,
reconciliación sin reescritura y mantenimiento de la denegación D06.
Logs literales en docs/evidence/D07_INTEGRATION_TEST_RUN.txt,
D07_FULL_TEST_RUN.txt, D07_TYPECHECK.txt, D07_NPM_CI.txt y D07_DRY_RUN.txt.
D07_CYCLE_EVIDENCE.json conserva un recibo emitido por la ejecución, el snapshot
de bytes de Chat A y el readback de Chat B. Se puede recalcular su SHA-256 sin
confiar en el texto del informe. La clave usada en pruebas es exclusivamente
sintética y pública en el fixture; no es un secreto de producción.
Para regenerar ese archivo definir D07_EVIDENCE_PATH antes de ejecutar la prueba.
