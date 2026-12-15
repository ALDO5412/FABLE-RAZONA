# D05 — Despliegue manual de los tres Workers staging

Fecha: 2026-10-23. Destinatario: Aldo Enrique Flores Puentes.
Repositorio: ALDO5412/FABLE-RAZONA. Rama: `integration/staging-deploy`.
No fusionar en main ni modificar producción.

## 1. Estado y alcance

[V] Los dos Workers faltantes están implementados: D06 Bridge y D07 Storage.
[V] D06 valida contexto, autentica ambos saltos y llama al verificador Python por
HTTPS sin seguir redirecciones. Solo acepta HTTP 200/PASS ligado exactamente al
hash, sujeto, nonce y política. Timeout del puente: 1500 ms; frontal: 2000 ms.
[V] D07 usa SQLite en un Durable Object por file_id, CAS transaccional, revisión
nativa opaca y ledger de recibos inmutables por operation_id. Sobrevive al reinicio.
[V] TypeScript, 77/77 pruebas Node y los tres dry-run de Wrangler pasan localmente.
Las fases 0, 1 y 2 permanecen integradas desde el commit base 60104dd.

INTEGRATION_LOCAL=PASS. WORKER_IMPLEMENTATION=READY_FOR_STAGING_CONFIGURATION.
REMOTE_DEPLOYMENT=NOT_TESTED. REMOTE_SMOKE=NOT_TESTED.

[ND] Codex no desplegó a Cloudflare ni verificó sus recursos, Access o secretos.
D07 declara `CLOUDFLARE_DURABLE_OBJECT`; admite exclusivamente casos y referencias
TEST y contenido sintético. No es Google Drive ni habilita memoria de expedientes.
El proveedor Drive real sigue fuera de esta fase. No cargar expedientes reservados.

El emisor autenticado de atestaciones para tráfico remoto sigue siendo requisito
para el smoke positivo: este cambio implementa el puente y el verificador, no un
endpoint emisor. Los fixtures de tests emiten únicamente atestaciones sintéticas.
No presentar la compilación como acreditación de un ciclo remoto operativo.

## 2. Checkout y validaciones previas

En PowerShell con Git, Node y Python instalados:

```powershell
git fetch origin
git switch integration/staging-deploy
git pull --ff-only origin integration/staging-deploy
git status --short
git rev-parse HEAD
npm.cmd ci --no-audit --no-fund
# Si python no está en PATH, establecer la ruta real:
# $env:D06_PYTHON = 'C:\ruta\python.exe'
$env:PYTHONDONTWRITEBYTECODE = '1'
$env:WRANGLER_SEND_METRICS = 'false'
npm.cmd run check
npm.cmd test
npx.cmd wrangler deploy --config wrangler.staging.toml --env d06_bridge --dry-run
npx.cmd wrangler deploy --config wrangler.staging.toml --env d07_storage --dry-run
npx.cmd wrangler deploy --config wrangler.staging.toml --dry-run
```

Exigir checkout limpio y registrar SHA y resultados. Wrangler 4.151.3 y workerd
proceden del lockfile. Los avisos de bindings no heredados en d06_bridge/d07_storage
son esperados: KV, D1, Access y service bindings pertenecen solo al frontal.
El aviso de múltiples entornos al compilar el frontal corresponde al nivel superior
intencional de este archivo. No usar `--env staging`, que no existe aquí.
No usar npm run deploy ni el archivo de producción wrangler.toml.

La suite prueba persistencia SQLite tras reemplazar todo el runtime, carrera CAS,
fallos D06, Python real y comunicación por service bindings de workerd. Su harness
local fija una identidad TEST; Access firmado se comprueba por separado en las
pruebas del entrypoint staging. El salto HTTPS del puente se intercepta localmente
para llegar al Python loopback: no acredita TLS, DNS o Access remotos.

Comprobación adicional del plugin Python histórico en Windows: 52 tests ejecutados,
40 pasan y 12 producen errores por el almacén POSIX de referencia (`fcntl` ausente),
con errores secundarios al limpiar temporales. Ese almacén permanece cerrado por
diseño en Windows; no es el SQLite D07 ni participa en el puente verificador.
La suite completa de ese plugin requiere Linux/POSIX. No se declara PASS para ella
en esta máquina. El verificador Python sí se ejecutó en las 77 pruebas Node.

## 3. Recursos y aislamiento en Cloudflare

Aldo verifica la cuenta `3543787b81dd7a1931a127706f3b1848` con wrangler whoami.
Los siguientes valores están en el repositorio; su existencia remota es [ND].

| Recurso/binding | Valor staging |
|---|---|
| Frontal | fable-razona-staging; src/d07-worker.ts |
| D06_VERIFIER | fable-razona-d06-staging; d06-bridge-worker/src/index.ts |
| D07_STORAGE | fable-razona-d07-storage-staging; d07-storage-worker/src/index.ts |
| D07_OBJECTS | Clase D07StorageObject, dentro de D07 Storage |
| Migración Durable Object | d07-sqlite-v1; new_sqlite_classes D07StorageObject |
| FABLE_AUTH_KV | bb0e86b3f1044f049c3adf2bf158de5e |
| FABLE_DB | fable-razona-staging-db |
| database_id | 879cea9f-e821-4128-a248-e40ca24512e6 |

Reconciliar IDs ausentes o ajenos antes de desplegar. D07 no necesita migraciones
D1: SQLite del Durable Object se crea mediante su migración Wrangler y constructor.
Conservar la etiqueta de migración en despliegues posteriores; no borrar el objeto
ni su almacenamiento para resolver errores. KV/D1 sirven rutas heredadas.
Los backends tienen workers_dev=false y preview_urls=false: no añadir rutas públicas.
El frontal conserva ENABLE_SYNTHETIC_TESTS=false para la ruta D1 antigua.

## 4. Access del frontal

Crear/verificar una aplicación Access exclusiva para el hostname staging real.
Allow únicamente para `aldofloresp@gmail.com`, sin Bypass ni Allow general.
Cubrir hostnames alternativos o deshabilitarlos. Confirmar:

- ACCESS_TEAM_DOMAIN: odd-hat-efa1.cloudflareaccess.com
- ACCESS_AUD: 2fa6ba23fcf7a22cede5d167e5b1f474c0ced3d9bee57589723da2b6b803a521

Si los valores remotos difieren, actualizar únicamente staging y repetir checks.
El frontal valida firma RS256, emisor, AUD, exp, sub y email; usar en la ACL el sub
verificado de Aldo. Un token de máquina no equivale a esa identidad humana.

## 5. Host Python HTTPS y secretos por servicio

Preparar un host Python controlado con `plugin-candidate/runtime`, incluyendo su
policy.json. Hay Dockerfile en `d06-bridge-worker/Dockerfile.python` para construir
desde la raíz del repositorio. No contiene claves. El comando del contenedor es
`python -m fable_runtime.mediation --serve`; escucha 8788 dentro del contenedor.
El modo ordinario escucha solo loopback; D06_BIND_HOST permite el bind del contenedor.

Publicar ese host detrás de un proxy HTTPS autenticado con certificado válido,
POST /verify sin redirecciones. No exponer el puerto HTTP directamente a Internet.
D06_TRANSPORT_TOKEN autentica cada petición antes de verificar su atestación.
Puede añadirse Cloudflare Access de servicio ante el proxy; en ese caso cargar
ambos PYTHON_ACCESS_CLIENT_ID y PYTHON_ACCESS_CLIENT_SECRET en el puente.

| Nombre | Dónde configurarlo | Regla |
|---|---|---|
| D06_BRIDGE_TOKEN | Frontal y D06 Bridge | Mismo secreto exclusivo, mínimo 32 caracteres |
| D07_STORAGE_TOKEN | Frontal y D07 Storage | Mismo secreto exclusivo, mínimo 32 caracteres |
| D07_RECEIPT_KEY | Solo frontal | Clave nueva, mínimo 32 bytes UTF-8 |
| D07_CASE_ACL | Solo frontal | JSON caso/estado/file_id/principals |
| PYTHON_VERIFIER_URL | D06 Bridge | URL HTTPS exacta terminada en /verify, sin query ni fragmento |
| PYTHON_VERIFIER_TOKEN | D06 Bridge | Mismo valor que D06_TRANSPORT_TOKEN del host, mínimo 32 caracteres |
| PYTHON_ACCESS_CLIENT_ID/SECRET | D06 Bridge, opcional | Cargar ambos o ninguno |
| D06_TRANSPORT_TOKEN | Host Python | Clave de transporte exclusiva |
| D06_SIGNING_KEY | Host Python y emisor confiable | Mínimo 32 bytes; nunca en clientes ni frontal |
| D06_REVIEWER_KEY | Host Python | Clave independiente para revisión autenticada |

No configurar credenciales de Drive o DeepSeek para este circuito. No reutilizar
claves públicas de tests, secretos de producción ni el OAuth de producción.
El OAuth heredado mantiene su origen de producción y devuelve WRONG_ORIGIN en staging.

Ejemplo de ACL sintética; reemplazar el marcador con el sub Access verificado:

```json
[{"case_id":"FABLE-TEST-STAGING-2026","state_id":"TEST-STAGING-STATE","file_id":"TEST-STAGING-FILE","principals":["<SUB_ACCESS_VERIFICADO_DE_ALDO>"]}]
```

Cada file_id identifica una única pareja caso/estado; no usar IDs de Drive.
ACL vacía o claves ausentes bloquean el acceso. Rotar la clave de recibos requiere
planificar la migración: los recibos anteriores dejarán de verificar.

Guardar valores en un gestor de secretos y cargarlos interactivamente mediante
wrangler secret put. Nunca escribirlos en Git, historial o argumentos de shell.
Ejemplos, tras crear/verificar cada Worker:

```powershell
npx.cmd wrangler secret put D06_BRIDGE_TOKEN --config wrangler.staging.toml --env d06_bridge
npx.cmd wrangler secret put PYTHON_VERIFIER_URL --config wrangler.staging.toml --env d06_bridge
npx.cmd wrangler secret put PYTHON_VERIFIER_TOKEN --config wrangler.staging.toml --env d06_bridge
npx.cmd wrangler secret put D07_STORAGE_TOKEN --config wrangler.staging.toml --env d07_storage
npx.cmd wrangler secret put D06_BRIDGE_TOKEN --config wrangler.staging.toml
npx.cmd wrangler secret put D07_STORAGE_TOKEN --config wrangler.staging.toml
npx.cmd wrangler secret put D07_RECEIPT_KEY --config wrangler.staging.toml
npx.cmd wrangler secret put D07_CASE_ACL --config wrangler.staging.toml
```

El host Python usa su propio gestor de secretos; no wrangler. Si se usa Access de
servicio, cargar sus dos secrets con --env d06_bridge. Ningún secreto aparece en TOML.

## 6. Orden de despliegue manual para Aldo

Esta sección documenta acciones humanas futuras. Codex ejecutó solo --dry-run.
Primero validar el host Python HTTPS y preparar Access, recursos y secretos.
D06 y D07 son independientes entre sí; ambos deben existir antes del frontal.

```powershell
# 1. Puente privado D06
npx.cmd wrangler deploy --config wrangler.staging.toml --env d06_bridge
# 2. Gateway privado D07 y migración de su Durable Object SQLite
npx.cmd wrangler deploy --config wrangler.staging.toml --env d07_storage
# 3. Frontal con bindings a ambos servicios
npx.cmd wrangler deploy --config wrangler.staging.toml --name fable-razona-staging
```

En la primera creación, los servicios pueden desplegarse sin secretos, permaneciendo
cerrados. Cargar sus secretos antes de probarlos o habilitar el flujo frontal.
Verificar en Bindings del frontal: D06_VERIFIER -> fable-razona-d06-staging y
D07_STORAGE -> fable-razona-d07-storage-staging. No sustituirlos por URLs del cliente.
Registrar versión, URL, SHA y hora UTC de cada despliegue. No disparar el workflow
antiguo staging-deploy.yml ni reutilizar Workers Builds de producción.

## 7. Contratos y emisión de atestaciones

D06 recibe POST https://d06.internal/verify mediante service binding y Bearer
D06_BRIDGE_TOKEN. El puente exige el contexto exacto y ejecuta el Python HTTPS.
Política: 4.3.2-rc.1; verifier_version: d06-1; policy_sha256:
`59e8c6ad3c771dcc3ee48737b78827435e300f3d752a0f8952d910f2a2dce647`.
Errores, redirects, timeout, contexto antiguo o salida no ligada producen denegación.

El emisor confiable debe autenticar al actor, validar el envelope y firmar el payload
con D06_SIGNING_KEY. El contrato incluye request_sha256, principal_sub, política,
verificador, issued_at, expires_at (vigencia máxima 60 s) y envelope. El verificador
vuelve a ejecutar FableGuard; una firma sobre un PASS no basta.
request_sha256 depende de método, URL completa, headers efectivos y bytes exactos;
solo se excluyen x-fable-verification y cf-access-jwt-assertion. No aproximarlo con
curl ni copiar el token de otra petición. El nonce de mediación se liga a la respuesta.
El harness local calcula el hash dentro de workerd; no se despliega ni es un emisor
remoto. Si falta un protocolo remoto que observe el contexto exacto y autentique
al humano, dejar el smoke positivo NOT_TESTED y conservar denegación.

D07 recibe POST https://d07-storage.internal/rpc con Bearer D07_STORAGE_TOKEN.
Métodos: read, write, receipt.read y receipt.create. CAS compara la revisión nativa
y valida la progresión lógica/identidad en transacción SQLite. El ledger permite
repetir el mismo recibo y rechaza reemplazarlo por otro distinto. El frontal firma
y comprueba los recibos, relee bytes y exige PASS_READBACK antes de informar éxito.
Una caída entre escritura y recibo puede repararse repitiendo la misma operación;
no modificar operation_id o contenido para ocultar una respuesta perdida.

## 8. Smokes remotos y evidencia

Primero comprobar denegaciones: sin Access, identidad ajena, sin atestación,
política obsoleta, puente/host caído, token interno incorrecto y timeout. No debe
haber mutaciones D07 cuando D06 falla. /healthz es una sonda mínima; Access puede
interceptarla y su respuesta no acredita el circuito completo.

Solo cuando el emisor remoto esté validado, obtener una atestación por petición:

1. Chat A: POST /api/d07/memory con el siguiente cuerpo sintético.
2. Exigir 200, recibo PASS_READBACK, actor_sub, identidad TEST, revisión lógica 1,
   revisión nativa no vacía y post_sha256=readback_sha256.
3. Reiniciar/reemplazar el runtime D07 sin borrar SQLite. Chat B: autenticar de
   nuevo y GET /api/d07/memory?case_id=FABLE-TEST-STAGING-2026&state_id=TEST-STAGING-STATE.
   Comparar contenido y recibo con Chat A; verificar bytes y hashes independientemente
   mediante acceso administrativo privado al proveedor. No exponer el gateway público.
4. Repetir exactamente la operación: mismo recibo. Mismo operation_id con contenido
   distinto: 409. Revisiones obsoletas: 409. Caso fuera de ACL: 403.
5. Verificar que una carrera CAS permite una sola escritura y que un recibo existente
   no puede reemplazarse. No usar expedientes reales para estas comprobaciones.

```json
{"case_id":"FABLE-TEST-STAGING-2026","state_id":"TEST-STAGING-STATE","operation_id":"TEST-STAGING-OPERATION-001","expected_revision":0,"expected_native_revision":null,"content":{"objective":"synthetic:continuidad staging"}}
```

Registrar SHA, versiones de los tres Workers, identidad sin tokens, referencias TEST,
revisiones, operation_id, recibo, bytes/hash independientes y timestamps UTC.
Ante fallos mantener cerrado el servicio y detener smokes positivos. Un rollback
humano debe considerar compatibilidad de claves, código y esquema SQLite; restaurar
solo código no revierte datos. No actuar sobre fable-razona de producción.

El resultado remoto permanece NOT_TESTED hasta obtener esa evidencia. La falta de
los dos Workers ya está resuelta; identidad, TLS, emisor y recursos remotos requieren
configuración y comprobación humana. Drive real continúa pendiente y no se acredita
mediante un Durable Object ni cambiando storage_kind.
