# Estado E2E tras sincronización de credenciales

Ejecución: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40569689544/attempts/5
Job: 122476749639.

Tras actualizar GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y GOOGLE_REFRESH_TOKEN se repitió el job. El error cambió de INVALID_GRANT a `GOOGLE_REFRESH_HTTP_401_INVALID_CLIENT`.

- Instalación, TypeScript, suite y tres compilaciones: PASS.
- Access pasó antes del intercambio Google.
- Google no acepta la autenticación del cliente OAuth presentado. No se concluye que el refresh token sea válido o inválido, pues el cliente es rechazado primero.
- Preparación Drive, verificador Python, despliegues y E2E: no ejecutados.

Acción requerida: verificar el ID completo del cliente OAuth web y el valor de un secreto habilitado perteneciente al mismo cliente. No confundir ID del secreto con valor del secreto ni usar API key, authorization code o token. Copiar el mismo par que funciona en Playground a los repository secrets GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET. Mantener el refresh token mientras se comprueba el cliente. No registrar valores sensibles ni declarar APTO.
