# FASE 7 — Plan para Drive canónico y continuidad verificable

Fecha: 2026-10-23. Estado: **PROPUESTA / NO IMPLEMENTADA / PENDIENTE LUZ VERDE DE ALDO**.
Alcance inicial: staging, identidades verificadas y referencias TEST. Ninguna habilitación de expedientes reales, publicación de plugin o actualización de maestros se presume autorizada.

## 1. Punto de partida verificado

- `/api/d07/memory` pasa por Access y D06, y el adaptador D07 utiliza un servicio de almacenamiento con bytes, revisión y recibos.
- `StorageKind` en `src/d07-storage.ts` solo admite `LOCAL_SYNTHETIC` y `CLOUDFLARE_DURABLE_OBJECT`. Cambiar una etiqueta a GOOGLE_DRIVE no crea el proveedor ni acredita CAS.
- `d07-storage-worker` conserva estados y recibos en SQLite dentro de un Durable Object. Esa continuidad no cumple por sí sola la exigencia de Drive del dictamen.
- `src/google-drive.js` contiene OAuth con `drive.file`, pero fija origen/callback de producción y no debe reutilizarse tal cual en staging. Su existencia tampoco lo convierte en el proveedor D07.
- `plugin-candidate/runtime/fable_runtime/drive_contract.py` contiene helpers sin red para `requiredRevisionId` y recibos; no es un adaptador remoto.
- La skill FABLE exige Drive canónico, aislamiento, concurrencia nativa, lectura posterior, recibo verificable y conciliación de versiones antes de promoción. La memoria de expedientes sigue deshabilitada según `src/project-memory.ts` y `docs/MEMORY.md`.

## 2. Arquitectura propuesta

```mermaid
flowchart LR
    A[Cliente humano TEST] --> B[Frontal staging: Access y ACL]
    B --> C[D06: verificación obligatoria]
    C --> D[Gateway privado Drive]
    D --> E[OAuth y política de destinos]
    D --> F[Coordinador Durable Object]
    D --> G[Drive API: identidad y archivos]
    D --> H[Docs API: CAS de estado]
    G --> I[Drive canónico: CASE STATE y recibos]
    H --> I
    I --> J[Readback y recibo firmado]
    J --> B
```

Los nuevos componentes son propuestas, no servicios desplegados. Mantener el gateway detrás de service bindings, sin URL o file_id seleccionable por un cliente. El frontal resuelve el mapeo autorizado `principal_sub + case_id + state_id → file_id`.

Drive conservará estados y evidencias persistentes. SQLite del coordinador solo almacenará exclusión de procesos, outbox y localizadores técnicos recuperables; no será un segundo canon de hechos de expediente. Los recibos definitivos también se conservarán en Drive. Si no puede verificarse Drive, no se servirá una copia SQLite como memoria acreditada.

## 3. Identidad Google y permisos mínimos

[I] Para la cuenta personal de Aldo, comenzar con OAuth de usuario y consentimiento explícito, no con delegación de dominio o una service account asumida disponible. Separar cliente OAuth, callback y credenciales de staging. Verificar identidad Google y enlazarla explícitamente con la identidad humana Access; los sub de ambos emisores no se presumen iguales.

Evaluar `drive.file` como mínimo: cubre archivos creados o abiertos/compartidos con la aplicación mediante el flujo correspondiente; no concede acceso automático a todo Drive ni a todos los hijos de una carpeta. Para el piloto, crear archivos sintéticos propios de la aplicación. El acceso a archivos maestros existentes necesita selección/permiso verificado, no ampliar el scope silenciosamente. [Scopes oficiales](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).

El gateway guardará refresh tokens cifrados en un almacén privado de credenciales, separados de estados y logs; access tokens solo durante su uso. Rotación, revocación y desconexión deben bloquear lectura/escritura sin filtrar información. Nunca incluir secretos en GitHub artifacts o recibos. La política deberá autorizar específicamente el destino Drive/Docs elegido sin habilitar APIs externas arbitrarias.

## 4. Modelo documental y concurrencia

[I] Primera opción: un Google Doc de estado por pareja caso/estado, con un bloque de texto JSON controlado, identidad explícita y marcadores durables de operación. Los documentos de evidencia permanecen separados. No fijar carpetas o IDs reales hasta obtener autorización y lectura efectiva.

Leer con Docs API incluyendo todas las pestañas; verificar extracción completa y la identidad del bloque autorizado. La petición `documents.get` permite incluir contenido de tabs; su forma concreta debe quedar probada en el adaptador. [Lectura oficial](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents/get).

Para escribir, releer y obtener la revisión actual. Enviar un único `documents.batchUpdate` que cambie el estado y agregue el marcador `operation_id/request_hash/receipt_file_id` con `writeControl.requiredRevisionId` de esa lectura. Una revisión obsoleta debe bloquear la operación. No usar `targetRevisionId`, que puede reconciliar con cambios ajenos, ni sustituir CAS por una relectura seguida de PATCH. Docs admite `drive.file` entre sus scopes de autorización. [Contrato oficial de escritura](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents/batchUpdate).

Una operación sobre texto/metadata de Drive no se declara condicional por observar un campo `version`. Si se elige un archivo JSON binario en vez de Docs, exigir prueba específica de su precondición nativa de actualización y del conflicto antes de habilitar escrituras; de lo contrario, `FAIL_SAFE_CONCURRENCY`. La referencia de `files.update` se consulta para diseñar el transporte, no como evidencia de que cualquier PATCH ya sea CAS. [Drive files.update](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/update).

## 5. Contrato de estado propuesto

Separar como mínimo:

| Campo | Función |
|---|---|
| schema_version | Identidad de estructura, separada de la release de software. |
| case_id / state_id | Identidad exacta del expediente y estado; TEST en piloto. |
| file_id / mime_type / tab o región | Identidad nativa resuelta por el servidor. |
| logical_revision | Contador de negocio controlado por el protocolo. |
| native_revision_before/after | Evidencia opaca de la escritura nativa; no asumir que es un contador permanente. |
| operation_id / request_sha256 | Idempotencia y detección de reuso con intención diferente. |
| actor_sub | Identidad Access verificada, sin copiar una afirmación del body. |
| created_at / updated_at | Campos preservados y tiempo de observación identificado. |
| content / preserved_fields | Cambios pretendidos y controles de identidad/preservación. |

Las propiedades personalizadas de Drive pueden ayudar a localizar operaciones, pero no sustituyen identidad, autorización ni exclusividad; duplicados o resultados ambiguos bloquean. No colocar datos sensibles innecesarios en nombres o propiedades. [Propiedades oficiales](https://developers.google.com/workspace/drive/api/guides/properties).

## 6. Idempotencia y fallos entre servicios

Drive/Docs, el coordinador y un archivo de recibo no forman una única transacción. El diseño debe reconocer y ensayar esta separación:

1. Validar Access, D06, ACL, política efectiva, caso/estado y permisos nativos.
2. Buscar operation_id en el estado/registro canónico. Mismo hash: recuperar recibo original; hash distinto: conflicto. Una lectura negativa de una búsqueda por propiedades no autoriza por sí sola repetir una creación ambigua.
3. Reservar un localizador determinista del recibo. Para un recibo JSON binario, evaluar IDs preasignados con Drive API y probar su creación/reintento; no asumir esa función para Google Docs nativos.
4. Releer estado y revisión, validar expected_revision y aplicar estado + marcador + localizador del recibo en el mismo batch CAS.
5. Releer el mismo Doc y comprobar identidad, avance lógico, contenido y campos preservados.
6. Crear el recibo firmado en Drive con el localizador acordado; releerlo y comprobar su firma y vínculo. Un objeto existente distinto produce conflicto; nunca sobrescribir el recibo original.
7. Solo después de ambos readbacks responder PASS. Si el recibo falla después del estado, responder resultado pendiente/ambiguo y reconciliar por operation_id, sin repetir el cambio de estado.
8. Mientras exista una operación comprometida sin recibo reconciliado, bloquear nuevas mutaciones del mismo estado. Tras reiniciar el coordinador, reconstruir la situación desde marcadores y recibos de Drive.

El éxito de una operación repetida no puede depender solo de una caché SQLite. Probar reintentos antiguos después de operaciones nuevas, además del último operation_id. No prometer exactly-once global entre objetos; la garantía es no duplicar el efecto canónico bajo el protocolo y fallar cerrado en ambigüedad.

## 7. Recibos y hashes sin inventar bytes nativos

Versionar el contrato `MemoryStorage` y los recibos para distinguir archivos binarios y documentos nativos. El contrato actual de `bytes_base64` y comparación estricta de revisión no se reutiliza sin adaptación para un Doc.

Un Google Doc no tiene un blob de bytes arbitrario al que asignar el hash del JSON local. Registrar `file_id`, revisión nativa observada, identidad de pestaña/región y definición de snapshot. Si se calcula SHA-256, identificar exactamente los bytes realmente recuperados, por ejemplo el texto de estado UTF-8 extraído con reglas versionadas, o un snapshot exportado explícitamente. Etiquetar ese hash como hash de esa representación; no como hash del documento nativo completo. Nunca hashear una proyección reconstruida y presentarla como bytes originales.

El recibo debe incluir operation_id, caso/estado/file_id, actor, revisiones antes/después, intención, saved_at/readback_at observados y controles de campos preservados. La representación y el alcance de cualquier snapshot/hash deben estar explícitos y firmados. Guardar recibo durable en Drive y verificarlo después de escribir.

La estabilidad y vigencia de los tokens de revisión deben ensayarse entre sesiones e identidades. No asumir que un token CAS equivale a una identidad eterna de versión. El GET deberá distinguir recibo histórico de escritura y evidencia fresca de lectura, sin alterar el recibo histórico ni fabricar equivalencias de revisiones. Si no se puede verificar esa correspondencia, mantener NOT_TESTED/FAIL_SAFE y bloquear la entrega acreditada.

## 8. Separación respecto de D06 y FASE 6

La deuda de hash HTTP de D06 sigue abierta: el frontal incluye headers de plataforma que un firmante offline no anticipa. Antes del smoke frontal end-to-end, diseñar y versionar un protocolo de contexto reproducible autenticado, o de retención de la misma petición hasta recibir la firma; no añadir un bypass para Drive.

Las pruebas D01/D02/D13 son de D1/KV. Aunque llegaran a PASS remoto, no demostrarían CAS de Docs, permisos Drive, recuperación de recibos Drive ni continuidad real por el frontal. Actualmente sus intentos remotos están bloqueados por credenciales y mantenimiento, según REMOTE_EXECUTION_UNATTENDED.md.

## 9. Entregables de implementación, tras luz verde

| Etapa | Entregable | Puerta de salida |
|---|---|---|
| 7A — Contrato y modelo de amenazas | ADR de Docs CAS, esquema/recibo versionados y mapa de destinos autorizados | Revisión de seguridad, aislamiento y límites; ninguna etiqueta GOOGLE_DRIVE sin capacidad acreditada. |
| 7B — OAuth staging | Cliente/callback propios, scopes mínimos, vinculación de identidad y revocación | Consentimiento real, cuenta correcta, sin rutas de producción reutilizadas. |
| 7C — Proveedor privado | Adaptador Drive/Docs, outbox recuperable y ledger canónico | Casos TEST, archivos nativos y CAS real; conflicto obsoleto probado. |
| 7D — Readback e idempotencia | Reconciliación después de cortes en cada etapa | Reintentos, reinicios, archivos duplicados, recibos faltantes y corrupciones fallan o se resuelven sin segunda mutación. |
| 7E — E2E y recuperación | Chat A/Chat B con sesiones nuevas y estado leído de Drive | Evidencia real, permisos de otra identidad, readback independiente y restauración ensayada. |
| 7F — Aceptación | Matriz D08 actualizada y revisión independiente | Aprobación vinculada a versión, commit, configuración y recursos exactos; sin habilitación automática de casos reales. |

Pruebas mínimas adicionales: dos escritores simultáneos, cambio manual externo entre read/write, pestaña inesperada, lectura parcial, revocación OAuth/Drive, timeout antes/después de CAS, pérdida de respuesta al crear recibo, replay tras perder toda caché del coordinador y mezcla de caso/estado/file_id. Probar también respaldo Drive con revisión nativa y lectura posterior; no confundirlo con exportar D1.

## 10. Decisión pendiente de Aldo

Dar luz verde **solo al desarrollo y piloto sintético** de FASE 7 bajo esta arquitectura, confirmar la identidad Google/destino de pruebas y las condiciones de revisión. No significa aceptar el sistema para expedientes ni promover el candidato `4.3.2-rc.1`.

Gates de esta entrega: investigación de fuentes/código **PASS**; diseño **PROPUESTO**; OAuth/CAS/Drive remoto/readback/E2E **NOT_TESTED**; escritura de casos y Human Gate de actos críticos **NOT_APPLICABLE** (no se elaboran actos de expediente); `RELEASE_STATUS=VALIDATION_PENDING`.
