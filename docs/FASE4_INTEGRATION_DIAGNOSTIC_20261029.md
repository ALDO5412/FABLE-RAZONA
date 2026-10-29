# FASE 4 — diagnóstico remoto 2026-10-29

Estado: VALIDATION_PENDING. Integración remota NO certificada.

## Evidencia verificada

- Preflight: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40923031817/attempts/2
- Commit: c03fe535ff86fb0ba7b0247b986bf7d86d2690dc.
- Observado: 2026-10-29T17:50:41.207Z.
- Cloudflare Access PASS; verificador Python d06-2 PASS; Google OAuth/identidad/scopes PASS.
- El diagnóstico previo detectó formato de ID token en GOOGLE_REFRESH_TOKEN. Tras la sustitución humana, Google pasó.
- No se almacenan valores de credenciales en este documento.

## E2E TEST

- Run: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40925352289
- Job: 123629268807.
- Parámetros: maintenance=STAGING_ONLY; bootstrap_drive_vault=true; diagnostics_only=false; preflight_only=false; rotate_receipt_key=false; run_d1=true; run_recovery=true.
- Instalación, typecheck, auditoría, tests, compilación de los tres Workers y preflight remoto: PASS.
- A las 2026-10-29T17:52:41.635Z, Prepare fresh TEST Doc and optional encrypted OAuth vault: FAIL con error exacto GOOGLE_API_HTTP_403.
- Deploy D06 Bridge, D07 Storage, frontal, inyección de secretos, E2E de lectura/escritura, D01/D02 y recuperación D13: SKIPPED.
- No se afirma que exista un documento TEST creado ni un vault actualizado: el código no registra el subpaso exacto en ese error.

## Diagnóstico y siguiente paso seguro

[V] El refresh grant ya funciona. El bloqueo actual es una respuesta 403 de la API de Google durante prepare.
[ND] La causa específica del 403: el saneador actual conserva solo el estado HTTP. No permite distinguir API deshabilitada, restricción de permisos o política/cuota.
[I] Comprobar primero que Google Docs API y Google Drive API estén habilitadas en el proyecto del cliente OAuth. No atribuir el fallo a una API deshabilitada sin evidencia.
No reejecutar prepare a ciegas si hay incertidumbre sobre efectos parciales. Obtener subpaso y motivo mediante diagnósticos con identificadores permitidos, sin cuerpos de proveedor ni credenciales.

D01, D02, D07 y D13 no se cierran con esta ejecución. No se genera FASE4_INTEGRATION_CERTIFIED.md ni se habilitan expedientes reales.

## Causa precisada mediante consola Google Cloud

[V] En el proyecto FABLE-RAZONA (project ID fable-razona; número 1073326603990), la página de Google Docs API muestra el botón «habilitar esta API»: está deshabilitada. Google Drive API muestra «API habilitada». Consulta de solo lectura posterior al fallo E2E.
[I] Google Docs API deshabilitada explica el 403 de prepare; confirmar tras habilitación y nueva prueba. No fue necesario cambiar credenciales.
Pendiente: activación humana de Docs API (la página vincula su uso a términos Google APIs), propagación y E2E. No se emite certificación mientras siga pendiente.
