# FABLE RAZONA — Validación local y cifrado de memorias

Fecha: 2026-11-04. Rama: `remediation/cloudflare-and-validation`. HEAD auditado antes de este documento: `90f32dc33371b058c78d6ceadfb28923d6cb1506`.

**Estado: VALIDATION_PENDING — NO LISTO PARA PRODUCCIÓN.** `READY_FOR_CASES=false`. Este documento no autoriza despliegues, merges ni datos reales.

## 1. Reproducción exacta del HEAD auditado

En un equipo con acceso autorizado a GitHub y Node.js compatible con `package.json`:

```bash
git clone https://github.com/ALDO5412/FABLE-RAZONA.git
cd FABLE-RAZONA
git fetch origin remediation/cloudflare-and-validation
git checkout --detach 90f32dc33371b058c78d6ceadfb28923d6cb1506
git rev-parse HEAD
node --version
npm --version
npm ci
npm run check
npm test
node --test tests/memory-contract.test.mjs
node --test tests/production-contract.test.mjs
node scripts/verify-production-contract.mjs
node scripts/run-e2e-automated.js --plan
```

El SHA debe coincidir exactamente. `--plan` no autoriza `--execute`. Guardar fecha, SHA, versiones de Node/npm, comando, código de salida y logs redactados. Para auditar los cambios posteriores de documentación, repetir el procedimiento con el SHA nuevo, sin confundirlo con el HEAD anterior.

### Resultado realmente obtenido durante esta revisión

| Comprobación | Resultado |
|---|---|
| HEAD mediante GitHub | VERIFICADO: `90f32dc33371b058c78d6ceadfb28923d6cb1506` |
| Código de almacenamiento y pruebas mediante GitHub | INSPECCIONADO |
| Checkout íntegro en contenedor | BLOQUEADO: el intento de `git ls-remote` falló por resolución DNS de github.com |
| `npm ci`, `npm run check`, `npm test` | NO EJECUTADOS |
| Pruebas de contrato y E2E `--plan` | NO EJECUTADAS |
| E2E real, Cloudflare, Docs | NO EJECUTADOS (fuera de alcance) |

No declarar PASS sin logs reales. El código contiene pruebas de Drive con `MockGoogle` para CAS, concurrencia, recibos, idempotencia y denegaciones; su existencia no acredita que hayan pasado en este HEAD.

## 2. Arquitectura de memorias y cifrado

### Google Docs, contrato v2

1. `src/d07-worker.ts` autentica el principal Access y exige mediación D06 antes del gateway.
2. `src/d07-drive-gateway.ts` valida origen, política sintética, `case_id`, `state_id`, ACL, Doc/tab y parámetros de concurrencia; construye `GoogleDriveMemoryStorage`.
3. `src/d07-google-drive.mjs` implementa `write()`: lee el estado, verifica revisión lógica/nativa y recibos, construye `next`, serializa mediante `JSON.stringify(next)` y envía texto JSON con Google Docs `documents:batchUpdate`. Comprueba lectura posterior y emite recibo HMAC.
4. `read()` obtiene texto del documento, hace `JSON.parse(text)`, comprueba identidad, revisiones, ledger y recibos; devuelve `state.content`.

**Hallazgo confirmado en la ruta inspeccionada:** no existe llamada a `sealAtRest` ni a `openAtRest` en el proveedor Google Docs ni en el gateway D07. La serialización JSON almacena contenido inteligible antes del cifrado gestionado por Google. HMAC/SHA-256 protegen integridad, **no confidencialidad**.

### Cifrado disponible, no integrado

`src/at-rest.js` implementa `sealAtRest`/`openAtRest` mediante AES-256-GCM, IV aleatorio de 12 bytes, etiqueta de 128 bits y datos adicionales autenticados. La clave maestra exige 64 caracteres hexadecimales. Su existencia **no certifica** cifrado de memorias D07 en Google Docs.

### Adaptador Durable Objects

`src/d07-memory.ts` utiliza un envelope con contenido JSON y HMAC; `src/d07-storage.ts` transporta `bytes_base64` hacia el almacenamiento. No debe presumirse cifrado aplicativo de esta ruta sin una comprobación separada de sus llamadas y datos persistidos.

## 3. Riesgos y severidad

| Riesgo | Evaluación | Control requerido |
|---|---|---|
| Memoria legible en Google Docs por cuentas con acceso al documento y por el proveedor | ALTO para antecedentes reservados | Cifrar antes de escribir, con claves separadas de Google y control de acceso |
| HMAC confundido con cifrado | ALTO | Distinguir integridad de confidencialidad en criterios de aceptación |
| Registros históricos JSON en claro | ALTO si existieran datos sensibles | Inventario, migración/re-cifrado y política de eliminación; no asumir que no existen |
| Pérdida/rotación de clave | ALTO | Versionado de envelope, gestión de claves, respaldo, rotación y recuperación |
| Filtración de texto por logs, respuestas o recibos | MEDIO/ALTO | Revisión de redacción de logs y minimización de metadatos |
| Divergencia entre guía Fase 7 y código | MEDIO | Reconciliar nombres de secretos y referencias sintéticas con implementación actual |

## 4. Criterio técnico para cerrar el hallazgo

Antes de admitir memorias reservadas, diseñar e implementar cifrado aplicativo autenticado **antes** de `batchUpdate`; usar contexto autenticado que vincule `case_id`, `state_id`, documento y versión, separar gestión de claves del proveedor, no persistir plaintext, diseñar migración de estados legados y pruebas de cifrado/descifrado, manipulación, rotación, lectura entre sesiones, recuperación y error de clave. Las estructuras de integridad y revisiones deben continuar funcionando. Requiere revisión de seguridad independiente.

## 5. Verificaciones externas pendientes

1. Certificación efectiva de Cloudflare Access y ausencia de bypass.
2. SHA/configuración/bindings/secretos del despliegue frente a Git.
3. E2E sintético en entorno protegido, incluido cifrado en reposo comprobado mediante inspección autorizada del documento.
4. Escaneo de secretos y dependencias, revisión de permisos, protección de ramas y aprobación de seguridad.

**Dictamen: NO LISTO PARA PRODUCCIÓN.** Ninguna de las cuatro verificaciones está certificada. Este documento registra hallazgos de código y una limitación explícita de ejecución local; no registra falsos resultados de pruebas.
