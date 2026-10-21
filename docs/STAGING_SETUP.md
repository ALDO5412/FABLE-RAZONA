# Preparación de entorno aislado — NO desplegado
Fecha: 2026-10-21. Rama de trabajo: fix/auditoria-p0.

Objetivo: probar infraestructura de FABLE RAZONA con fixtures sintéticos, antes de cualquier tratamiento de expedientes administrativos reales.

## Diseño
- Worker independiente: `fable-razona-staging` (no sustituye `fable-razona`).
- D1 independiente: `fable-razona-staging-db` (no usar ID de D1 de producción).
- KV independiente: `fable-razona-staging-auth` (no reutilizar namespace de producción).
- Cloudflare Access: aplicación y política independientes y cerradas; validar identidad firmado, cuenta permitida y denegación cruzada.
- Google Drive: usar sólo fixtures de prueba; no conectar al Drive canónico ni subir antecedentes reales.
- Secretos en Cloudflare Secrets, jamás GitHub; DeepSeek desactivado.
- Variable ENABLE_SYNTHETIC_TESTS = false por defecto; sólo activar temporalmente en staging para pruebas autorizadas, desactivar al terminar.

La plantilla `config/wrangler.staging.example.toml` no contiene IDs, políticas ni secretos reales y NO debe ejecutarse sin completar comprobaciones.

## Estado real
[V] Diseño y plantilla documentados en GitHub.
[ND] Recursos staging aún no creados; esta conexión de GitHub no administra la cuenta Cloudflare.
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
