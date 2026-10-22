# Reconciliación técnica — candidata, no desplegada

Fecha: 22-10-2026. Estado: VALIDATION_PENDING / NO APTO PARA EXPEDIENTES.
Base examinada: PR #3, SHA 7e6740d108c1eb957b62e7dd5425a8138c1f07ad.
Plugin fuente: 4.3.1, pluginrel_6abbb63b10608191945bf95ecfbb3d54.

## Cambios implementados
- Worker 0.3.2-rc.1: versión alineada en package, lock y fuente version.ts; test de coherencia.
- JSON null/array y versiones fuera del rango entero seguro se rechazan expresamente.
- Migración 0003 elimina los triggers sintéticos duplicados; conserva los eventos históricos y los triggers generales. No se aplicó a recursos remotos.
- CI de evidencia corre en PR y deja artefactos, sin escribir en su propia rama. El control de secretos condiciona también el upload.
- Despliegue STAGING solo manual en la candidata; no se ejecutó.
- Plugin candidato 4.3.2-rc.1: estado, sesión y política alineados, referencias anteriores preservadas en history. No publicado; release_id nuevo no asignado.
- StateStore relee bytes de disco, elimina hashes autorreferenciales, rechaza reutilización inmediata de operation_id con otro payload.
- Recibos de salida final requieren verificador conectado por el host y vínculo a case_id/state_id/output_sha256. La CLI, sin ese verificador, bloquea finales.
- Human Gate vinculado también a state_id.

## Alcance y límites
La suite local D1 usa SQLite de workerd con persistencia en disco y reemplazo del runtime. No prueba D1/KV remoto, Access real, Drive ni continuidad entre conversaciones.
El almacén Python es LOCAL_SYNTHETIC, no un backend productivo. Su idempotencia cubre el último operation_id; un retry antiguo no se declara resuelto.
La verificación de recibos no impone que todos los conectores de ChatGPT atraviesen el runtime.
Los catálogos jurídicos permanecen sin aprobación acreditada. No se modificó ningún CASE_STATE.
El plugin-candidate es un overlay de archivos sobre la release fuente: no es un plugin completo independiente. Los archivos omitidos se conservan al preparar una publicación autorizada.
No se sustituyeron los documentos maestros de Drive ni se promovió el canon. Se propone el siguiente estado coordinado para revisión.

## Matriz de estado
| Componente | Identidad | Estado |
|---|---|---|
| Índice Drive | 4.1.0-RC2 | histórico desalineado; actualización pendiente |
| STATE MASTER Drive | 4.2.7 | histórico desalineado; actualización pendiente |
| Plugin actual observado | 4.3.1 / pluginrel_6abbb63b10608191945bf95ecfbb3d54 | identidad recuperada; no prueba runtime |
| Plugin candidato | 4.3.2-rc.1 | fuente reparada; NOT_PUBLISHED |
| Política candidata | 4.3.2-rc.1 | referencia local probada; mediación universal NOT_TESTED |
| Worker candidato | 0.3.2-rc.1 | fuente reparada; no desplegada |
| Persistencia remota/E2E | sin atestación | NOT_TESTED |
| Catálogos jurídicos | aprobación no acreditada | bloquean conclusión categórica |
| Promoción | sin acta nueva | VALIDATION_PENDING |

## Próximo paso dependiente
Validar el punto de entrada real y realizar pruebas sintéticas en entorno autorizado: Access con dos identidades, D1/KV remoto, restauración, Drive con requiredRevisionId y readback, Chat A → Drive → Chat B. Cada puerta exige evidencia propia. Una fusión o publicación no constituye esa evidencia.

## Fuentes
- https://github.com/ALDO5412/FABLE-RAZONA/pull/3
- https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/39669588032
- https://docs.google.com/document/d/1ory8NKo4h8sdJQ_kBqegWZrWOfuu_WGRyUi23Te5iQI/edit
- https://docs.google.com/document/d/1Gx9iJwfL_4y6FXyNbbTOscX8mpWQwqvHEOa65eGJru0/edit
- https://drive.google.com/file/d/1CK-csGY_coL2D-BaLQ9-hcQJ84i3N97d/view
- Plugin Creator: lectura del plugin_id plugins_6ab2f754d3d08191bc54ee2e54ed7a78, release indicada arriba. Metadatos y archivos se contrastaron antes de preparar la candidata.

## Validación ejecutada
- npm ci y npm run check: PASS.
- npm test: 51/51, 0 fallos; incluye SQLite persistente local.
- Python unittest: 52/52, 0 fallos.
- Wrangler staging --dry-run: PASS, sin despliegue.
- Evidencias: repair-worker-tests.txt, repair-plugin-tests.txt y repair-compile.txt.
