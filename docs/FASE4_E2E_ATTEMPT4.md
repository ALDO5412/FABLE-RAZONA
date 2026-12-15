# Fase 4 E2E — intento 4

Ejecución: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40545200519/attempts/4

Job 122410480359. Tras la actualización comunicada de GOOGLE_REFRESH_TOKEN se repitió el job.

- npm ci, TypeScript, suite y tres dry-runs: PASS.
- La validación de Access fue superada; Google volvió a rechazar el intercambio refresh con `GOOGLE_REFRESH_HTTP_400`.
- El script solo expone el estado HTTP; no se dispone del código OAuth concreto. No se afirma que la causa sea caducidad, revocación, token equivocado o cliente incompatible.
- Preparación Drive, comprobación Python, despliegues y E2E: no ejecutados.

Acción requerida: comprobar que Playground tenía activado Use your own OAuth credentials y que Client ID/Client Secret coinciden exactamente con los repository secrets de GitHub; comprobar que se guardó Refresh token y no Access token ni Authorization code. Si no se puede garantizar la correspondencia, sincronizar el mismo par de credenciales y emitir el refresh token con ese cliente. No publicar valores. Repetir sin cambios volvería a producir el mismo rechazo.
