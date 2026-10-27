# Fase 4 E2E: bloqueado por credenciales OAuth

Ejecución: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40545200519

- Rama ejecutada: integration/staging-deploy.
- Commit ejecutado: 97c5f5539fd307564dca880117dba13a607befe2.
- Evento: workflow_dispatch; maintenance=STAGING_ONLY; bootstrap_drive_vault=true; run_d1=true; run_recovery=false; rotate_receipt_key=false.
- Registro del workflow en main: 3871b42f977403bcbdf5fd3102b0acb05f503741. Solo se añadió el archivo del workflow; el job exige la rama de integración.
- npm ci, TypeScript, suite de pruebas y tres compilaciones Wrangler: aprobados.
- Job deploy, paso "Verify human Access, Google grant and external Python d06-2": fallo.
- Error literal: `MISSING_GOOGLE_CLIENT_ID` (exit code 1).
- Los registros del entorno del job muestran GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET vacíos. Esto demuestra que no están disponibles para esta ejecución; no permite distinguir entre secreto ausente y restricciones de ámbito.
- Despliegues, inyección de secretos, Drive E2E y ensayo D1: omitidos tras el fallo. No se certifica despliegue nuevo ni sistema APTO.
- No se comprobó aún la vigencia de Access, el grant Google ni el servicio Python; no se atribuye este error a cookie caducada.

## Acción humana requerida

En Settings → Secrets and variables → Actions, crear o actualizar los repository secrets GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET con el mismo cliente OAuth web de staging usado para generar GOOGLE_REFRESH_TOKEN. Si se guardaron como environment secrets, este job no declara environment y no los recibe; usar el ámbito de repositorio previsto por el workflow. No compartir valores en chat ni repositorio.

Después, repetir workflow_dispatch con la rama de integración y los mismos parámetros. Renovar STAGING_ACCESS_JWT justo antes si ya caducó. No repetir antes de corregir las credenciales: produciría el mismo bloqueo.
