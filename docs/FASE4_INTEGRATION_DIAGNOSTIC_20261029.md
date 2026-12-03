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

## Continuación tras habilitar Docs API

- Run 40925352289, intento 2, job 123633704716: OAuth/Access/Python PASS; documento TEST creado; bootstrap falló DOC_BOOTSTRAP_TAB. Despliegues omitidos.
- PR #15: https://github.com/ALDO5412/FABLE-RAZONA/pull/15. Corrige IDs de pestaña Docs con segmentos separados por punto (p. ej. t.0) en bootstrap, binding Worker, ACL y proveedor. Admite omisión del índice inicial cero solo para el sectionBreak inicial con endIndex=1. No amplía IDs de archivos/operaciones ni sustituye controles Access/D06.
- Validación técnica 40927951920 y auditoría P0 40927951917: PASS, head 62888668849598ea2d3507af5685d71324c0b09c.
- Merge staging: 7a03b8e6031b83ce39576a1ef505c3cfe9f8a1de.
- Nuevo E2E: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40928339919; job 123639785273; intento 1.
- Preflight PASS a 2026-10-29T18:11:50.153Z. Prepare falla a 18:11:52.035Z con KV_HTTP_401. Ya superó la validación de pestaña y el bootstrap Docs previo al acceso KV.
- [V] Cloudflare KV rechazó la credencial administrativa utilizada desde CLOUDFLARE_API_TOKEN. [ND] Motivo exacto (token incorrecto, revocado, expirado u otra restricción): el código solo registra el estado HTTP.
- Deploys, inyección de secretos, E2E frontal, D01/D02 y D13: SKIPPED. No se afirma actualización del vault ni certificación remota.
- Siguiente intervención: verificar/renovar privadamente CLOUDFLARE_API_TOKEN y guardarlo en el secreto homónimo de GitHub. No confundirlo con STAGING_ACCESS_JWT, tokens D06 o claves Google. Mantener alcance mínimo de staging; crear/guardar la credencial requiere entrada humana.
- Documentos TEST parciales creados en estos intentos se conservan para trazabilidad; no se borraron ni se reutilizaron automáticamente.

## Reintento tras reemplazo humano del token Cloudflare

Run 40928339919, intento 2, job 123673025098: a 2026-10-29T19:12:48.686Z falla el preflight con ACCESS_JWT_INVALID. El titular informó haber creado y guardado un token administrativo de reemplazo con permisos Workers Scripts Edit, Workers KV Storage Edit, D1 Edit y Account Settings Read. Su funcionamiento aún no fue probado: Access bloqueó antes de llegar a KV. [I] Posible caducidad de la sesión humana; [ND] causa exacta del rechazo JWT. Bootstrap, despliegues y E2E posteriores omitidos. Hace falta renovar STAGING_ACCESS_JWT de una sesión humana autorizada antes de repetir. No cambiar de nuevo Google ni el token administrativo por este resultado.

## Avance remoto hasta escritura y rechazo de firma de recibo

Token administrativo y sesión renovados por el titular. Run 40928339919 intento 3: bootstrap/vault/despliegues/inyección PASS; INITIAL_GET_HTTP_403. PR #16 integrada (2bdfb38) distingue el error: run 40948907913 termina INITIAL_GET_HTTP_403_CASE_ACCESS_DENIED. PR #17 integrada (ec60853) añade lecturas firmadas acotadas previas a cualquier escritura y gates ACL fijos, sin ampliar permisos; CI técnica 40950056232 y P0 40950056170 PASS.
Run 40950341373 llega a lectura y escritura, pero falla RECEIPT_SIGNATURE; no hay certificado E2E y D01/D02/D13 se omiten. La clave de recibos del Worker no se había sincronizado porque rotate_receipt_key=false. No se elude la verificación. Plan concreto pendiente de compatibilidad humana: docs/D07_RECEIPT_SYNC_PLAN_20261029.md.
