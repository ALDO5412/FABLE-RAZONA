# Fase 4 E2E — intento 3

Run: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40545200519/attempts/3

Job: 122404045905. Parámetros originales, cookie actualizada.

- npm ci, TypeScript, 113/113 pruebas y tres dry-runs Wrangler: PASS.
- Access JWT: superó validación criptográfica, identidad y vigencia del preflight; se alcanzó el intercambio Google posterior.
- Error literal: `GOOGLE_REFRESH_HTTP_400`, exit code 1, paso Verify human Access, Google grant and external Python d06-2.
- Google rechazó el POST al endpoint OAuth de renovación. El script no registra el cuerpo del error: no se puede atribuir con certeza a caducidad, revocación o discrepancia de cliente/credenciales.
- Python preflight, despliegues, preparación Drive y E2E: no ejecutados.

## Acción humana requerida

Verificar que GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET son del mismo cliente OAuth web usado al emitir GOOGLE_REFRESH_TOKEN. Generar un refresh token nuevo en OAuth Playground usando esas credenciales propias, modo Offline y Consent, scopes openid, https://www.googleapis.com/auth/userinfo.email y https://www.googleapis.com/auth/drive.file. Actualizar únicamente el repository secret GOOGLE_REFRESH_TOKEN con el refresh token completo, sin access token ni código de autorización. Si se cambian las credenciales de cliente, mantenerlas coherentes en GitHub. No publicar valores en el repositorio ni chat.

Repetir tras corregir el grant; renovar Access JWT si ha perdido vigencia mientras tanto. No se declara APTO.
