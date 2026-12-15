# Diagnóstico E2E: INVALID_GRANT

Run: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40569689544

Commit probado: 6404a19310f327af21bf61514a09ed2b0247dd11.

- 114/114 pruebas, TypeScript y tres dry-runs: PASS en GitHub Actions.
- Access: validación superada antes del intercambio Google.
- Error literal: `GOOGLE_REFRESH_HTTP_400_INVALID_GRANT`.
- Se incorporó diagnóstico con lista cerrada de códigos OAuth; nunca se imprimen error_description, tokens ni cuerpos de respuesta. Prueba añadida para rechazos conocidos, JSON inválido, valores sensibles y cuerpos mayores al umbral.
- Google rechaza el refresh grant presentado. El código no determina si está revocado, caducado, mal copiado o emitido para otro cliente.
- Host Python, preparación Docs, despliegues y E2E no se ejecutaron por el fallo del preflight.

## Acción humana necesaria

Emitir un refresh token nuevo en OAuth Playground con Use your own OAuth credentials activado y el mismo cliente web de staging configurado en GitHub, Offline y Consent. Autorizar la cuenta aldofloresp@gmail.com y scopes openid, https://www.googleapis.com/auth/userinfo.email y https://www.googleapis.com/auth/drive.file. Intercambiar el código; comprobar Refresh access token en Playground. Guardar el campo Refresh token completo en el repository secret GOOGLE_REFRESH_TOKEN. No usar el access token ni authorization code. No es necesario rotar las claves D06 ni debilitar Access.

La suite local completa no pudo verificarse por restricciones de localhost y Python del entorno; la ejecución GitHub del commit sí completó las 114 pruebas. No se declara sistema APTO.
