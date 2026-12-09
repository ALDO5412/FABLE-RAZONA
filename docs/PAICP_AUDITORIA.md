# PAICP: auditoría inicial y candidato aislado

Base auditada: [PR39](https://github.com/ALDO5412/FABLE-RAZONA/pull/39),
`231e7e43ecdbd231dce3829ee14aef61def8bd9e`. Mantiene estado de borrador.
Esta rama no autoriza producción, expedientes reales ni cambios del verificador.

## Inventario técnico y brechas

| Componente | Reutilización y límite constatado |
|---|---|
| MEMORY_V2 `service.ts` y D1 | Una base y un contrato: ACL por expediente, AES-GCM, recibos HMAC, CAS, operaciones inmutables y relectura. En modo *solo sintético*. La recuperación de contexto topa en 100 registros y no da una instantánea global atómica; una nueva conversación no la invoca automáticamente. El contrato genérico no admite expedientes ni texto reservado. No usar la memoria POSIX de referencia ni la ruta antigua. |
| Acceso y D06 | La ruta canónica exige Cloudflare Access y una autorización D06 vinculada a actor, caso, permisos, nonce, política y solicitud exacta. El candidato no modifica esta mediación, bindings ni rutas. En la [auditoría de Cloudflare](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/47650791402/job/146086120976) faltan bindings privados y digest independiente acreditado. El [ensayo remoto de autenticación](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/47650791402/job/146086121159) no pasó la vigencia del JWT. Un CI verde local no subsana esto. |
| Motor jurídico | El `FableGuard` canónico ya valida clases de afirmaciones, evidencia, ámbito temporal, citas y recibos. Las referencias y los recuentos estructurales no sustituyen la recuperación de la norma real, su vigencia ni la revisión del fondo. No se crea un segundo motor. |
| DATA | `FABLE-DATA/1` con identidad, solicitud y respuesta vinculadas; operaciones Decimal existentes. El candidato no duplica cálculos ni cambia la valoración jurídica. El contrato de referencia de conciliación TS es sintético y no prueba pagos. |
| M01 | No existe inventario integral con acreditación de cobertura y OCR. El candidato controla denominador, documentos, páginas, hash, folio impreso, originales, procedencia, clasificación y revisión de duplicidades. No ejecuta OCR ni autentica las referencias declaradas. |
| M02/M10 | Se agrega checkpoint TEST interno de digests sobre el mismo servicio; no se incorpora otra tabla. Permite reanudar bloques ordenados y reproduce conflictos/reintentos. No es persistencia de todo el conocimiento ni scheduler de expedientes reales. |
| M03–M07 | Se comprueban relaciones declaradas entre evidencia, premisas, hipótesis, citas, DATA y alegaciones favorables/desfavorables. No garantiza descubrir por sí solo todo hecho o descargo ausente del universo declarado. Falta un adaptador operativo que produzca y reconcilie las matrices completas, cronología e intervinientes. |
| M08–M09 | Este candidato distingue insuficiencia, cobertura incompleta, contradicciones pendientes y validación pendiente. No habilita cierre definitivo. Aún falta la atestación independiente a todo el paquete PAICP, no solo que un recibo legal D06 diga PASS. |

## Manual de integración interno

`checkpointPaicp(env, principal, identidad, init|advance)` y
`resumePaicp(env, principal, caso, estado, manifestSha256)` son APIs **internas**,
sin nueva ruta ni acción HTTP. El servidor conserva autorización y ACL.
Solo se admiten `TEST-*` y `TEST-PAICP-*`. La API genérica rechaza
escrituras de ese espacio. El primer checkpoint es la revisión 1 del
almacén, revisión interna 0. Avanzar exige operación idempotente,
manifest vigente y bloque exacto; cita la revisión D1 observada.
Tras un corte, releer el estado/recibo por la interfaz interna y continuar
con el primer bloque pendiente. Nunca reemplazar el manifest bajo el mismo
estado. Una reasignación del universo requiere nuevo plan auditado.
Límite de 96 bloques por plan (no de fojas). No guardar originales,
texto personal ni texto del caso en el checkpoint.

El control `assessPaicp` compone cobertura y referencias a partir de un
checkpoint ya verificado por el anfitrión. Devuelve brechas estructurales.
Los estados de cierre definitivo quedan reservados, no se alcanzan en
esta rama. Un resumen de insuficiencia no atribuye responsabilidad.

## Aceptación que sigue pendiente

1. Verificar D06 en un destino aislado, incluidos identidad del artefacto,
   autenticación vigente, enlace privado y prueba reproducible anti-autovalidación.
2. Vincular a una revisión verificable las huellas de inventario, cobertura,
   documentos, matriz de evidencia, cálculo DATA y resultado exacto.
3. Probar el motor integrado contra interrupciones y una restauración real,
   con manifiesto aprobado, recibos y trazas sin material reservado.
4. Completar las 500 pruebas por categoría; los fixtures no acreditan OCR,
   lectura jurídica ni tratamiento de un caso real.
5. Ejecutar los doce entregables de RE 1625/2026 solo en un entorno
   institucional autorizado, con originales de solo lectura, sin
   transferencia a GitHub o CI, y con revisor independiente. El Worker
   sintético vigente no es ese entorno. Cero ingestiones reservadas aquí.

Todas las banderas operacionales del mandato permanecen falsas.
