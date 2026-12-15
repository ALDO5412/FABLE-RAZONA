# Guía visual: los tres secretos finales y el Blueprint de Render

Fecha: 2026-10-27. Solo staging/TEST; no autoriza expedientes reales. No pegues tokens en este documento, issues, chat o capturas compartidas.

## 1. Crear el host desde render.yaml

~~~text
Render Dashboard
  └─ New +
      └─ Blueprint
          └─ Connect GitHub → ALDO5412/FABLE-RAZONA
              ├─ Branch: integration/staging-deploy
              └─ Blueprint path: render.yaml
~~~

1. Abre [Render Dashboard](https://dashboard.render.com/) e inicia sesión.
2. **New + → Blueprint**. Conecta GitHub; concede acceso solo a este repositorio si hace falta.
3. Selecciona **ALDO5412/FABLE-RAZONA**, rama **integration/staging-deploy** y archivo **render.yaml** de la raíz.
4. Revisa la vista previa. Debe aparecer un único Web Service **fable-python-d06**, Docker, puerto 8788, Dockerfile `d06-bridge-worker/Dockerfile.python` y health check `/healthz`.
5. El Blueprint declara instancia **0.5c-512mb**, de pago y sin suspensión por inactividad. Revisa el importe que muestra Render antes de aplicar. Esta tarea no contrata ni crea recursos. No se usa Free para prometer disponibilidad dentro del timeout de 1,5 segundos del Bridge.
6. Render solicitará las tres variables con **sync: false**:
   - **D06_TRANSPORT_TOKEN:** pega exactamente el valor del mismo secreto GitHub.
   - **D06_SIGNING_KEY:** pega exactamente el valor del mismo secreto GitHub.
   - **D06_REVIEWER_KEY:** clave independiente, reservada a Render y al gestor del fiscal.
7. Los valores públicos PORT, D06_PORT y D06_BIND_HOST ya están fijados; no tienes que rellenarlos.
8. Pulsa **Apply / Deploy Blueprint** y espera **Live**.
9. Abre la URL pública que Render asigne, terminada en **/healthz**. Debe mostrar `{"ok":true}`. Esa sonda solo comprueba salud.
10. Copia esa URL base y añade **/verify**, sin puerto, query ni fragmento. Guárdala en GitHub como **PYTHON_VERIFIER_URL**.

No se generan claves independientes en Render automáticamente: eso podría desalinear firma/transporte con GitHub. Usa el juego privado ya coordinado. El nombre real de la URL lo asigna Render; `https://fable-python-d06.onrender.com/verify` es solo un ejemplo.

**sync: false solo solicita valores durante la creación inicial.** Si el servicio ya existe, abre **Service → Environment** y configura manualmente las variables nuevas. No crees un segundo host sin revisar el existente. El Blueprint desactiva auto-deploy del servicio para coordinar versiones; para actualizarlo usa Manual Deploy tras revisar el commit. Revisa también Auto Sync del Blueprint si necesitas que sus cambios se apliquen manualmente.

[Especificación oficial](https://render.com/docs/blueprint-spec), [Blueprints](https://render.com/docs/infrastructure-as-code), [disponibilidad de Free](https://render.com/docs/free).

## 2. Obtener STAGING_ACCESS_JWT

### A. Entrar al Worker como Aldo

1. Abre [Worker frontal staging](https://fable-razona-staging.aldofloresp.workers.dev).
2. Si Cloudflare Access pide correo, usa **aldofloresp@gmail.com**.
3. Completa el código de acceso o el inicio de sesión que muestre Access.
4. Si después aparece **403 D06_VERIFICATION_DENIED**, no retires la protección: puede significar que Access ya te autenticó, pero falta la atestación de esa petición.

### B. Localizar la cookie en Chrome o Edge

~~~text
Ventana del Worker staging
  └─ F12 o clic derecho → Inspeccionar
      └─ Application [Aplicación]
          └─ Storage [Almacenamiento]
              └─ Cookies
                  └─ https://fable-razona-staging.aldofloresp.workers.dev
                      └─ Name: CF_Authorization
                          └─ Value: copiar completo
~~~

1. En DevTools, si no ves **Application**, pulsa **»** en la barra de pestañas.
2. En la izquierda despliega **Cookies** y selecciona **el hostname del Worker staging**, no el dominio global del login.
3. Selecciona la fila **CF_Authorization**.
4. Copia todo su **Value**. No copies el nombre, las comillas, el prefijo Cookie ni toda la tabla.
5. El valor tiene forma de JWT: tres partes separadas por puntos. No uses un decodificador de terceros para pegarlo.
6. Si no aparece, confirma que terminaste el login y recarga la ventana staging. Revisa también el dominio mostrado por la cookie.

En Firefox: **F12 → Storage/Almacenamiento → Cookies → hostname staging**.

### C. Guardarlo y usarlo pronto

~~~text
GitHub → ALDO5412/FABLE-RAZONA
  └─ Settings
      └─ Secrets and variables → Actions
          └─ Secrets → New repository secret
              ├─ Name: STAGING_ACCESS_JWT
              └─ Secret: valor completo de CF_Authorization
~~~

Guárdalo justo antes de lanzar Actions. El preflight exige **al menos 20 minutos de vigencia restante** y valida firma, emisor, AUD, email y sub. Si devuelve **ACCESS_JWT_NEAR_EXPIRY** o **ACCESS_JWT_INVALID**, cierra sesión en Access, autentícate de nuevo y reemplaza el secreto GitHub mediante **Update**. Que la cookie siga visible no garantiza que esté vigente.

No sirve el token API Cloudflare, un Service Token de Access, D06_SIGNING_KEY ni una sesión de otra aplicación. El workflow no inventa ni renueva automáticamente la identidad humana. Elimina esta credencial temporal al terminar su uso.

## 3. Obtener GOOGLE_REFRESH_TOKEN desde OAuth Playground

### A. Preparar el cliente correcto

1. Abre [Google Cloud Console](https://console.cloud.google.com/) y selecciona el proyecto de **staging**.
2. Confirma que **Google Drive API** y **Google Docs API** están habilitadas.
3. Abre **Google Auth Platform → Clients**, o **APIs & Services → Credentials**.
4. Selecciona el cliente OAuth de tipo **Web application** usado en staging.
5. El ID y secreto de ese cliente deben ser exactamente los guardados como **GOOGLE_CLIENT_ID** y **GOOGLE_CLIENT_SECRET** en GitHub.
6. En **Authorized redirect URIs**, conserva el callback de staging y añade:
   `https://developers.google.com/oauthplayground`.
7. Guarda. Si la pantalla de consentimiento está en Testing, confirma que Aldo está entre los usuarios de prueba.

### B. Configurar Playground

Abre [OAuth Playground de Google](https://developers.google.com/oauthplayground/).

~~~text
OAuth Playground
  └─ Engranaje [arriba a la derecha]
      ├─ OAuth flow: Server-side
      ├─ Access type: Offline
      ├─ Force prompt: Consent Screen
      └─ ☑ Use your own OAuth credentials
          ├─ OAuth Client ID: tu GOOGLE_CLIENT_ID de staging
          └─ OAuth Client secret: tu GOOGLE_CLIENT_SECRET de staging
~~~

Marca **Use your own OAuth credentials**. Si utilizas las credenciales genéricas de Playground, el token no pertenecerá al cliente configurado en el Worker.

### C. Autorizar solo los scopes necesarios

En **Step 1 → Input your own scopes**, pega esta línea:

~~~text
openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/drive.file
~~~

1. Pulsa **Authorize APIs**.
2. Selecciona únicamente **aldofloresp@gmail.com**.
3. Revisa y concede el acceso mínimo. No selecciones el scope general `https://www.googleapis.com/auth/drive`.
4. Regresa a Playground.

### D. Copiar el token correcto

~~~text
Step 2 — Exchange authorization code for tokens
  └─ Exchange authorization code for tokens
      ├─ Refresh token  ← COPIAR ESTE
      └─ Access token   ← NO es el secreto solicitado
~~~

1. Pulsa **Exchange authorization code for tokens**.
2. Copia **Refresh token**, no Authorization code ni Access token.
3. GitHub → Settings → Secrets and variables → Actions → Secrets.
4. Crea o actualiza **GOOGLE_REFRESH_TOKEN** y pega ese valor completo.

Si no hay Refresh token, revisa **Offline**, **Consent Screen**, credenciales propias y cuenta correcta; vuelve a autorizar. Si Google rechaza el callback, revisa el redirect URI exacto del mismo cliente.

El refresh token acredita un consentimiento real: no se genera como una cadena aleatoria. El script comprueba la cuenta y los scopes al renovarlo. En modo Testing, un consentimiento con Drive puede caducar a los siete días; si aparece un error de renovación, vuelve a obtenerlo. [Playground oficial](https://developers.google.com/oauthplayground/), [política OAuth](https://developers.google.com/identity/protocols/oauth2).

El workflow no lo instala en texto plano en el Worker: solo el runner lo usa y, si autorizas el bootstrap, lo guarda cifrado en KV staging.

## 4. Lista final de los tres secretos

| Name exacto en GitHub | Qué debe contener |
|---|---|
| PYTHON_VERIFIER_URL | URL real del host Render terminado en /verify |
| STAGING_ACCESS_JWT | JWT completo de CF_Authorization para Aldo en Access staging |
| GOOGLE_REFRESH_TOKEN | Refresh token de Aldo emitido con el cliente OAuth propio de staging |

Los otros ocho secretos del despliegue anterior deben seguir configurados. Esta lista son **tres incorporaciones**, no la totalidad de credenciales.

## 5. Pulsar Run workflow

1. Espera a que Render esté **Live** con este commit y las claves coordinadas.
2. Actualiza STAGING_ACCESS_JWT al final de la preparación.
3. GitHub → **Actions → Staging Deploy → Run workflow**.
4. Selecciona **integration/staging-deploy**.
5. Confirma la pausa real de staging con **maintenance = STAGING_ONLY**.
6. Para inicializar una conexión OAuth nueva, marca **bootstrap_drive_vault = true**.
7. Si instalas una clave de recibos nueva, marca **rotate_receipt_key = true** y escribe **D07_RECEIPTS_PLAN_CONFIRMED** en receipt_plan. Conserva las claves/recibos históricos.
8. Marca run_d1 y run_recovery según los ensayos autorizados.
9. Ejecuta y revisa los pasos de preflight y E2E. Descarga únicamente los informes sanitizados de Artifacts.

Si no aparece Run workflow, sigue la sección de registro del YAML en la rama predeterminada de [GITHUB_STAGING_RUNBOOK.md](GITHUB_STAGING_RUNBOOK.md). Registrar el workflow no exige fusionar el código de staging en main.

Un PASS de health no es PASS del verificador. Una ejecución verde tampoco autoriza expedientes reales: el informe distingue lo probado de lo pendiente. Aquí se preparan archivos; no se crean servicios ni se ejecutan pruebas remotas.
