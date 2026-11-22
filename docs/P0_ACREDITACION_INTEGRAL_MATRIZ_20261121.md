# FABLE RAZONA — Puertas de acreditación integral P0 (21-11-2026, Chile)

**Estado global:** VALIDATION_PENDING; READY_FOR_CASES=false. Solo pruebas sintéticas. Documento de ejecución y aceptación, **no certificado de producción**.

## 1. D1 remota aislada
**Bloqueo verificable:** las herramientas conectadas en esta sesión no exponen administración Cloudflare ni credenciales de una cuenta Cloudflare. El `wrangler.toml` normal contiene el identificador de la D1 existente; no utilizar ese binding en ninguna prueba remota.
1. Crear base NUEVA, exclusiva de pruebas, y Worker NUEVO, distinto del productivo. Nunca reutilizar nombre/ID de la base existente.
2. Verificar en el panel que el D1 remoto de pruebas y el de referencia tienen IDs diferentes, sin datos de expedientes y con accesos mínimos.
3. Emitir token Cloudflare exclusivo del entorno de prueba con acceso circunscrito; conservarlo en secretos del entorno GitHub, no en repositorio ni chat.
4. Aplicar únicamente migraciones revisadas sobre la base nueva; escribir identificadores `TEST-INF-A001` y `TEST-INF-B001`.
5. Ejecutar Chat A sintético autenticado, destruir sesión/runtime, ejecutar Chat B sintético; comparar valor completo, SHA-256, versión, recibo y eventos. Probar expiración, rollback, denegación cruzada, pérdida de conectividad, reintentos y conflictos.
6. Obtener respuestas HTTP, consulta D1 read-only, logs de seguridad y hashes, asociarlos al SHA exacto y a IDs no secretos de recursos de prueba. **No declarar PASS sin las evidencias.**

## 2. Cloudflare Access + ACL + D06
**Hallazgo:** la ruta `src/index.ts` usa `authorize(): boolean`; `src/synthetic-memory.ts` fija actor `cloudflare-access-verified-synthetic`, sin transmitir el `sub` real del JWT. Aunque existe verificación JWT, no está acreditada atribución de operaciones al principal real.
- La validación de acceso debe devolver un principal firmado verificado (issuer, audience, alg, exp, sub), no solo booleano. La ACL de expediente se resuelve únicamente en servidor; el usuario no puede proporcionar actor ni concesión.
- D06 debe aceptar/denegar antes de invocar la memoria. Exigir pruebas negativas de JWT falso, caducado, otra audiencia, usuario sin ACL, acceso A→B, servicio D06 indisponible, intento de acceso vía cabeceras suplantadas.
- Rechazar antes de escribir, leer o auditar contenido de otros expedientes; registrar denegación de manera segura, sin divulgar información.
- No integrar el módulo sintético hasta que las pruebas de middleware completo estén firmadas.

## 3. Dos conversaciones reales de ChatGPT
- Requiere un conector/acción expuesto a ChatGPT que invoque el servicio autorizado. No existe una API general garantizada para recuperar automáticamente cualquier conversación independiente ni acceso al historial por el mero hecho de usar GitHub.
- Chat A: crear estado **sintético**, almacenar y recibir solo identificación de caso. Cerrar la conversación.
- Chat B: en un chat nuevo y con la misma identidad de Access, invocar explícitamente FABLE y recuperar el estado desde el backend sin pegar datos ni pasar recibos manualmente.
- Comparar bytes persistidos, hash, versión y permisos con evidencia del servicio, no con inferencias del modelo.
- Repetir Chat B con identidad no autorizada y sin acceso; comprobar negativa sin datos.

## 4. Recibos, auditoría e idempotencia
- Módulo experimental aislado: `src/synthetic-signed-memory.ts`; base exclusiva: `tests/fixtures/0002_synthetic_receipts.sql`; pruebas: `tests/signed-memory-d1.test.mjs`.
- Contrato: HMAC-SHA256 con clave gestionada por servidor, `operation_id` único, principal verificado, hash de bytes, revisión y recibo durable; escritura de estado + recibo + auditoría en un lote transaccional; readback.
- No reutilizar una clave de fixture en Cloudflare. Definir rotación, revocación, recuperación, bloqueo de escritura directa al ledger y retención normativa.
- Condiciones de prueba: reintento idéntico (un evento), mismo ID y payload distinto (conflicto), dos escritores concurrentes, cambio malicioso de recibo, pérdida de clave, fallo de auditoría (rollback), corrupción de estado y expiración de permiso.
- **No confundir igualdad de hash con autenticación.** Los recibos deben verificarse con clave independiente y protegida.

## 5. Aprobación de seguridad y autorización
Matriz P0: autenticación de extremo a extremo, ACL por expediente, aislamiento entre procesos y bases, cifrado de reposo y tránsito, control de secretos y rotación, auditoría inmutable o anclada, preservación/retención, copia de seguridad/restauración, revisión normativa chilena de documentos reservados, Human Gate.
**Dos autorizaciones distintas:** aprobación técnica de pruebas sintéticas y autorización posterior para incorporar expedientes reales, expresamente documentada por el responsable competente.
No basta que CI esté verde para una aprobación de seguridad.

## Dictamen de esta intervención
- [V] Precedente: GitHub Actions #480, 56/56 pruebas de motor local.
- [V] Se han incorporado código y nuevos tests sintéticos de recibos a PR #37, **sujetos a CI y revisión adicional**.
- [ND] D1 remota aislada creada o ensayada.
- [ND] Cloudflare Access real / D06 integrado de extremo a extremo.
- [ND] Conversaciones reales A y B ejecutadas con el servicio FABLE.
- [ND] Aprobación de seguridad y autorización final.

**Prohibiciones vigentes:** sin merge a main, sin despliegue en producción, sin bases o expedientes reales, READY_FOR_CASES=false.
