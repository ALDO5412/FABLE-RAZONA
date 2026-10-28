# Service Account para PREFLIGHT_ONLY de staging

Implementación preparada; validación real pendiente. PROMOTE=false,
RELEASE_STATUS=VALIDATION_PENDING y readyForCases=false permanecen vigentes.
No se creó una Service Account, clave, secreto, archivo o permiso de Drive.

## Alcance y compatibilidad

`GOOGLE_AUTH_MODE=oauth_user` es el modo predeterminado cuando la variable falta
o está vacía. Conserva exactamente el intercambio refresh, identidad del titular
y scopes permitidos actuales. No requiere Python ni clave de Service Account.

`GOOGLE_AUTH_MODE=service_account` activa exclusivamente el nuevo proveedor del
job `preflight`, bajo PREFLIGHT_ONLY, en integration/staging-deploy. No requiere
GOOGLE_REFRESH_TOKEN, GOOGLE_CLIENT_ID ni GOOGLE_CLIENT_SECRET, y nunca hace
fallback a OAuth tras un fallo. Access humano y Python D06 deben pasar primero.

Este cambio prepara autenticación y comprobación de lectura del preflight. No
migra el Worker, vault, recibos, operaciones de escritura o E2E a una identidad
de máquina. El job deploy y los entrypoints de producción no leen el feature flag
ni la clave SA. Un PASS de este preflight no habilita expedientes reales.

## Inventario OAuth previo y scopes exactos

| Punto | Uso actual | Scope / identidad |
|---|---|---|
| src/google-drive.js | Consentimiento, PKCE, código y refresh del vault; permanece intacto | Solicita openid, email, https://www.googleapis.com/auth/drive.file; cuenta humana autorizada |
| scripts/test-remote-e2e-drive.js | Intercambio refresh del runner de integración; permanece intacto | Exige drive.file; permite además openid/email/profile y userinfo.email/userinfo.profile; rechaza drive completo |
| scripts/preflight-staging.js | Selecciona el proveedor nuevo mediante staging-google-auth.js | OAuth predeterminado o Service Account explícita |
| .github/workflows/staging-deploy.yml | Inyecta credenciales del proveedor al step preflight | Nuevo secreto SA condicionado al feature flag; sin deploy en PREFLIGHT_ONLY |
| plugin-candidate/runtime | Sin InstalledAppFlow, authorized-user credentials ni google-auth-oauthlib | Sin cambios |

El scope único del proveedor SA es
`https://www.googleapis.com/auth/drive.readonly`.
No solicita openid/email, escritura, impersonación ni delegación de dominio.
Se usa lectura para comprobar un archivo existente compartido explícitamente;
no se presupone que drive.file autorice el acceso a archivos preexistentes de
un cliente nuevo. La ACL de Drive delimita lo visible a la cuenta SA.

## Configuración que falta fuera del código

1. En un proyecto de Google Cloud exclusivo de staging, habilitar Google Drive API
   y crear una cuenta con ID **fable-razona-staging**. Su email será
   `fable-razona-staging@<project-id-staging>.iam.gserviceaccount.com`.
   No usar cuentas/proyectos de producción. No conceder roles Owner/Editor de GCP,
   delegación de dominio ni suplantación del usuario. El acceso a Drive lo otorgan
   los permisos de sus archivos; no existe un rol GCP Drive Viewer que los sustituya.
2. Fuera de este agente, crear/descargar la clave JSON de esa cuenta. Conservar
   todo el JSON original, incluidos type, project_id, client_email, private_key y
   token_uri. No codificarlo en base64 ni pegarlo en chat, código, inputs o logs.
3. En ALDO5412/FABLE-RAZONA → Settings → Secrets and variables → Actions,
   crear el **repository secret GOOGLE_SERVICE_ACCOUNT_KEY** con el JSON completo.
   El agente no ejecutó esta escritura. La conexión usada para hacerlo deberá
   tener el permiso de repositorio Secrets: write, actualmente no disponible aquí.
4. Preparar un archivo sintético existente, por ejemplo un Google Doc llamado
   **FABLE-RAZONA-STAGING-SERVICE-ACCOUNT-PREFLIGHT**, dentro de una carpeta
   exclusiva **FABLE-RAZONA-STAGING-TEST**. No usar STATE MASTER ni otros maestros.
   Compartir el archivo y, si se comprueba la carpeta, esa carpeta con el email
   exacto de la SA, como **Lector/Viewer**. El archivo debe ser hijo directo de la
   carpeta si se configura su ID. No compartir unidades/carpetas de producción,
   expedientes ni datos reservados. Este código no descubre ni comparte recursos.
5. Crear las siguientes **repository variables de Actions**:

| Variable | Valor |
|---|---|
| GOOGLE_AUTH_MODE | service_account |
| GOOGLE_SERVICE_ACCOUNT_EMAIL | Email exacto de la SA creada; obligatorio y cotejado con el JSON |
| GOOGLE_SERVICE_ACCOUNT_TEST_FILE_ID | ID del archivo sintético compartido; obligatorio |
| GOOGLE_SERVICE_ACCOUNT_TEST_FOLDER_ID | ID de su carpeta padre compartida; opcional, recomendado |

Estas son configuraciones, no modificaciones de código. El secret y las variables
son de repositorio porque el workflow actual no usa un GitHub Environment llamado
staging. Se consumen solo en el job staging preflight. No reutilizar un secreto
de producción. Con el archivo compartido, la clave y estas variables correctas,
no hace falta otro cambio de código para ejecutar el preflight SA.

## Ejecución posterior a la configuración

No se lanzó esta ejecución durante la implementación, por no existir aún la clave.

```sh
gh workflow run staging-deploy.yml --repo ALDO5412/FABLE-RAZONA \
  --ref integration/staging-deploy \
  -f preflight_only=true -f diagnostics_only=false \
  -f maintenance=PREFLIGHT_ONLY -f bootstrap_drive_vault=false \
  -f rotate_receipt_key=false -f run_d1=false -f run_recovery=false
```

El job instala Python 3.12 y dependencias fijadas por versión/hash únicamente si
la variable vale service_account. Una clave ausente no provoca fallback. El
helper usa `google.oauth2.service_account.Credentials.from_service_account_info`
con el scope fijo, refresca contra https://oauth2.googleapis.com/token y hace
GET de metadatos del archivo y carpeta configurados, sin descargar contenido ni
escribir. Solo la identidad SA fijada y recursos coincidentes pueden pasar.

El recibo saneado staging-preflight.json registra run/attempt/SHA, modo y estados
Access/Python/Google. Deploy y diagnose deben quedar SKIPPED. PROMOTE=false,
VALIDATION_PENDING y readyForCases=false se mantienen incluso si Google pasa.
También se conservan worker_service_binding y drive_e2e NOT_TESTED.

## Claves, archivos y protección de errores

La clave se entrega al subproceso Python por stdin, nunca por argv o logs, sin
crear archivos de clave. El proceso hijo no hereda credenciales OAuth, JWT Access,
D06, D07 o Cloudflare. Mantiene proxy y CA del entorno; TLS no se desactiva.
Se permiten solo token_uri/universe de Google; no hay ADC, hosts arbitrarios,
scopes configurables o campos subject para delegación. El SDK valida la clave.
Los errores del SDK y cuerpos HTTP no se reflejan en reportes; salen códigos fijos.

Para una ejecución local que ya disponga de una clave por canal seguro existe
GOOGLE_SERVICE_ACCOUNT_KEY_FILE como alternativa explícita a KEY; requiere un
archivo regular propio con permisos 0600, y se carga una vez para from_info.
No se pueden proporcionar KEY y KEY_FILE simultáneamente. No se usa implícitamente
GOOGLE_APPLICATION_CREDENTIALS. El workflow estándar usa exclusivamente KEY.

Errores de configuración/falta de clave fallan antes de la red; 401/403/404 de Drive
no pasan. Para un 403 comprobar Drive API habilitada y permisos del fixture; no
ampliar scopes ni compartir datos de producción para resolverlo. Claves antiguas,
identidad incorrecta, folder mismatch o SDK ausente mantienen el fallo explícito.

## Pruebas y reversión

CI instala scripts/requirements-service-account.txt con --require-hashes y ejecuta
tests/python/test_staging_service_account.py sin credenciales reales. Los tests
ejercitan el constructor y refresh reales del SDK con firmante/HTTP simulados;
no crean claves ni acceden a Google. También hay pruebas Node de selección,
compatibilidad OAuth, bloqueo tras Access/Python fallido, canal stdin y saneamiento.
Las dependencias fijadas son para CPython 3.12/Linux x86_64 del runner Ubuntu.

Para volver al comportamiento previo basta quitar GOOGLE_AUTH_MODE o fijarlo a
oauth_user. Conservar los secretos OAuth existentes. Revertir el flag no renueva
un refresh token rechazado y no transforma un fallo de OAuth en PASS.

Resultado de autenticación real SA: NOT_TESTED hasta completar configuración y
ejecutar el comando. Código preparado y probado; integración/release sin certificar.
