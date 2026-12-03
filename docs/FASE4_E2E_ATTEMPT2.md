# Fase 4 E2E — intento 2

Run: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40545200519/attempts/2

Job: 122373388347. Se repitió el job con los parámetros originales y secretos actualizados.

- npm ci, TypeScript, 113/113 pruebas y tres dry-runs Wrangler: PASS.
- Error literal del preflight: `ACCESS_JWT_INVALID`, exit code 1.
- El bloqueo anterior MISSING_GOOGLE_CLIENT_ID quedó superado. Esto no certifica todavía que el grant OAuth sea válido.
- Despliegue, preparación de Drive e inyección de secretos: SKIPPED. E2E remoto: SKIPPED.
- No se certifica APTO.

Acción requerida: renovar la sesión de Cloudflare Access del frontal staging, copiar el valor completo de CF_Authorization de ese dominio y actualizar el repository secret STAGING_ACCESS_JWT. No incluir Bearer ni el nombre de la cookie. ACCESS_JWT_INVALID no distingue por sí solo entre caducidad, firma/claims inválidos o valor mal copiado. Repetir tras corregirlo; no relajar la validación.
