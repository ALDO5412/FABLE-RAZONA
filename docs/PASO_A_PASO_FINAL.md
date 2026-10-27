# BLOQUE 1: Configurar Render (El archivo local)

Marca cada casilla cuando termines. **No pegues los valores de tus claves en el chat ni en archivos del repositorio.**

- [ ] **Abre tu archivo privado:** `C:\Users\operaciones_19\Documents\Codex\2026-10-26\da\outputs\FABLE_TEST_KEYS_PRIVATE.txt`.
- [ ] En [Render](https://dashboard.render.com), entra con tu cuenta y pulsa **New + → Blueprint**. Conecta GitHub, autoriza el repositorio **ALDO5412/FABLE-RAZONA** y selecciona la rama **integration/staging-deploy** y el archivo **render.yaml**.
- [ ] Toma tu archivo de texto y busca estas tres líneas. Copia **solo lo que aparece después del signo =**, sin espacios adicionales, y pégalo en el campo del mismo nombre en Render:

| Busca en tu archivo | Pega en Render |
| --- | --- |
| `D06_TRANSPORT_TOKEN=...` | **D06_TRANSPORT_TOKEN** |
| `D06_SIGNING_KEY=...` | **D06_SIGNING_KEY** |
| `D06_REVIEWER_KEY=...` | **D06_REVIEWER_KEY** |

- [ ] Revisa el costo del plan mostrado antes de pulsar **Apply**. El Blueprint configura el puerto **8788** y **D06_BIND_HOST=0.0.0.0** automáticamente.
- [ ] Espera hasta que el servicio **fable-python-d06** aparezca como **Live**. Si ya existía, revisa sus claves en **Environment**.
- [ ] Copia la dirección pública que muestra Render y añade **/verify** al final. Ejemplo: `https://fable-python-d06.onrender.com/verify`. **Usa la dirección real de tu servicio**: esta será **PYTHON_VERIFIER_URL**.
- [ ] Comprueba que **D06_TRANSPORT_TOKEN** y **D06_SIGNING_KEY** coinciden con los secretos del mismo nombre ya guardados en GitHub. **D06_REVIEWER_KEY se queda en Render; no es uno de los tres secretos nuevos de GitHub.**

# BLOQUE 2: Obtener STAGING_ACCESS_JWT (La cookie)

**⏳ Este token caduca. Haz este bloque justo antes de ejecutar las pruebas.** Si obtener el token de Google te lleva tiempo, vuelve aquí al terminar. El workflow exige al menos **20 minutos de vigencia restante** al comprobarlo.

- [ ] Abre el [frontal de staging](https://fable-razona-staging.aldofloresp.workers.dev) en el navegador.
- [ ] Inicia sesión en **Cloudflare Access** con **aldofloresp@gmail.com** y completa la verificación que te pida.
- [ ] Presiona **F12**. Si no funciona, prueba **Fn + F12** o **Ctrl + Shift + I**.
- [ ] En las herramientas del navegador, abre **Application** —puede estar dentro de **»**—. En la columna izquierda busca **Storage → Cookies**.
- [ ] Selecciona **https://fable-razona-staging.aldofloresp.workers.dev**. Busca la fila llamada **CF_Authorization**.
- [ ] Copia el contenido completo de su columna **Value**. **Ese valor es STAGING_ACCESS_JWT**. No copies el nombre de la cookie ni añadas `Bearer`.
- [ ] Si no aparece, vuelve a iniciar sesión en Access y recarga el frontal. Usa la cookie del dominio del frontal, no la de la página de inicio de sesión.

# BLOQUE 3: Obtener GOOGLE_REFRESH_TOKEN (OAuth Playground)

**Ojo: el archivo privado del Bloque 1 no contiene GOOGLE_CLIENT_ID ni GOOGLE_CLIENT_SECRET.** Obtén ambos en **Google Cloud Console → APIs & Services → Credentials**, abriendo el cliente OAuth web de staging. Deben ser **los mismos valores configurados en GitHub**; GitHub no permite volver a leer el valor de un secreto guardado.

- [ ] En ese proyecto de Google Cloud, comprueba que estén habilitadas **Google Drive API** y **Google Docs API**. Si la aplicación está en modo Testing, incluye **aldofloresp@gmail.com** como usuario de prueba.
- [ ] En el cliente OAuth web, añade esta dirección exacta en **Authorized redirect URIs** y guarda: `https://developers.google.com/oauthplayground`.
- [ ] Abre [OAuth Playground](https://developers.google.com/oauthplayground).
- [ ] Pulsa el engranaje **⚙️**, arriba a la derecha. Marca **Use your own OAuth credentials** y pega tu **OAuth Client ID** y tu **OAuth Client secret** de staging.
- [ ] Selecciona **OAuth flow: Server-side**, **Access type: Offline** y **Force prompt: Consent**, si aparecen esas opciones. Cierra el panel del engranaje.
- [ ] En **Step 1**, busca **Drive API v3** y selecciona únicamente el permiso **https://www.googleapis.com/auth/drive.file**. Añade también **openid** y **https://www.googleapis.com/auth/userinfo.email** mediante el campo de scopes. Puedes introducir los tres separados por espacios.
- [ ] Pulsa **Authorize APIs**, elige **aldofloresp@gmail.com** y acepta los permisos solicitados.
- [ ] En **Step 2**, pulsa **Exchange authorization code for tokens**.
- [ ] Copia el campo **Refresh token**. **Ese es GOOGLE_REFRESH_TOKEN**. No copies **Access token** ni **Authorization code**. Si falta, repite la autorización con **Offline** y **Consent**.
- [ ] Si tu aplicación está en modo **Testing**, ten presente que este refresh token con permisos de Drive puede caducar a los **7 días**; tendrás que renovarlo si las pruebas se realizan después.

# BLOQUE 4: Guardar en GitHub y Despegar

- [ ] Abre el [repositorio](https://github.com/ALDO5412/FABLE-RAZONA) y entra en **Settings → Secrets and variables → Actions → Secrets**.
- [ ] Pulsa **New repository secret** para cada fila. Si ya existe, pulsa **Update**:

| Nombre exacto | Valor que debes pegar |
| --- | --- |
| **PYTHON_VERIFIER_URL** | La URL real de Render terminada en **/verify**, del Bloque 1. |
| **STAGING_ACCESS_JWT** | El valor completo de **CF_Authorization**, del Bloque 2. |
| **GOOGLE_REFRESH_TOKEN** | El **Refresh token**, del Bloque 3. |

- [ ] Confirma que los secretos anteriores siguen configurados: **CLOUDFLARE_API_TOKEN**, **D06_BRIDGE_TOKEN**, **D06_TRANSPORT_TOKEN**, **D06_SIGNING_KEY**, **D07_STORAGE_TOKEN**, **D07_RECEIPT_KEY**, **GOOGLE_CLIENT_ID** y **GOOGLE_CLIENT_SECRET**. **Los tres de la tabla son adicionales**.
- [ ] Si ha pasado tiempo desde el Bloque 2, renueva la cookie y actualiza **STAGING_ACCESS_JWT** antes de continuar.
- [ ] Ve a **Actions → Staging Deploy → Run workflow**. Selecciona **integration/staging-deploy**.
- [ ] Confirma que solo estás operando en TEST y que staging está en mantenimiento; entonces escribe **STAGING_ONLY** en el campo correspondiente. Activa **bootstrap_drive_vault** si es la primera conexión a Drive o cambiaste el refresh token. Deja la rotación de recibos y recuperación desactivadas salvo que estés ejecutando esos procedimientos.
- [ ] Pulsa **Run workflow**, abre la ejecución y revisa el despliegue y las pruebas **E2E de Drive**. Si falla un paso, abre su registro antes de repetir.
- [ ] Si no aparece **Run workflow**, consulta [GITHUB_STAGING_RUNBOOK.md](GITHUB_STAGING_RUNBOOK.md): GitHub necesita que el workflow esté registrado en la rama predeterminada. **No mezcles toda la rama de integración para resolverlo.**

**Terminado significa despliegue y pruebas remotas aprobadas. La aceptación para expedientes reales sigue requiriendo el cierre de los controles y la firma humana pendientes.**
