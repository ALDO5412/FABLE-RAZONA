# Preparación de entorno aislado
Actualizado: 2026-10-28. Rama: integration/staging-deploy.

Configuración ejecutable única: `wrangler.staging.toml`. Procedimiento vigente:
`docs/GITHUB_STAGING_RUNBOOK.md`. La plantilla anterior de `config/` se retiró
por divergencia de entrypoint y ausencia de bindings D06/D07; sigue recuperable
en el commit `4b1df6686b28aa3509bfb7c040db3f9d23840244`.

Objetivo: probar infraestructura de FABLE RAZONA con fixtures sintéticos, antes de cualquier tratamiento de expedientes administrativos reales.

## Diseño
- Worker independiente: `fable-razona-staging` (no sustituye `fable-razona`).
- D1 independiente: `fable-razona-staging-db` (no usar ID de D1 de producción).
- KV independiente: `fable-razona-staging-auth` (no reutilizar namespace de producción).
- Cloudflare Access: aplicación y política independientes y cerradas; validar identidad firmado, cuenta permitida y denegación cruzada.
- Google Drive: usar sólo fixtures de prueba; no conectar al Drive canónico ni subir antecedentes reales.
- Secretos exclusivamente en almacenes cifrados GitHub Actions / Cloudflare; nunca en archivos versionados. DeepSeek desactivado.
- Variable ENABLE_SYNTHETIC_TESTS = false por defecto; sólo activar temporalmente en staging para pruebas autorizadas, desactivar al terminar.

## Estado real
[V] Configuración staging separada en Git; esto no prueba el estado actual de los recursos remotos.
[V] Run 40663935244 detenido por `GOOGLE_REFRESH_HTTP_400_INVALID_GRANT`, antes de mutaciones y despliegues.
[ND] No se han corrido ensayos D1/KV end-to-end en staging ni test de restauración.
[ND] No existe autorización formal para expedientes reales.
NO APTO para expedientes reales hasta cerrar docs/evidence/GO_LIVE_GATES.md y firmar docs/ACCEPTANCE.md.

## Secuencia al disponer de acceso administrativo Cloudflare
1. Confirmar que Access de producción sigue protegido y no cambiar su política.
2. Crear recursos staging con nombres anteriores, registrar IDs en entorno de administración privado, no publicarlos innecesariamente.
3. Asociar D1, KV y Access sólo al Worker staging; probar acceso negativo primero.
4. Aplicar migraciones revisadas al D1 staging; cargar únicamente fixtures ficticios; ejecutar CI + test de lectura/escritura concurrente, auditoría y aislamiento.
5. Verificar borrado de fixtures y restauración desde respaldo.
6. Registrar evidencia con SHA, horario y resultados; evaluar autorización posterior del auditor.
