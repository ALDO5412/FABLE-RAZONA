# Ejecutar staging desde GitHub, sin clonar ni usar terminal local

2026-10-26. Solo TEST. Preparación de despliegue y pruebas; no dictamen APTO.

## 1. Requisito previo: Python en Render

Completa [GUIA_DESPLIEGUE_PYTHON_RENDER.md](GUIA_DESPLIEGUE_PYTHON_RENDER.md), verifica **Live** y **/healthz**, y guarda la URL HTTPS /verify en GitHub. El Bridge es JavaScript; no contiene ni despliega automáticamente el host Python. Actions comprobará que Render ejecuta d06-2 y comparte las claves correctas antes de tocar Cloudflare.

No necesitas cuenta, CLI o túnel en el computador local. La cuenta Render y el consentimiento Google sí requieren acciones humanas en sus sitios web.

## 2. Nombres exactos de secretos GitHub

Ruta: **Repository → Settings → Secrets and variables → Actions → Secrets → New repository secret**.

Con el nuevo host Render son **11 nombres**, no 8–10. D07_CASE_ACL y D07_GOOGLE_ACCESS_SUB se generan a partir del Doc TEST y del JWT humano verificado, y se instalan como secretos del frontal. No debes inventarlos ni introducirlos a mano en GitHub.

| Nombre exacto | Valor TEST que debes guardar | Destino |
|---|---|---|
| CLOUDFLARE_API_TOKEN | Token API temporal real, limitado a la cuenta TEST, con despliegue Workers y operaciones D1/KV necesarias | Solo runner Actions |
| D06_BRIDGE_TOKEN | Clave aleatoria propia de 64 hex, diferente de las otras | Frontal + Bridge |
| D06_TRANSPORT_TOKEN | Clave aleatoria de 64 hex, **idéntica a Render** | Bridge como PYTHON_VERIFIER_TOKEN + Render |
| D06_SIGNING_KEY | Otra clave de 64 hex, **idéntica a Render** | Emisor Actions + Render; nunca Workers |
| D07_STORAGE_TOKEN | Otra clave de 64 hex | Frontal + D07 Storage |
| D07_RECEIPT_KEY | Otra clave de 64 hex; conservarla para verificar los recibos de ese piloto | Frontal + comprobación Actions |
| GOOGLE_CLIENT_ID | ID real del cliente OAuth web exclusivo de staging, acabado normalmente en .apps.googleusercontent.com | Frontal + runner |
| GOOGLE_CLIENT_SECRET | Secreto real de ese mismo cliente OAuth | Frontal/vault + runner |
| GOOGLE_REFRESH_TOKEN | Refresh token real obtenido con ese cliente y consentimiento de Aldo, permisos mínimos | Solo runner; si autorizas bootstrap se guarda cifrado en KV |
| STAGING_ACCESS_JWT | JWT humano vigente de Aldo para la aplicación Access de staging, con al menos 20 minutos de vigencia al preflight | Solo runner; no es token de máquina |
| PYTHON_VERIFIER_URL | URL real de Render, por ejemplo https://TU-SERVICIO.onrender.com/verify | Bridge + runner |

Los tres nombres nuevos para enlazar host y E2E, si conservas los ocho anteriores, son **PYTHON_VERIFIER_URL, STAGING_ACCESS_JWT y GOOGLE_REFRESH_TOKEN**. Si todavía faltan otros de la tabla, también debes crearlos. **No se requiere un secreto GitHub adicional PYTHON_VERIFIER_TOKEN**: se deriva del D06_TRANSPORT_TOKEN existente.

No podemos conocer ni recuperar valores guardados previamente en GitHub Secrets. Usa el mismo juego privado conservado o actualiza ambos lados. No pegues marcadores como [PEGA AQUÍ EL TOKEN], claves públicas de tests ni URLs de ejemplo: los preflight los rechazarán o no autenticarán.

El token Cloudflare debe cubrir la cuenta 3543787b81dd7a1931a127706f3b1848. El código fija D1/KV staging y los nombres de los tres Workers. D13 requiere crear/importar clones de D1 y crear/escribir un namespace KV nuevo. Un token solo Workers Edit no cubre esos ensayos. Revoca la credencial administrativa al terminar; borrar el secreto GitHub no revoca el token en Cloudflare.

## 3. Obtener el refresh token Google desde la web

Si ya tienes un token válido de este cliente staging y alcance mínimo, úsalo. No se puede leer el refresh token descifrado desde la interfaz del Worker ni desde GitHub.

Si necesitas otorgar un consentimiento nuevo:
1. En Google Cloud, abre el proyecto de staging y habilita **Google Drive API** y **Google Docs API**.
2. En **Google Auth Platform / APIs & Services → Credentials**, abre el cliente web de staging.
3. Conserva el callback https://fable-razona-staging.aldofloresp.workers.dev/oauth/google/callback. Para el flujo administrativo siguiente, añade también https://developers.google.com/oauthplayground a Authorized redirect URIs.
4. Abre [OAuth Playground de Google](https://developers.google.com/oauthplayground/).
5. Engranaje → **Use your own OAuth credentials**; pega el ID y secreto de **tu cliente staging**. Configura **Server-side**, **Offline** y consentimiento.
6. En **Input your own scopes** introduce: `openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/drive.file`.
7. Pulsa **Authorize APIs** y entra únicamente como aldofloresp@gmail.com.
8. En **Step 2 → Exchange authorization code for tokens**, copia el campo **Refresh token**.
9. Guárdalo directamente en el secreto GitHub GOOGLE_REFRESH_TOKEN. No lo pegues en chat, issues o logs.

Playground documenta este flujo y el uso de credenciales propias. [Fuente oficial](https://developers.google.com/oauthplayground/). En modo Google Testing, los refresh tokens con Drive pueden caducar a los siete días; una caducidad exige reautorizar, no omitir identidad o scope. [Política OAuth de Google](https://developers.google.com/identity/protocols/oauth2).

El script renueva el token y verifica cuenta, email verificado, sub Google y alcance antes de crear documentos. Solo crea un Doc TEST nuevo del cliente autorizado. No abre maestros ni archivos ajenos por ampliar permisos.

## 4. Obtener una sesión humana Access, sin terminal

1. Abre la URL de staging y autentícate con Aldo. Si después ves 403 D06_VERIFICATION_DENIED, Access puede haber terminado correctamente; D06 sigue protegido.
2. Abre las herramientas del navegador: **F12 → Application / Storage → Cookies**.
3. Selecciona **el hostname de staging**, no el dominio global del login.
4. Copia el valor de **CF_Authorization** de esa aplicación. Debe ser el JWT de la sesión humana.
5. Guárdalo directamente como **STAGING_ACCESS_JWT** en GitHub.
6. Hazlo inmediatamente antes de ejecutar el workflow. El script verifica criptográficamente firma, issuer, AUD, email, sub y expiración; exige 20 minutos de vigencia en el preflight.

No sirve D06_SIGNING_KEY, el token API Cloudflare, un Service Token de Access ni un JWT de otra aplicación. El script no obtiene una nueva sesión humana por sí mismo. Después de su uso, elimina el secreto o sustitúyelo con una sesión nueva cuando vuelvas a ejecutar.

La configuración de Access de staging debe coincidir con TEAM/AUD declarados en wrangler.staging.toml; ante discrepancia, reconciliar la configuración, no debilitar la validación.

## 5. Habilitar el botón Run workflow si falta

El archivo .github/workflows/staging-deploy.yml no estaba presente en main al prepararse esta entrega. GitHub exige que el workflow manual esté registrado en la rama predeterminada para mostrar el botón. [Documentación oficial](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

Sin terminal:
1. Abre en GitHub el YAML de esta entrega en integration/staging-deploy y copia su contenido.
2. Cambia únicamente el selector de rama a **main**.
3. **Add file → Create new file** y nombre **.github/workflows/staging-deploy.yml**.
4. Pega el YAML y pulsa **Commit changes**; si main está protegida, propone el cambio en una rama y abre/integra ese PR.
5. Ese cambio es solo el registro del workflow: **no fusiones todo integration/staging-deploy en main para obtener el botón**.
6. El job tiene una guarda: únicamente ejecuta el despliegue al elegir integration/staging-deploy.

Esta tarea publica código en integración; no modifica main ni ejecuta Actions. Si ya existe el botón por un registro anterior del workflow, utiliza directamente el paso siguiente.

## 6. Ejecutar desde Actions

1. Pausa realmente los clientes/escritores de staging. No basta escribir una confirmación si siguen activos.
2. **GitHub → Actions → Staging Deploy → Run workflow**.
3. En **Use workflow from / Branch**, elige **integration/staging-deploy**.
4. Introduce **maintenance = STAGING_ONLY**.
5. Primera inicialización con claves nuevas: selecciona **rotate_receipt_key = true** y escribe **receipt_plan = D07_RECEIPTS_PLAN_CONFIRMED**. El flujo usa un Doc TEST nuevo y no elimina los anteriores; conserva las claves/recibos históricos en tu gestor. Si conservas la clave ya instalada, puedes dejar false; debe coincidir con el secreto GitHub.
6. Primera inicialización del vault, o reconexión OAuth controlada: selecciona **bootstrap_drive_vault = true**. Eso autoriza sustituir solo google-connection cifrado en KV staging; no modifica maestros. Si conservas una conexión válida vinculada al mismo sub, deja false.
7. **run_d1 = true** para D01/D02.
8. **run_recovery = true** solo si autorizas D13 en clones y la pausa es efectiva; false deja ese ensayo sin ejecutar.
9. Pulsa **Run workflow** y abre la ejecución.

Orden automático:
- npm ci, TypeScript, tests Node/Python y tres compilaciones dry-run;
- preflight de JWT humano, Google y host Render firmado;
- creación de Doc TEST de una pestaña, inicialización mediante CAS/readback y vault cifrado opcional;
- despliegue de Bridge D06, D07 Storage y frontal Drive v2;
- secretos por stdin de Wrangler, nunca argumentos; la URL Python proviene del secreto;
- Chat A POST y Chat B GET con atestaciones d06-2 nuevas, lectura directa de Docs, firma HMAC del recibo y replay sin segunda mutación;
- D1 y D13 opcionales.

La continuidad ensayada son peticiones HTTP separadas bajo la misma sesión humana vigente, no dos inicios de sesión humanos nuevos ni chats reales de la aplicación. El informe lo deja NOT_TESTED.

El workflow no relaja Access ni el timeout del Bridge. Render debe estar Live; un fallo en preflight detiene el despliegue. No reintentes automáticamente un POST ambiguo cambiando operation_id ni repitas a ciegas una creación de Doc fallida.

### Respaldo de vault y evidencia de fallos

Para comprobar Access y Python sin repetir OAuth ni ejecutar deploy, usar
`diagnostics_only=true` y `maintenance=DIAGNOSTICS_ONLY`.
Procedimiento y límites: [ACCESS_PYTHON_DIAGNOSTICS.md](ACCESS_PYTHON_DIAGNOSTICS.md).
Este modo no crea Docs, no modifica vault ni inyecta secretos. El modo de
despliegue permanece por defecto con diagnostics_only=false y todos sus gates.

Antes de reemplazar una conexión existente, el bootstrap conserva su ciphertext en
el mismo KV privado de staging bajo `google-connection-backup-TEST-ACTIONS-<run_id>-<attempt>`
y verifica la lectura. Si el respaldo falla o ya existe, no sustituye la conexión activa.
El respaldo no expira ni se publica como artefacto. Su restauración requiere acceso
administrativo autorizado, clientes pausados, copia del ciphertext sobre `google-connection`
y lectura posterior; nunca pegar ni descifrar valores en logs. Conservar también la
versión de `GOOGLE_CLIENT_SECRET` necesaria para descifrarlo; no rotarla durante esta operación.

Los archivos `step-*.json` registran resultado, commit, run/attempt y códigos de error
de lista cerrada, sin mensajes del proveedor ni credenciales. Un preflight PASS no
certifica el E2E. La ausencia de reporte significa NOT_TESTED o fallo de captura;
consultar el estado de cada step de Actions.

## 7. Leer los resultados

En la ejecución → **Summary → Artifacts**, descarga **fable-staging-results-...**:
- drive-e2e.json: PASS solo después del POST/GET, Doc real y recibo verificados.
- d1.json: resultado de D01/D02 administrativos; no prueba Access/D06.
- recovery.json: resumen D13 en clones/prefijo KV sintético; no representa recuperación integral de Drive, DO o KV de autenticación.
- fixture.json: identifica el Doc creado; CREATED_NOT_VALIDATED significa que la preparación quedó incompleta.

No se suben dumps SQL, refresh tokens, JWT, claves ni el vault cifrado. Los archivos privados se eliminan del runner al terminar. Un job verde no certifica D08/D11/D12, recuperación integral ni autorización de expedientes reales.

Para volver a ejecutar el host actualizado, primero usa **Render → Manual Deploy → Deploy latest commit** y espera Live. Después actualiza la sesión Access y ejecuta Actions sobre integración.

## 8. Ejemplo técnico del emisor

Aldo no necesita ejecutar esto localmente: el runner llama al mismo emisor por cada petición. Para un operador autorizado, el CLI equivalente lee el JSON por stdin:

~~~bash
node scripts/issue_d06_v2.js < request-test.json
~~~

D06_SIGNING_KEY debe estar previamente en el entorno privado del emisor, nunca en argumentos. request-test.json contiene url, method, headers y body_base64 exactos, principal_sub verificado y envelope revisado. Un ejemplo sintético reproducible lo construye el runner: operation_id único, case_id TEST-ACTIONS-..., state_id TEST-STATE y content con objetivo synthetic. El emisor produce token, no un dictamen PASS. Python vuelve a verificar FableGuard y la petición real debe conservar exactamente los mismos bytes/headers funcionales.

## Validación de esta entrega

113/113 pruebas locales, incluidas pruebas del pipeline remoto con APIs simuladas, JWT RS256, exclusión de secretos y salud de Python real. TypeScript y tres dry-run requeridos antes de publicar. Ningún despliegue Render/Cloudflare ni prueba con credenciales reales fue ejecutado en esta entrega. RELEASE_STATUS=VALIDATION_PENDING.
