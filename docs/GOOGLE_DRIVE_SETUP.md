# Conexión Google Drive del Worker

Estado: implementación de OAuth y prueba sintética. Los expedientes y el historial siguen deshabilitados.

## Configuración privada

- Proyecto Google Cloud `fable-razona`; Drive API habilitada.
- Cliente web `FABLE RAZONA - Drive`; callback exacto `https://fable-razona.aldofloresp.workers.dev/oauth/google/callback`.
- Único usuario de prueba: `aldofloresp@gmail.com`.
- `GOOGLE_CLIENT_ID` es público y está en Wrangler; `GOOGLE_CLIENT_SECRET` se introduce exclusivamente como secreto en Cloudflare.
- Crear un namespace KV exclusivo llamado `FABLE_RAZONA_AUTH` y vincularlo al Worker como `FABLE_AUTH_KV`. No reutilizar almacenes de otros proyectos.
- La autorización y los verificadores PKCE se cifran con AES-GCM mediante una clave derivada del secreto de Google. Rotar ese secreto requiere volver a conectar Drive. No editar manualmente los valores KV.
- No crear claves API de Drive: se utiliza OAuth con `openid email drive.file`. DeepSeek sigue siendo el proveedor de IA; este puente no lo invoca.

## Despliegue y verificación

El editor de Cloudflare usa el archivo autocontenido `deploy/worker.js`. El guardado de variables no actualiza por sí solo el código. Mantener la protección Access en producción y vistas previas.

Después del despliegue, visitar `/oauth/google/start`, pulsar Conectar y autorizar con la cuenta del propietario. La ruta callback exige también JWT Access válido, estado ligado a cookie y verificador PKCE. Google debe devolver acceso offline; otras cuentas o permisos amplios se rechazan.

`GET /api/drive` renueva la autorización y verifica la identidad de Google; no prueba guardado. `GET /api/drive/test` muestra un botón; pulsarlo crea exclusivamente un JSON sintético en Mi unidad, lo relee y exige coincidencia exacta antes de emitir PASS_READBACK. No acepta texto de usuario ni permite operar sobre archivos arbitrarios. KV conserva el recibo de la última prueba.

La carpeta creada previamente por el conector de ChatGPT no queda autorizada automáticamente para este cliente. `drive.file` solo ve archivos creados o seleccionados para la aplicación; este puente no abre carpetas ni expedientes preexistentes.

## Límites

KV tiene consistencia eventual. El estado OAuth caduca en diez minutos y el código de Google es de un solo uso; la memoria de expedientes no utiliza KV y sigue bloqueada. La prueba crea un archivo nuevo sin sobrescribir estados. No prueba concurrencia, aislamiento de expedientes, auditoría jurídica ni memoria conversacional. No se reintentan escrituras ambiguas. Una expiración o revocación de OAuth requiere reconexión; modo de prueba de Google no equivale a autorización indefinida.

Fuentes: https://developers.google.com/identity/protocols/oauth2/web-server y https://developers.google.com/workspace/drive/api/guides/api-specific-auth

## Formularios y diagnóstico (versión 2026-10-20.3)

Cada formulario contiene un token cifrado de diez minutos, ligado a su acción y a una cookie __Host- Secure/HttpOnly/SameSite=Lax. Todas las rutas mantienen la validación criptográfica de Access y la exclusividad del correo.

Los envíos con Origin externo o Sec-Fetch-Site cross-site se rechazan. Si el navegador oculta Origin, solo se acepta un token válido que coincida con la cookie y la acción; nunca se autoriza por Origin nulo en sí mismo. El tamaño del formulario está limitado a 4096 bytes y no se aceptan campos de expedientes.

La página muestra su versión. GET /api/drive/diagnostics devuelve versión y presencia de configuración, sin valores de secretos. Permite distinguir una versión guardada en GitHub de una desplegada.

CI comprueba formularios en Chromium con tráfico interceptado: envío normal, Origin nulo provocado por no-referrer y ataque desde otro sitio. Estas pruebas no autentican una cuenta real ni verifican el despliegue de Cloudflare.
