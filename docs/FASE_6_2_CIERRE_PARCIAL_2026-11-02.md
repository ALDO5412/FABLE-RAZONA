# FASE 6.2 — Corte de evidencia y condiciones pendientes (02-11-2026)

Estado: **PREPARACIÓN PARCIAL, NO CERRADA PARA PRODUCCIÓN**.

## Hechos verificados
- PR #21 fusionada a `feature/production-ready`: tres sustituciones de IDs D1/KV.
- Se crearon D1 `fable-razona-prod-db` y KV `fable-razona-prod-auth`; inicialmente vacíos según capturas del panel.
- `wrangler.production.toml` conserva `READY_FOR_CASES="false"` y `D07_DRIVE_POLICY="PRODUCTION_DISABLED"`.
- La aplicación Access existente `FABLE RAZONA` protege `fable-razona`, no `fable-razona-prod`. No reutilizar su AUD.
- El selector de Access no muestra `fable-razona-prod`; no se acredita un Worker productivo.
- PR #20 para Gemini CLI sigue Draft. No se ha ejecutado el agente.
- Issue #22 recoge los criterios de cierre; no es una ejecución automática.

## Validación propuesta (sin despliegue)
El workflow de esta PR ejecuta pruebas locales y compilaciones Wrangler `--dry-run` sin secretos. No se ejecuta automáticamente por push ni PR. No lee D1/KV ni modifica Cloudflare. Su resultado futuro deberá verificarse en Actions antes de afirmar PASS.

## Bloqueos de cierre de Fase 6.2
1. Auditar y validar la configuración/ejecución del workflow offline.
2. Aplicación Access de producción independiente con identidad y AUD propios; verificar ausencia de bypass.
3. Verificar ruta segura del primer aprovisionamiento de los 3 Workers, secretos de producción y política de cifrado, con autorización separada.
4. Demostrar respaldos y plan de recuperación; mantener migraciones sin ejecutar.
5. Confirmar política de residencia de datos y cumplimiento aplicable antes de expedientes reales.
6. Certificación y aprobación formal separada; `PROMOTE=false`, `readyForCases=false`.

## Restricciones
No se despliega, no se activa dominio ni rutas, no se fusiona a main/staging, no se crea un Worker vacío, no se hacen migraciones o importaciones y no se colocan credenciales en documentos.
