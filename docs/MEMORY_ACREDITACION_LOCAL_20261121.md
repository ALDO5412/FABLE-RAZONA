# FABLE RAZONA — Acta técnica de continuidad de memoria

Fecha de ejecución: 2026-11-21 (Chile), GitHub Actions UTC 2026-11-22.
Estado: **ACREDITACIÓN LOCAL SINTÉTICA APROBADA; ACREDITACIÓN TOTAL PENDIENTE**.
Restricciones: VALIDATION_PENDING; READY_FOR_CASES=false; PR Draft; sin merge, sin despliegue, sin expedientes reales.

## Fuente primaria y trazabilidad
- CI: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/44967730726
- Run 480 (ID 44967730726): **success**.
- node --test: **56 pruebas aprobadas / 0 fallidas**.
- Entrada E2E `tests/memory-d1-e2e.test.mjs` mediante `getPlatformProxy` (Wrangler, D1 local workerd); configuración exclusivamente sintética `tests/fixtures/wrangler.memory-test.toml`, con ID D1 ficticio.
- Pruebas adicionales `tests/d1-memory-e2e.test.mjs`: continuidad, aislamiento, versiones, integridad y rollback en motor local.
- Evidencia de readback registrada por CI: `D1_MEMORY_EVIDENCE {"mode":"LOCAL_WORKERD","case_id":"TEST-INF-A001","version":1,"sha256":"26392587b4c9ce48c00e01ad231f4c339d6930138aafc17ab27f9f75dac87a2e","bytes":28,"restarted":true,"readback":true,"access_cross_denied":true}`.

## Alcance realmente acreditado
1. En motor D1 local, un principal sintético escribe un estado; se destruye el proceso workerd; una instancia independiente recupera el valor idéntico.
2. Coincidencia exacta de `payload_json`, `payload_sha256` y `version` antes/después del reinicio.
3. Acceso cruzado de caso rechazado; versión obsoleta sin sobreescritura; detección de alteraciones; auditoría de lectura y escritura.
4. Ante fallo forzado de auditoría, escritura y auditoría no se confirman parcialmente.
5. Instalación reproducible, TypeScript, batería Node, schema D1 local, compilación seca del Worker y prueba Playwright: CI success.

## Límites obligatorios
- El test ejecuta directamente funciones del guard con bindings emulados. **No valida el endpoint HTTP completo con Cloudflare Access real**, mediación D06 ni una conversación externa de ChatGPT.
- D1 local no es D1 remoto: no se certifican su persistencia distribuida, permisos remotos, conectividad ni backups.
- La configuración productiva conserva `/api/memory` de proyecto en solo lectura y no incorpora la ruta de continuidad transaccional para expedientes.
- La prueba usa un hash SHA-256 no autenticado con firma. No demuestra procedencia ante un adversario que pueda reemplazar simultáneamente valor y hash; debe añadirse un recibo autenticado y control de revisiones/identidad antes de habilitar expedientes.
- No hay acreditación de integración OAuth/Google Drive real o almacenamiento definitivo de los expedientes.
- La ejecución no autoriza `READY_FOR_CASES=true`, activación de rutas de casos, merge ni despliegue.

## Puertas pendientes para acreditación total
P0-1: entorno remoto **separado** de producción, credenciales y D1 de prueba independientes; demostrar no acceso a recursos reales.
P0-2: E2E HTTPS autenticado Cloudflare Access + ACL de servidor + D06 + caso y estado autorizado.
P0-3: Chat A y Chat B independientes a través de la interfaz que realmente utilizará FABLE, sin pasar estados ni recibos manualmente, con cotejo de bytes.
P0-4: recibos durables firmados, idempotencia, control de revisión y auditoría transaccional con pruebas negativas y reconexión.
P0-5: evaluación de seguridad P0, cifrado/retención, segregación y Human Gate; aprobación humana documentada antes de producción.

## Dictamen
**PASS del mecanismo D1 local sintético**; **no acreditación integral del sistema**.
Mantener VALIDATION_PENDING y READY_FOR_CASES=false hasta ejecutar y aprobar puertas restantes.
