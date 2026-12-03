# D06 contexto v2 y D07 Drive v2 — integración TEST

2026-10-26. Rama integration/staging-deploy. RELEASE_STATUS=VALIDATION_PENDING.
Código integrado localmente; no desplegado ni validado contra Cloudflare/Google reales.

## D06

src/d06-context.mjs es la única implementación del hash usada por src/d06-mediation.ts y scripts/issue_d06.js. El protocolo pasa de d06-1 a d06-2 e incluye el separador D06_REQUEST_CONTEXT_V2 en el digest. Emisor, frontal, Bridge y host Python deben actualizarse coordinadamente; la política de FableGuard y su SHA no cambian. No aceptar tokens antiguos como fallback.

Se excluyen cf-* y x-forwarded-*, y la lista cerrada D06_EXCLUDED_HEADERS: metadatos de proxy/transporte, negociación no utilizada por estos handlers y trazas. Entre ellos host, content-length, connection, forwarded, via, accept*, user-agent y sec-fetch-mode. El host lógico sigue ligado mediante la URL completa y el tamaño/cuerpo mediante sus bytes reales. El inventario exacto está en el módulo compartido.

Se conservan en el hash todos los demás headers, incluidos content-type, authorization, cookie, origin, sec-fetch-site, tokens CSRF y headers funcionales x-fable-*. x-fable-verification se excluye porque contiene la firma del propio mensaje; incluirlo sería circular. cf-access-jwt-assertion se verifica criptográficamente aparte y su sub queda ligado a la atestación. Ningún handler debe tomar decisiones de autorización o contenido desde campos excluidos; un uso futuro obliga a revisar este contrato y sus pruebas.

El emisor se ejecuta únicamente en un host administrativo confiable. Lee D06_SIGNING_KEY del entorno privado y una descripción JSON de la petición revisada por stdin: url HTTPS completa, method, headers reales del cliente, body_base64 con los bytes exactos, principal_sub autenticado y envelope revisado. Devuelve el token por stdout para uso privado; no guardar su salida en logs ni artifacts. No recibe la clave en argumentos, no publica endpoint emisor y no inventa el envelope ni autentica un principal suministrado por un tercero. El verificador Python vuelve a ejecutar FableGuard por petición. Vigencia de emisión: 30 segundos por defecto, máximo 60.

Cambiar body, query/URL, método, credenciales o headers funcionales invalida el token. Variaciones de los metadatos excluidos no lo invalidan. Esto elimina la deuda de contexto en código; no demuestra que el smoke remoto haya pasado.

## D07

El frontal src/d07-worker.ts ejecuta Access → D06 → gateway privado en proceso src/d07-drive-gateway.ts → OAuth cifrado → GoogleDriveMemoryStorage. No se crea un RPC público ni se permite elegir file_id, tab_id, principal o credenciales desde el body.

wrangler.staging.toml selecciona explícitamente:
- D07_STORAGE_KIND=GOOGLE_DRIVE
- D07_DRIVE_POLICY=TEST_DRIVE_DOCS_V1
- GOOGLE_OAUTH_ORIGIN=https://fable-razona-staging.aldofloresp.workers.dev

El gateway carga y exige esa versión de política: solo identidad Google del titular, namespace TEST, Doc/tab autorizados por ACL, destinos HTTPS Drive/Docs fijos y sin seguir redirecciones. El transporte se adapta a workerd (redirect manual y fetch sin this incorrecto). La selección GOOGLE_DRIVE nunca cae a almacenamiento v1 al fallar OAuth, Google, CAS o readback. El backend v1 se conserva para compatibilidad TEST si no se configura la selección o se selecciona explícitamente el backend anterior; no se etiqueta como Drive.

El contrato frontal v2 es distinto del sobre binario v1. GET requiere case_id/state_id (storage_kind=GOOGLE_DRIVE es opcional). POST requiere case_id, state_id, operation_id, expected_revision entero, expected_native_revision no vacío y content objeto; storage_kind es opcional pero solo puede ser GOOGLE_DRIVE. Campos como file_id, actor_sub o access_token se rechazan. El namespace de esta ruta es TEST-*.

El Doc debe existir y estar autorizado: una pestaña, schema_version=2, logical_revision=0, operations=[], created_at, content={}, case_id/state_id coincidentes. La aplicación no crea ni importa automáticamente un expediente o Doc desde un ID aportado por el usuario. Usar Docs TEST nuevos para el piloto; no migrar recibos previos cambiando etiquetas.

El proveedor conserva requiredRevisionId, readback, idempotencia y recibos firmados en Drive. Los recibos v2 incluyen storage_kind=GOOGLE_DRIVE firmado y verificado. El hash identifica únicamente DOCS_SINGLE_TAB_TEXT_UTF8_V1, no bytes ficticios de todo el Doc. GET entrega snapshot fresco, y el proveedor verifica los recibos canónicos antes de devolverlo. La pérdida del recibo bloquea nuevas mutaciones hasta reconciliar la misma operación.

## Configuración privada pendiente de inyección

Solo el frontal necesita estos secretos, sin valores en Git:

| Nombre | Uso |
|---|---|
| GOOGLE_CLIENT_ID | Cliente OAuth exclusivo de staging. |
| GOOGLE_CLIENT_SECRET | Secreto OAuth y cifrado del vault existente. Su rotación exige reconectar. |
| D07_GOOGLE_ACCESS_SUB | sub Access del titular verificado; no email ni sub Google inferido. |
| D07_CASE_ACL | Mapeo servidor exacto caso/estado → Doc/tab y lista de sub autorizados. |
| D07_RECEIPT_KEY | Clave HMAC privada persistente de al menos 32 bytes; no rotar sin plan de recibos. |

FABLE_AUTH_KV debe ser el namespace privado de staging. Refresh tokens solo se guardan cifrados; no introducirlos en D07_CASE_ACL. La conexión OAuth guarda el sub Access que otorgó consentimiento y el callback exige el mismo sub del inicio. El gateway exige coincidencia con D07_GOOGLE_ACCESS_SUB y vuelve a verificar la cuenta Google al renovar. Una conexión histórica sin ese vínculo debe reconectarse.

Formato ilustrativo de ACL, sin IDs reales:

~~~json
[{
  "case_id":"TEST-PILOT",
  "state_id":"TEST-STATE",
  "storage_kind":"GOOGLE_DRIVE",
  "file_id":"AUTHORIZED_DOC_ID",
  "tab_id":"AUTHORIZED_TAB_ID",
  "principals":["VERIFIED_ACCESS_SUB"]
}]
~~~

Inyección administrativa autorizada, solicitando los valores por stdin, nunca como argumentos:

~~~powershell
npx wrangler secret put GOOGLE_CLIENT_ID --config wrangler.staging.toml
npx wrangler secret put GOOGLE_CLIENT_SECRET --config wrangler.staging.toml
npx wrangler secret put D07_GOOGLE_ACCESS_SUB --config wrangler.staging.toml
npx wrangler secret put D07_CASE_ACL --config wrangler.staging.toml
npx wrangler secret put D07_RECEIPT_KEY --config wrangler.staging.toml
~~~

Registrar en Google el callback exacto de staging /oauth/google/callback y habilitar Drive/Docs APIs, scopes mínimos y consentimiento TEST. La configuración declarada no prueba que esos secretos o permisos existan. OAuth sigue protegido por Access y D06: emitir atestación específica para cada petición/formulario/callback autorizado; no retirar D06 para conectar.

## Validación y límites

La suite Node incluye las 94 pruebas previas y pruebas nuevas de headers/issuer, aceptación real del emisor por Python, rechazo de protocolo anterior y circuito frontal workerd con Access firmado, D06 firmado, OAuth y APIs Google simuladas. Cubre readback/replay tras reinicio, aislamiento, entradas falsificadas, configuración ausente, conflictos, revocación y errores sin fallback.

Los resultados finales se registran en la entrega de este commit. npm ci, TypeScript, suite Node y los tres Wrangler dry-run son controles locales; no despliegan nada. Un npm ci inicial encontró EPERM sobre node_modules existente en Windows: se validó desde otra copia aislada de las mismas fuentes, con instalación limpia desde lock.

D06/D07 quedan pendientes de acreditación remota y operación: aplicar configuración, actualizar host/emisor, consentimiento y Doc TEST reales, ensayar CAS/recibos/continuidad con Google, recuperación, rotación y límite de ledger de 256 KiB. D08/D11/D12 y autorización final permanecen abiertos. Memoria de expedientes reales continúa deshabilitada; no se declara APTO.

Resultado final local de esta entrega: npm ci PASS en copia limpia; npm run check PASS; npm test 104/104 PASS (cero fallos/omitidas); tres Wrangler dry-run PASS. La comprobación adicional del selector staging también pasó tras añadir sus asserts. Cloudflare/Google reales: NOT_TESTED.
