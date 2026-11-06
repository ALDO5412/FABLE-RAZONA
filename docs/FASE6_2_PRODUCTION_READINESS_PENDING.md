# FASE 6.2 — Comprobación de preparación E2E productivo (sin certificación)

Fecha: 2026-11-02. **NO CERTIFIED**, `PROMOTE=false`, `readyForCases=false`.

## Condiciones que no están acreditadas
- No consta resultado verificable del run de aprovisionamiento vinculado al commit 569fe642. Un commit no prueba creación de Workers.
- El TOML contiene `workers_dev=false`, `preview_urls=false`, y la ruta productiva continúa comentada. No se modifica.
- Se conoce AUD/Team Domain entregado por el titular, pero no se acreditó mediante API la asociación del Access app con el hostname definitivo, ni la política final sin Bypass.
- No constan secretos productivos, migraciones ni test de encriptación/recuperación remotos. `D07_DRIVE_POLICY="PRODUCTION_DISABLED"` debe mantenerse.

## Orden de pruebas y criterios exigidos
1. Revisar el run de GitHub Actions y las tres respuestas de `wrangler deploy`, confirmar nombres/versión y ausencia de endpoints públicos. Verificar desde Cloudflare API/Dashboard, no solo el código.
2. Confirmar titularidad y zona DNS del hostname exacto; comprobar política Access (solo identidad autorizada), sin Bypass, sesión y MFA. Asegurar protección Access efectiva **antes** de asociar cualquier dominio a un Worker.
3. Ejecutar la sonda exclusivamente GET sin autenticación `node scripts/e2e-production-readonly.js https://HOST_VALIDADO`; aceptar redirección Access o 401/403. No interpreta respuesta 200 como PASS.
4. Prueba con sesión autorizada: documentar identidad y denegación de segundo sujeto; sin volcar cookies/JWT a artefactos.
5. E2E D06 y D07 sintéticos: utilizar rutas reales documentadas, claves separadas y política expresamente aprobada; `Chat A POST → Chat B GET`, comprobar integridad criptográfica y rechazo anti-replay. Con la política Drive `PRODUCTION_DISABLED`, **se espera DENEGACIÓN** de persistencia y no se debe falsear un PASS de escritura.
6. Verificación de cifrado: comprobar texto cifrado en registros autorizados de la base y descifrado controlado. La ausencia de payload en respuesta HTTP **NO prueba** cifrado en D1.
7. Registrar run IDs, logs saneados, hashes y resultados; cierre solo si todos los controles aplicables tienen PASS. No activar casos ni declarar producción lista.

## Distinción
El preflight offline y el CI verificados anteriores son PASS, pero no certifican acceso, D06, D07, AES-256-GCM ni dominio remoto. No cerrar entradas del registro de defectos por inferencia.

## Riesgo
`routes = [{ pattern = "fable-razona.cl", custom_domain = true }]` no debe activarse antes de verificar zona, Access, destino, y aislamiento del Worker. La URL es ejemplo de configuración y no acredita control de dominio.

**Dictamen:** PENDIENTE DE PRUEBAS REMOTAS; Fase 6.2 no certificada.
