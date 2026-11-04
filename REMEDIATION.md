# FABLE RAZONA — remediación de auditoría (2026-11-04)

## Alcance y límites
Rama: `remediation/cloudflare-and-validation`, derivada de `feature/production-ready`.
Cambios exclusivamente en GitHub; sin despliegue, migración, rotación de secretos ni datos reales.
**Estado: VALIDATION_PENDING; READY_FOR_CASES=false. No listo para expedientes reales.**

## Cambios
- Verificador offline `node scripts/verify-production-contract.mjs` y pruebas negativas `node --test tests/production-contract.test.mjs`.
- Plantilla `.env.example` ampliada para distinguir staging, producción y ejecución E2E local sin credenciales.
- Matriz de certificación y procedimiento de comprobación remota documentados aquí.
- Ninguna configuración de Cloudflare Access se presume aplicada por estar escrita en Wrangler.

## Matriz de hallazgos
| Hallazgo | Remediación en repositorio | Evidencia externa pendiente |
|---|---|---|
| Access no certificado | Contrato offline valida TEAM_DOMAIN, AUD y origen; URL frontal documentada | Aplicación Access que cubra **todo** `https://fable-razona-prod.aldofloresp.workers.dev/*`, política deny-by-default, sin bypass y comprobación anónima 401/403 o redirección Access, nunca 200 del Worker |
| Git ↔ remoto | Contrato comprueba nombres, bindings y `--env` explícitos | SHA/versiones efectivamente desplegados en Cloudflare; configuración de secretos por entorno |
| E2E sintético | Runner existente `run-e2e-automated.js` con `--plan` y aprobación explícita; pruebas de regresión offline | Ejecución autorizada sobre documento nuevo, aislado, con Access real y recibo HMAC |
| Seguridad | Controles de aislamiento y no activación comprobados offline | CodeQL/Dependabot, protección de ramas, secret scanning, permisos, cifrado en reposo, revisión de cabeceras y logs |

## Verificación local sin efectos remotos
1. En esta rama ejecutar `npm ci`, `npm run check`, `npm test`, `node scripts/verify-production-contract.mjs`, `node --test tests/production-contract.test.mjs` y `node scripts/run-e2e-automated.js --plan`.
2. `PASS_OFFLINE_ONLY` significa únicamente que el contrato de archivos es coherente. No prueba Access, credenciales, CI remoto ni despliegue.
3. Revisar cambios contra `feature/production-ready`. Ningún test de esta rama requiere escribir en Cloudflare o Drive.

## Certificación manual obligatoria (no ejecutada)
1. Cloudflare Zero Trust: confirmar la aplicación y dominio exactos, alcance de todas las rutas, política allowlist exclusiva, ausencia de bypass/service-token general, JWT audience y expiración. Desde una sesión anónima sin cookies comprobar denegación/intercepción; desde sesión autorizada comprobar identidad. Guardar evidencias sin JWT ni datos personales.
2. Cloudflare Workers: comprobar versión/commit del frontal, D06 y D07; D06/D07 sin rutas ni workers.dev; bindings D1/KV/Service correctos. Verificar que los secretos existen en el entorno correcto **sin mostrar sus valores**.
3. GitHub: verificar protección de ramas, revisores, environments, Dependabot, CodeQL, secret scanning y estado de CI. No habilitar push-trigger temporal sin nueva autorización.
4. Solo con aprobación adicional, ejecutar el E2E existente primero en staging y luego en un documento productivo **exclusivamente sintético y nuevo**, con identidad autorizada, revisión lógica cero y parámetros secretos locales. `node scripts/run-e2e-automated.js --plan` es seguro; `--execute` realiza un POST y **no** se ejecutó aquí. No repetir sobre el mismo documento.
5. Verificar integridad y HMAC de recibo, controles D06, denegaciones de acceso y evidencia de cifrado en reposo. El proveedor Google Docs descrito por el runner persiste JSON en claro: no declarar cifrado aplicativo ni aprobación final hasta resolverlo.

## Criterio de cierre de producción
Todos los controles remotos y E2E deben tener evidencia reproducible y revisión humana; la decisión de habilitar expedientes reales requiere autorización expresa independiente. Mantener `READY_FOR_CASES=false` y `PROMOTE=false` donde corresponda hasta entonces.
