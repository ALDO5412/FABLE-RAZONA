# FASE 6.2 — Auditoría de secuencia y aprovisionamiento seguro

Fecha: 2026-11-02. Estado: PREPARACIÓN, **NO AUTORIZA DESPLIEGUE**.

## Evidencia comprobada (GitHub y capturas del titular)
- `wrangler.production.toml` de `feature/production-ready` define tres Workers nuevos, `workers_dev=false`, `preview_urls=false`, `routes` comentada y política `D07_DRIVE_POLICY="PRODUCTION_DISABLED"`.
- D1 `fable-razona-prod-db`: UUID registrado en config; KV `fable-razona-prod-auth`: ID registrado en config. No escribir ni migrar por esta auditoría.
- `ACCESS_AUD` y `ACCESS_TEAM_DOMAIN` mantienen marcadores; **no son valores funcionales**. El AUD de la aplicación existente `FABLE RAZONA` corresponde a otro Worker y no sirve para acreditar separación.
- En el selector Cloudflare Access no figuraba `fable-razona-prod`; no hay prueba de que ese Worker exista.
- CI offline: runs 41490540482 y 41490540448, ambas `success` (verificado 2026-11-02). No prueban implementación o acceso remotos.

## Error de secuencia corregido
No exigir que el usuario vincule una aplicación Access al Worker `fable-razona-prod` antes de que exista; tampoco seleccionar `fable-razona` como sustituto. **Nunca habilitar rutas públicas para resolver la dependencia**.

## Orden seguro de ejecución (requiere autorización separada en cada fase)
1. Preparación de código: configuración aislada, revisión de service bindings, secretos faltantes, compatibilidad y tests `--dry-run`. No mutaciones remotas.
2. Aprovisionamiento deliberado de Workers **sin rutas** tras aprobar la auditoría de aislamiento y los secretos. `workers_dev=false`, `preview_urls=false`; en este punto solo existirán servicios sin URL pública. No hacerlo automáticamente desde una PR.
3. Configurar Access sobre el Worker productivo ya creado o sobre un hostname productivo exacto y propio; permitir exclusivamente identidad autorizada, sin reglas Bypass. Obtener su AUD y dominio de equipo y actualizarlos en PR revisada.
4. Vincular hostname/ruta **solo después** de comprobar Access efectivo en destino correcto y establecer procedimiento de verificación de denegación. No usar `workers.dev` como sustituto: esta configuración lo deshabilita.
5. Ejecutar pruebas remotas sintéticas separadas y documentadas; verificar identidad, denegación, service bindings, cifrado, restauración y trazabilidad. No importar expedientes reales.
6. Certificación de preparación y autorización adicional, específica, para producción. Mantener casos reales deshabilitados hasta entonces.

## Hallazgos técnicos para revisión antes de cualquier despliegue
- El archivo Wrangler conserva `GOOGLE_OAUTH_ORIGIN="https://fable-razona.cl"` aunque todavía no hay dominio/ruta productiva verificados.
- Configura un Durable Object SQLite en el entorno D07; probar migración/compatibilidad offline no acredita su existencia remota.
- `READY_FOR_CASES="false"` es un marcador administrativo; la política Drive denegada, los secretos requeridos y comprobaciones runtime son controles de seguridad operativos.
- La guía indica que `wrangler secret put` podría crear un Worker vacío. **No ejecutar secret put** sin plan seguro para evitar recursos inesperados.
- No asumir que la Service Account de staging ni el secret de GitHub environment production son consumidos por otro workflow: verificar `environment: production`, permisos y propósito. Preferir Workload Identity Federation a una clave JSON persistente.

## Gate para cerrar esta auditoría
- [x] Configuración productiva y script de migraciones inspeccionados en GitHub.
- [x] Secuencia de dependencia Access/Worker rectificada.
- [x] Pruebas offline verificadas PASS.
- [ ] AUD y team domain de aplicación productiva independiente.
- [ ] Plan aprobado de secretos y aprovisionamiento sin exposición.
- [ ] Infraestructura remota verificada, sin rutas públicas.
- [ ] E2E sintético de Access/D06/D07/Drive y pruebas negativas; restauración/rollback.
- [ ] Autorización operativa.

**Dictamen:** PASS preparación offline; **NOT_READY_FOR_PRODUCTION**, `PROMOTE=false`, `readyForCases=false`, `READY_FOR_CASES="false"`, `D07_DRIVE_POLICY="PRODUCTION_DISABLED"`. Ninguna evidencia de despliegue obtenida ni acción remota autorizada.
