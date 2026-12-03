# FABLE RAZONA — revisión de memorias (2026-11-04)

**Rama:** `remediation/cloudflare-and-validation`  
**Estado:** VALIDATION_PENDING — **NO LISTO PARA PRODUCCIÓN**. `READY_FOR_CASES=false`.

## Arquitectura observada
1. El Worker frontal (`src/d07-worker.ts`) intercepta `/api/d07/memory`, autentica mediante `authorizePrincipal`, exige mediación D06 y selecciona el proveedor por `D07_STORAGE_KIND`. No debe utilizarse un error de Drive para recurrir silenciosamente al almacenamiento local.
2. Con `GOOGLE_DRIVE`, `src/d07-drive-gateway.ts` valida origen, política, identidad Access, ACL del servidor, expediente `case_id`, contexto `state_id`, documento y pestaña; invoca `GoogleDriveMemoryStorage`. En producción sintética solo admite `FABLE-TEST-PROD-2026` y `FABLE-TEST-STATE-2026`.
3. El proveedor Drive/Docs (`src/d07-google-drive.mjs`) almacena el estado del contexto en un documento vinculado por ACL. La lectura recupera `content` y revisión nativa. La escritura exige revisión lógica y nativa, y devuelve recibo con comprobación de lectura.
4. Con el adaptador sintético Durable Object (`src/d07-memory.ts` y `d07-storage-worker/src/index.ts`), el estado se conserva por identificador de archivo en SQLite del objeto durable. La revisión nativa condiciona escrituras; los recibos se conservan por operación y se verifican con HMAC.
5. La asociación memoria/expediente es por `case_id` + `state_id` y ACL autorizada, no por inferencia semántica. No se acredita un motor de recuperación semántica, indexación vectorial ni memoria conversacional automática.

## Corrección realizada
Se reforzó la validación del POST del gateway Drive: se exige la presencia de los seis campos obligatorios y se rechaza contenido JSON superior a 64 KiB antes de solicitar credenciales o contactar Google. Se añadieron pruebas de contrato en `tests/memory-contract.test.mjs`.

## Qué se revisó
- Selección de backend, autenticación, mediación y ACL.
- Contratos GET/POST de lectura y escritura; referencias de expediente/contexto.
- Control de concurrencia, recibos y respuestas de error sin filtración de secretos.
- Persistencia mediante Docs y Durable Objects a nivel de implementación.

## Límites y pruebas pendientes
- Las pruebas nuevas son **estáticas/de contrato**, no E2E. No se ha ejecutado en esta intervención una suite local ni remota: **PASS no acreditado**.
- Ejecutar `npm ci && npm run check && npm test && node --test tests/memory-contract.test.mjs` en la rama y conservar logs sin secretos.
- En staging aislado, probar: escritura/lectura, reinicio y persistencia, recuperación por contexto, revisión conflictiva, reintento idempotente, ACL cruzada, usuario sin permiso, OAuth vencido, documento ausente, límite de tamaño y fallo del proveedor.
- Verificar la creación/consulta administrativa de expedientes con fixtures sintéticos; los archivos examinados no acreditan por sí solos esos flujos completos.
- El E2E productivo sintético existente requiere autorización independiente y documento inicial nuevo. No reutilizar el mismo fixture después de una escritura.
- Google Docs almacena JSON legible por el proveedor; no se acredita cifrado aplicativo en reposo.
- Certificación real de Cloudflare Access, SHA remoto, secretos y seguridad final siguen pendientes.

## Criterio de aceptación
No habilitar expedientes reales hasta contar con resultados reproducibles, revisión humana, certificación de Access, validación de persistencia y autorización expresa. No modificar `READY_FOR_CASES` por aprobar pruebas sintéticas.
