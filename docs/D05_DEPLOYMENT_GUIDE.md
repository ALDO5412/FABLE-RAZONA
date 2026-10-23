# D05 — Guía de preparación y despliegue staging para Aldo

Fecha: 2026-10-23. Destinatario: Aldo Enrique Flores Puentes.
Rama: `integration/staging-deploy`. No fusionar en main.

## 1. Qué está integrado y qué falta

Se integraron, en orden y sin conflictos, los HEAD publicados:

| Fase | Rama | SHA incorporado |
|---|---|---|
| 0 | fix/cf-build-9f1e2efb | e0285302a5e88f9b7539c268a03090a6d99240c6 |
| 1 | fix/d06-mediation | 8213e05124b919a20b612bc0456dd076fab832d7 |
| 2 | fix/d07-memory-adapter | a8cd41c7190840930333f84d27f1b950cc6c6467 |

Ambas fusiones fueron fast-forward porque cada rama ya contenía la anterior.
La configuración staging usa `src/d07-worker.ts`: rutas nuevas -> Access ->
D06 -> D07; rutas anteriores -> Worker existente, que también exige D06.
`wrangler.toml` y su bloque previews de FASE 0 se conservan sin cambios.

Estado: INTEGRATION_LOCAL=PASS. STAGING_DEPLOYMENT_READY=BLOCKED_DEPENDENCIES.
El agente no desplegó ni comprobó recursos remotos. Los IDs siguientes proceden
del repositorio; Aldo debe verificar su existencia y pertenencia en Cloudflare.

Antes de un despliegue funcional deben resolverse estos bloqueadores:

1. D06: el repositorio contiene el verificador Python y un adaptador HTTP de
   loopback, pero no un Worker puente desplegable que lo enlace de forma privada.
2. D06: tampoco existe un emisor/harness de recibos para las peticiones reales
   que atraviesan Cloudflare. El token debe estar ligado al hash exacto que
   calcula el Worker, incluidos headers de plataforma, sujeto y política. Un
   hash calculado aproximando headers desde curl no cumple el contrato. Este
   protocolo de emisión debe implementarse y probarse antes del smoke positivo.
3. D07: el gateway de archivos de tests usa Node/fs y no es un servicio Cloudflare.
   El transporte existe, pero falta un gateway durable desplegable. El adaptador
   actual exige `LOCAL_SYNTHETIC` y namespaces TEST; rechaza un proveedor marcado
   `GOOGLE_DRIVE`. Las credenciales solas no lo convierten en un proveedor Drive.
4. Drive real: faltan proveedor, identidad real de archivo/snapshot, concurrencia
   nativa y pruebas de permisos/readback remotos. Su implementación supone trabajo
   de negocio adicional, fuera de esta integración. No falsear `storage_kind` ni
   presentar un ID lógico TEST como un file_id remoto acreditado.

Los pasos de despliegue de esta guía son para Aldo y están condicionados a esos
prerrequisitos. No sustituir los servicios por un mock que devuelva PASS.
No se declara D05 remoto ni D07 contra Drive acreditados por las pruebas locales.

## 2. Preparar el checkout y comprobar el aislamiento

En PowerShell de la máquina de administración, con Git y Node/Python instalados:

```powershell
git fetch origin
git switch integration/staging-deploy
git pull --ff-only origin integration/staging-deploy
git status --short
git rev-parse HEAD
npm.cmd ci --no-audit --no-fund
npm.cmd run check
npm.cmd test
npx.cmd wrangler deploy --config wrangler.staging.toml --dry-run
```

Registrar el SHA obtenido y exigir checkout limpio. En Windows, definir
`D06_PYTHON` con la ruta real de Python si `python` no está disponible.
En el sandbox se usaron `PYTHONDONTWRITEBYTECODE=1`, loopback habilitado,
`XDG_CONFIG_HOME` dentro de work/ y `WRANGLER_SEND_METRICS=false`.

La suite de esta integración pasa 72/72. Incluye el entrypoint leído de la
configuración staging, JWT firmado, bloqueo por D06 ausente/caído/política antigua,
continuidad D07 y rutas anteriores. Los servicios externos y JWKS son fixtures.
`--dry-run` compila y muestra bindings; no acredita que esos servicios existan.

No usar `npm run deploy`, `npx wrangler deploy` sin config, ni `--env staging` en
esta rama: staging usa un archivo separado, no una sección env.staging del archivo
principal. La variante correcta siempre incluye `--config wrangler.staging.toml`.

## 3. Verificar cuenta, Worker, KV y D1 en Cloudflare

1. Aldo inicia sesión en Cloudflare y selecciona la cuenta del proyecto:
   `3543787b81dd7a1931a127706f3b1848`. Confirmar mediante `npx.cmd wrangler whoami`.
   La autenticación CLI pertenece al administrador; no enviar tokens por chat.
2. En Workers & Pages, verificar/crear exclusivamente el Worker staging y los
   servicios privados indicados en la tabla. No copiar secretos de producción.
3. En KV y D1, contrastar los recursos staging con estos valores configurados:

| Binding/recurso | Valor de staging que Aldo debe verificar |
|---|---|
| Worker frontal | fable-razona-staging |
| main | src/d07-worker.ts |
| FABLE_AUTH_KV | bb0e86b3f1044f049c3adf2bf158de5e |
| FABLE_DB | fable-razona-staging-db |
| database_id | 879cea9f-e821-4128-a248-e40ca24512e6 |
| D06_VERIFIER, service binding | fable-razona-d06-staging |
| D07_STORAGE, service binding | fable-razona-d07-storage-staging |

Si falta un recurso o sus IDs no coinciden, detener el despliegue y reconciliar
la configuración staging. No sustituirlos por los IDs de wrangler.toml.
KV/D1 son heredados para las rutas existentes; D07 usa su gateway, no D1/KV como
almacén canónico alternativo. D07 no requiere ejecutar migraciones D1.
`ENABLE_SYNTHETIC_TESTS=false` conserva deshabilitada la ruta antigua de pruebas D1.

## 4. Configurar Access solo para staging

1. Obtener el hostname real del Worker staging en Cloudflare. No suponer que la
   URL de producción o un preview pertenece a esta aplicación.
2. En Cloudflare One / Access, crear o verificar una aplicación independiente
   para ese Worker/hostname. Política Allow únicamente para aldofloresp@gmail.com,
   sin reglas Bypass ni Allow general. No modificar la aplicación de producción.
3. Confirmar el emisor y el AUD staging, actualmente configurados como:
   `ACCESS_TEAM_DOMAIN=odd-hat-efa1.cloudflareaccess.com` y
   `ACCESS_AUD=2fa6ba23fcf7a22cede5d167e5b1f474c0ced3d9bee57589723da2b6b803a521`.
   Si Cloudflare devuelve otros identificadores, actualizar solo staging y repetir
   sus comprobaciones. No usar el AUD de producción para hacer pasar una prueba.
4. Cubrir los hostnames/rutas alternativos de staging o deshabilitarlos. El Worker
   verifica además firma RS256, emisor, audiencia, sub, email y exp.

Una sesión/ticket de máquina sin el sub/email de usuario exigidos por este Worker
no equivale automáticamente a la identidad de Aldo.

## 5. Variables y secrets: dónde va cada uno

En Workers & Pages -> fable-razona-staging -> Settings -> Variables and Secrets:

| Nombre | Tipo/ubicación | Acción |
|---|---|---|
| ACCESS_TEAM_DOMAIN | var frontal | Valor staging verificado del paso 4 |
| ACCESS_AUD | var frontal | AUD exclusivo staging |
| ENABLE_SYNTHETIC_TESTS | var frontal | false |
| D07_CASE_ACL | JSON del host; puede guardarse como secret frontal | Asignación explícita caso/estado/archivo/principals |
| D07_RECEIPT_KEY | secret frontal | Clave nueva y exclusiva staging, mínimo 32 bytes UTF-8 |
| D06_SIGNING_KEY | secret del host Python/emisor, no frontal | Clave nueva, mínimo 32 bytes, nunca compartida con clientes |
| D06_REVIEWER_KEY | secret del host Python, no frontal | Clave independiente para aprobaciones/revisión |
| Credenciales de Drive | solo futuro gateway privado | No configurarlas hasta implementar y validar ese proveedor |
| DEEPSEEK_API_KEY | no requerido | No configurar: DeepSeek sigue deshabilitado |

D07_CASE_ACL de ejemplo, SOLO para fixtures; reemplazar el sub con el claim sub
de una identidad Access efectivamente verificada, no con el email:

```json
[{"case_id":"FABLE-TEST-STAGING-2026","state_id":"TEST-STAGING-STATE","file_id":"TEST-STAGING-FILE","principals":["<SUB_ACCESS_VERIFICADO_DE_ALDO>"]}]
```

Cada file_id lógico TEST debe corresponder a una sola pareja caso/estado en el
gateway sintético. No reemplazarlo por un ID de Drive real: esa migración no está
implementada. ACL ausente/vacía deniega acceso; una clave ausente bloquea memoria.
Guardar las claves en el gestor de secretos y cargarlas interactivamente, sin
ponerlas como argumentos, en el historial, en .env versionados ni en GitHub:

```powershell
npx.cmd wrangler secret put D07_CASE_ACL --config wrangler.staging.toml
npx.cmd wrangler secret put D07_RECEIPT_KEY --config wrangler.staging.toml
```

Ejecutar estos comandos solo después de crear/verificar el Worker staging. Se
solicita el valor en la consola. No reutilizar las claves públicas de los tests.
Rotar D07_RECEIPT_KEY invalida los recibos anteriores: planificar una migración
de fixtures en vez de eliminar la comprobación de firma.

GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET del puente OAuth antiguo no son requisitos
del transporte D07. Ese módulo fija el origen/callback de producción y devuelve
WRONG_ORIGIN desde staging: no iniciar allí ese OAuth ni reutilizar el cliente de
producción. Un flujo OAuth staging requiere una futura adaptación autorizada.

## 6. Preparar y vincular los servicios privados

En fable-razona-staging -> Bindings -> Add binding -> Service binding, verificar:

- D06_VERIFIER -> fable-razona-d06-staging.
- D07_STORAGE -> fable-razona-d07-storage-staging.

Las mismas asociaciones están declaradas en wrangler.staging.toml, para que el
despliegue sea reproducible. No son URLs HTTP elegibles por el usuario.
Los servicios deben existir en la cuenta antes del deploy frontal; no interpretar
una compilación local exitosa como prueba de existencia.

Contrato D06: fetch recibe POST /verify en https://d06.internal; ejecutar
FableGuard en el host Python con policy_version 4.3.2-rc.1, policy_sha256
59e8c6ad3c771dcc3ee48737b78827435e300f3d752a0f8952d910f2a2dce647 y
verifier_version d06-1. Respuesta 200/PASS solo tras validación, reproduciendo
request_sha256, principal_sub, nonce y política exactos. Errores -> denegación;
plazo total del frontal: 2000 ms. El puente privado y el emisor siguen pendientes.
El módulo Python `--serve` escucha solo en loopback y no crea ese service binding.

Contrato D07: fetch POST /rpc en https://d07-storage.internal, con métodos read,
write, receipt.read y receipt.create. Exige compare-and-swap atómico, ledger de
recibos durable, identidad/revisión nativas del proveedor y readback posterior.
Una lectura seguida de una escritura sin control condicional no cumple el contrato.
El gateway de tests en tests/fixtures no debe desplegarse como servicio de Drive.
El proveedor remoto y la transición explícita de LOCAL_SYNTHETIC a Drive quedan
pendientes. Ver D07_IMPLEMENTATION.md para los campos del protocolo.

## 7. Despliegue manual, solo tras satisfacer los bloqueadores

Aldo confirma: SHA registrado, 72/72 locales, Access staging cerrado, recursos
aislados, secrets staging cargados, servicios privados implementados y validados,
y emisor de atestaciones real probado. Si falta algo, detenerse sin desplegar.

Con esas condiciones satisfechas, el comando de Aldo es:

```powershell
npx.cmd wrangler deploy --config wrangler.staging.toml --name fable-razona-staging
```

Registrar URL, versión/despliegue y hora UTC que devuelva Cloudflare; comprobar el
nombre fable-razona-staging en el dashboard. Este comando NO fue ejecutado por Codex.
El workflow antiguo staging-deploy.yml está restringido a fix/auditoria-p0 y no
es el mecanismo habilitado de esta rama. No se disparó ningún workflow.
Si se usa Workers Builds en el futuro, su configuración debe seleccionar staging
y este archivo; no reutilizar el comando default que carga wrangler.toml.

## 8. Comprobar el ciclo real y registrar evidencia

Primero denegaciones. En la URL staging verificada:

1. Sin sesión: Access debe negar o pedir login. Puede devolver redirect, 401 o
   403 antes del Worker; eso no sustituye una prueba del handler. /healthz devuelve
   {ok:true} si llega al Worker, aunque Access puede interceptarlo también.
2. Con sesión válida de Aldo, pero sin x-fable-verification: GET y POST protegidos
   deben devolver 403 D06_VERIFICATION_DENIED; el gateway no debe recibir escrituras.
3. Con una atestación real, probar política obsoleta y caída/timeout controlado
   exclusivamente del servicio staging: 403 y ningún efecto D07. Restaurarlo.

Smokes positivos SOLO después de implementar el emisor y gateway reales:

1. Chat A: el harness del host autentica a Aldo y obtiene una atestación D06 válida
   para la petición exacta. Cada petición requiere su propia atestación: un token
   POST no sirve para un GET diferente. No imprimir JWT ni tokens en los logs.
2. Enviar POST /api/d07/memory con los campos:

```json
{"case_id":"FABLE-TEST-STAGING-2026","state_id":"TEST-STAGING-STATE","operation_id":"TEST-STAGING-OPERATION-001","expected_revision":0,"expected_native_revision":null,"content":{"objective":"synthetic:continuidad staging"}}
```

3. Exigir 200 y recibo con PASS_READBACK, actor_sub verificado, operation_id,
   file_id, case_id/state_id, revisión lógica 1, revisión nativa no vacía,
   post_sha256=readback_sha256 y timestamps de guardado/lectura posterior.
   Releer el mismo objeto en el proveedor real y calcular el hash del snapshot
   definido por el contrato. No inventar hashes de un Google Doc nativo.
4. Chat B: cerrar la sesión del cliente de prueba y abrir otra conversación/cliente;
   autenticarse de nuevo. Solo se necesita la referencia caso/estado, no recordar
   el contenido ni el recibo de Chat A. Obtener una atestación nueva y ejecutar
   GET /api/d07/memory?case_id=FABLE-TEST-STAGING-2026&state_id=TEST-STAGING-STATE.
   Comparar contenido, recibo durable y readback.sha256 con los bytes del proveedor.
5. Repetir desde un caso no incluido en la ACL: 403 CASE_ACCESS_DENIED tras D06.
   Una identidad ajena a la política Access debe rechazarse incluso antes.
6. Repetir la operación de Chat A sin cambios: mismo recibo y ninguna segunda
   mutación. Cambiar el contenido manteniendo operation_id: conflicto.
7. Enviar una actualización con revisión nativa/lógica obsoletas: 409. Corromper
   únicamente un fixture sintético mediante el mecanismo administrativo del
   proveedor de pruebas y comprobar 409/readback fallido, sin entregar contenido.

En el estado actual, no se puede ejecutar honestamente ese smoke positivo remoto
solo completando secrets. Su resultado queda NOT_TESTED, no PASS.
El alcance comprobado es el ciclo equivalente local, incluyendo reinicio completo
del Worker/gateway y verificación independiente del hash.

Registrar SHA, versión Worker, identidad sin tokens, caso/estado TEST, revisiones,
operation_id, recibo, bytes/snapshot sintéticos, hashes calculados, resultados
negativos y timestamps UTC. No incluir claves ni expedientes. Si algo falla,
detener los smokes positivos y mantener el servicio cerrado. Si hubo despliegue,
usar Deployments del Worker staging para restaurar una versión conocida compatible
con sus claves/almacenamiento. No actuar sobre fable-razona de producción.

## Referencias consultadas

- [Configuración Wrangler y service bindings](https://developers.cloudflare.com/workers/wrangler/configuration/).
- [Secrets por Worker](https://developers.cloudflare.com/workers/configuration/secrets/).
- [Access para Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/).
- [Token de aplicación Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/application-token/).

Las referencias describen la plataforma. Los contratos y límites anteriores se
verificaron contra el código de esta rama y Wrangler 4.151.3; la documentación
externa no acredita la configuración remota de la cuenta.
