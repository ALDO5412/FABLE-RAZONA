# Integridad de recuperación D07 — defecto D18

Alcance: proveedor TEST de Google Docs v2; sin despliegue, datos reales ni promoción
de release. RELEASE_STATUS=VALIDATION_PENDING.

## Defecto reproducido

Después de un CAS confirmado en el servidor pero con respuesta perdida, aún puede
faltar el archivo de recibo. El reintento encuentra operation_id en el Doc y
reconcilia. Antes de esta reparación comparaba el contenido con content_sha256 del
mismo ledger mutable, y campos preservados con preserved_fields_sha256 también
mutable. Un editor del Doc podía modificar datos y el hash correspondiente entre
el commit y el reintento. La recuperación podía firmar un nuevo PASS_READBACK para
ese estado alterado, conservando el request_sha256 de la solicitud original.

Se reprodujo con MockGoogle: afterCasTimeout, edición de contenido y actualización
de content_sha256, seguido de la misma solicitud. La prueba esperaba rechazo y
falló con `Missing expected rejection.`. No se ensayó el ataque contra recursos
remotos o expedientes. Evidencia anterior: write-intent-before.txt.

## Reparación

Antes del CAS se firma mediante HMAC el estado completo previsto: contenido,
campos preservados, ledger anterior, actor, timestamps y operación nueva. La firma
se almacena como intent_signature en la operación. Su dominio explícito
FABLE_D07_WRITE_INTENT_V1 y su vínculo a case_id/state_id/file_id/tab_id separan
esa evidencia del recibo final. Se usa la clave privada de recibos ya existente;
no se incorpora un secreto nuevo ni se cambia la clave.

Para firmar se excluye únicamente la propia intent_signature de la operación
final, evitando circularidad; las firmas previas forman parte del ledger firmado.
La recuperación sin recibo verifica esa intención completa antes de generar uno.
Modificar conjuntamente datos y sus hashes ya no produce evidencia válida.
El preflight, Access/D06/ACL, requiredRevisionId, logical_revision, operation_id,
lectura posterior y creación idempotente del recibo conservan sus controles.

Una firma de intención no es un recibo de persistencia: se genera antes del CAS y
no demuestra que se haya guardado. PASS_READBACK sigue requiriendo lecturas reales
del adaptador y del recibo. En estas pruebas el adaptador es sintético; no se
declara que Google remoto haya persistido el estado.

## Compatibilidad y límite de recuperación

- Operaciones antiguas completas: sus recibos firmados siguen verificándose y
  devolviéndose en replay. No se reescriben ni migran archivos antiguos.
- Operaciones nuevas pendientes: la intención válida permite conciliar tras un
  reinicio sin segundo CAS ni cambio de operation_id.
- Operaciones antiguas pendientes sin firma de intención: RECONCILIATION_REQUIRED.
  No se certifica retroactivamente su integridad leyendo el propio documento.
- Intención presente pero alterada: INVALID_WRITE_INTENT. No se publica recibo.

Para una operación antigua pendiente se requiere conciliación administrativa con
evidencia externa confiable y la revisión nativa correspondiente; no eliminar el
ledger, cambiar operation_id, rotar claves o crear un recibo manual para sortear
el bloqueo. Esta revisión no ejecuta esa conciliación ni modifica estados remotos.

## Verificación

Pruebas de ataque: contenido + hash alterados; campos preservados + hash alterados;
actor, updated_at, saved_at y propiedades adicionales del ledger; eliminación de
firma; intento de reutilizarla en otro archivo o dominio. Todos bloquean
la emisión del recibo. Se prueba además compatibilidad de recibos anteriores,
replay histórico, CAS concurrente y recuperación legítima ya existentes en la suite.
Suite ampliada: 124 PASS. Resultados y CI: REPAIR_TEST_REPORT_20261028.md.

D18 queda reparado en código y verificado localmente; D07 integrado sigue abierto
hasta E2E remoto. Los bloqueos Google INVALID_GRANT y Python HTTP 401 permanecen.
