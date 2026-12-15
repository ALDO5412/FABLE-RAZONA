# D06 — Mediación obligatoria fail-closed

## Alcance y decisión
Base: `fix/cf-build-9f1e2efb`, commit `e0285302a5e88f9b7539c268a03090a6d99240c6`.
Implementación en `fix/d06-mediation`. Sin deploy, cambios de Cloudflare ni expedientes reales.
El diseño de SECURITY_VALIDATION.md exige un servicio de mediación; no existía
un transporte Python en el Worker. Se conserva FableGuard y se añade un adaptador
interno, sin reimplementar sus validaciones en JavaScript.

## Ruta obligatoria
`src/index.ts`: Access RS256 -> `mediate()` -> handlers existentes.
Todas las rutas protegidas, también lecturas y OAuth, requieren
`x-fable-verification`. Solo GET /healthz permanece público y sin efectos.
JWT ausente/inválido conserva 401; identidad válida sin verificación recibe 403.
No hay fallback, bandera de bypass ni URL de verificador elegible por el cliente.
Los handlers exportados se prueban aisladamente pero no son entrypoints desplegables;
el entrypoint configurado es src/index.ts y el adaptador de dashboard delega en él.

El host proporciona `D06_VERIFIER` (service binding con fetch) hacia POST /verify.
Si falta el binding, se bloquea. La solicitud incluye token, hash de petición,
sub autenticado, nonce, versión de política, SHA-256 de policy.json y versión d06-1.
El hash liga método, URL completa, headers y bytes del cuerpo (máximo 1 MiB).
Se excluyen únicamente el JWT de Access y el propio recibo; el sub queda ligado aparte.
El cuerpo original se conserva para el handler.

Solo una respuesta HTTP 200 con status PASS y coincidencia exacta de todos esos
campos permite continuar. Política/verificador antiguos, errores, redirects,
JSON inválido, respuesta mayor de 8 KiB, caída o timeout total de 2000 ms producen
403 D06_VERIFICATION_DENIED. El plazo incluye lectura del cuerpo de la respuesta.
Ningún efecto de los handlers se inicia antes de esa decisión.

## Adaptador Python y frontera de confianza
`plugin-candidate/runtime/fable_runtime/mediation.py` ejecuta
FableGuard.validate_output en cada solicitud. Token: JSON con payload y signature
HMAC-SHA256 sobre canonical(payload), usando la función existente del runtime.
El payload contiene request_sha256, principal_sub, policy_version, policy_sha256,
verifier_version, issued_at, expires_at y envelope. Vigencia máxima: 60 segundos.
No se acepta un PASS aportado por el cliente sin ejecutar FableGuard.
El firmante es un host de confianza que debe construir y vincular el envelope
con la operación; no se proporciona endpoint público para emitir recibos.
La clave de firma (mínimo 32 bytes) y la clave independiente de revisión son
secretos exclusivos del host, nunca headers de cliente ni archivos del repositorio.
No se envía una copia adicional del cuerpo a un proveedor externo.

Uso local: desde plugin-candidate/runtime ejecutar
`python -m fable_runtime.mediation` (JSON stdin/stdout), o añadir `--serve`
para HTTP en 127.0.0.1:8788/verify. Variables del host: D06_SIGNING_KEY,
D06_REVIEWER_KEY y, opcionalmente, D06_PORT. La fachada HTTP no registra payloads.
El enlace autenticado y privado desde Cloudflare hasta este host requiere
configuración posterior; no se ha provisionado ni desplegado en esta fase.
Sin ese enlace las rutas protegidas quedan denegadas, incluidas las pantallas OAuth.

La política vigente se fija en el código del Worker por versión y hash exacto
del archivo existente. Una actualización exige actualizar ambos lados;
una discrepancia bloquea. La política no proviene del cuerpo de la petición.
FableGuard sigue exigiendo aprobación independiente para acciones críticas y
verificador de persistencia para salidas finales. El CLI/HTTP no configura este
último: salidas finales permanecen bloqueadas, sin sustituirlo por un booleano.
No se implementa almacenamiento antirreplay global: durante la vigencia solo se
autoriza la misma petición y principal; se mantienen los controles de revisión,
CSRF e idempotencia de los handlers. No se habilitan operaciones de expedientes.

En Windows el módulo Python permite importar el verificador sin fcntl;
StateStore rechaza escrituras con CONCURRENCY si no dispone de bloqueo POSIX.
No se simula ni debilita la exclusión mutua.

## Pruebas y límites
Framework existente: node:test, workerd/Miniflare y Python real mediante subprocess.
`tests/d06-mediation.test.mjs` cubre token ausente, configuración ausente, política
obsoleta, caída, timeout de transporte/cuerpo, respuesta inválida y manipulación
de identidad/hash/nonce. Ejecuta el adaptador Python, un envelope permitido y
firmas inválidas, vencimiento, política antigua y envelope inválido.
`tests/auth-signed-runtime.test.mjs` usa JWT firmado y Worker completo: sin token,
política obsoleta o servicio caído -> 403 y cero filas de auditoría; con respuesta
válida del servicio sintético -> escritura y actor del JWT conservados.
No acredita identidad, servicios ni almacenamiento remotos.

Se corrigió únicamente el fixture de las pruebas OAuth: KV efímero de Miniflare
en Windows devolvía `KV PUT failed: 500 Internal Server Error`; ahora usa un
directorio temporal explícito bajo .test-build, eliminado al finalizar.
No cambió el código OAuth ni la configuración de FASE 0.

Verificación: npm ci; npm run check; npm test; wrangler deploy --dry-run.
Para Python en Windows: definir D06_PYTHON con la ruta del intérprete disponible.
Para Wrangler en sandbox: XDG_CONFIG_HOME apunta a work/wrangler-config y
WRANGLER_SEND_METRICS=false; no se necesitan credenciales ni despliegue.
Salida literal conservada en docs/evidence/D06_TEST_RUN.txt y D06_DRY_RUN.txt.
La aceptación de esta fase se limita a código y pruebas locales. No acredita
FASE 1 desplegada, producción habilitada, integración Drive E2E ni promoción
canónica del plugin. RELEASE_STATUS=VALIDATION_PENDING.
