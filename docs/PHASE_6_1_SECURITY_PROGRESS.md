# FASE 6.1 — cifrado y antirreplay, implementación candidata

Ámbito: feature/production-ready. No desplegado. Sin datos reales ni cambios de flags.

## Cifrado

ENCRYPTION_MASTER_KEY es un secret Cloudflare de 32 bytes aleatorios representados por exactamente 64 caracteres hexadecimales. No se deriva del secreto OAuth, no se versiona ni se registra su valor. src/at-rest.js implementa AES-256-GCM, IV aleatorio de 96 bits, tag de 128 bits y AAD con versión, almacén y ubicación del registro. No hay fallback a texto claro ni al formato antiguo. Una clave ausente/malformada o un ciphertext/contexto alterado bloquean la operación.

KV: gdPut/gdGet cifran estado OAuth, identidades, credenciales y recibos sintéticos. El bootstrap administrativo escribe el mismo formato mediante sealAtRest y exige la clave antes de operar. Los tokens CSRF de navegador siguen separados del almacenamiento.

D1 sintético: payload_json, result_json y actor_sub se cifran antes del INSERT; triggers y auditoría reciben actor cifrado. Las lecturas y recibos se descifran con AAD ligado a caso/estado/revisión u operación. El fingerprint de petición usa HMAC con subclave HKDF separada. Un POST verifica el estado previo antes de escribir para rechazar una clave incorrecta sin mutación. CAS e idempotencia siguen en la transacción SQL original.

Los IDs de enrutamiento explícitamente sintéticos, revisiones, fechas, checksums del ciphertext y estructura SQL quedan visibles para indexación/CAS/auditoría. No se habilita almacenamiento D1 de expedientes reales. Los datos Docs de Drive y el backend Durable Object no se migran ni se certifican cifrados por este cambio.

## Nonces

El primer commit usaba SQLite en Python. Ahora el Bridge exige la vinculación D06_NONCES a D1 y consume el nonce firmado tras el PASS autenticado del verificador, antes de devolver PASS al frontal. INSERT con PRIMARY KEY y ON CONFLICT DO NOTHING permite exactamente un ganador; no hay SELECT previo ni dependencia de KV. Solo se almacenan digest del principal+nonce y expiración, sin token ni identidad en claro.

Python conserva su defensa SQLite local y ventana máxima de 60 segundos; la garantía entre instancias en el camino Worker → Bridge → Python procede de D1. Una llamada administrativa directa al host Python sigue dependiendo de su SQLite y no certifica antirreplay global. La consistencia eventual de KV no es aceptable para una exclusión de replay y no se utiliza aquí. Todas las instancias Bridge deben compartir la misma base D1; bases distintas no comparten exclusión.

La tabla no borra nonces automáticamente. Planificar limpieza autenticada de entradas expiradas con retención conservadora y monitorización; no reutilizar tokens ni trasladar tráfico a una base vacía.

## Validación y despliegue pendiente

Pruebas: cifrado/descifrado, IV distinto, clave/contexto incorrectos, 32 manipulaciones de ciphertext, lectura y escritura D1 con clave errónea sin mutación, SQL injection, nonce/timestamp/firma/hash alterados, replay concurrente y persistencia D1 entre reemplazos de instancia. JWT RS256/AUD/issuer/exp ya era validado internamente y conserva sus pruebas.

Antes de desplegar: crear el secret dedicado, aplicar 0007_d06_nonces.sql en staging, verificar binding D06_NONCES, planificar migración/exportación privada y restauración de registros heredados (incluidos backups y auditoría inmutable), y ejecutar E2E remoto de este nuevo SHA. Los registros anteriores se rechazan; no se migran silenciosamente ni se reescribe auditoría histórica. Conservar las claves anteriores bajo custodia para restauración; rotar la clave maestra requiere un plan de recifrado, no solo cambiar el secret.

Esta implementación y su CI no acreditan activación remota, migración completada ni seguridad absoluta. Siguen pendientes revisión independiente del hardening, recuperación de claves, pruebas de carga, retención de nonces, privacidad y controles completos de producción.
PROMOTE=false
readyForCases=false
RELEASE_STATUS=VALIDATION_PENDING
