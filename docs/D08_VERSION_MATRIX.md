# D08 — Matriz de identidad, versiones y compatibilidad

Fecha: 2026-10-23. Repositorio: `ALDO5412/FABLE-RAZONA`.
Rama: `integration/staging-deploy`. Objetivo de reconciliación solicitado por Aldo: **FABLE `4.3.2-rc.1`**.

**FASE 5 documental: matriz y propuesta terminadas. D08: conciliación propuesta; promoción y actualización de maestros pendientes.**

## 1. Corte y significado de la evidencia

El corte auditado es el commit **`99fe8c4497dd9a4fcf985c454f79a089c769a4fe`**, HEAD remoto leído antes de crear este documento. Se enumeró su árbol completo, sin truncamiento: **141 archivos**. Se reconstruyó una copia aislada y se comprobó cada blob contra su SHA Git; no se usó como autoridad el checkout anterior con cambios locales.

En las tablas, `B` significa ese SHA completo. Identifica el **commit que contiene la fuente examinada**, no el commit de publicación de un plugin ni el deployment efectivo de Cloudflare. Los SHA externos no presentes en las fuentes se indican como **ND**, sin inventarlos. Los enlaces de fuentes Git están fijados a B.

- **Candidato:** así lo declara el contenido; no implica instalación ni publicación.
- **Vigente en código:** valor utilizado por la fuente de B; no acredita runtime remoto vigente.
- **Histórico:** declaración preservada, fechada o referencia a release anterior; no se promueve por esta matriz.
- **ND:** no determinado mediante las fuentes examinadas. Las referencias a Drive son evidencia secundaria del repositorio; no se releyeron maestros remotos en esta fase.

[V] Se verifican las declaraciones de los archivos. [I] Las recomendaciones son propuestas de ingeniería. No se actualizan maestros, versiones, políticas, secretos o recursos remotos con este documento.

## 2. Matriz principal

| Componente | Versión declarada | Commit SHA | Estado | Fuente |
|---|---|---|---|---|
| Paquete Node del Worker | `0.3.2-rc.1` | B | Candidato; manifiesto actual en código | [package.json](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/package.json), campo `version` |
| Lock del Worker, raíz y paquete raíz | `0.3.2-rc.1` en ambos campos | B | Candidato; coherente con package.json | [package-lock.json](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/package-lock.json), `version` y `packages[""].version` |
| Identidad ejecutable del Worker | `0.3.2-rc.1` | B | Candidato; constante vigente en código | [src/version.ts](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/src/version.ts), `WORKER_VERSION` |
| Bundle versionado del Worker | `0.3.2-rc.1` | B | Artefacto candidato; su presencia no acredita el despliegue | [deploy/worker.js](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/deploy/worker.js), `WORKER_VERSION` |
| Manifest del plugin candidato | `4.3.2-rc.1` | B | Candidato | [plugin-candidate/.codex-plugin/plugin.json](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/.codex-plugin/plugin.json), `version` |
| Estado del candidato | `4.3.2-rc.1` | B | Candidato; `canonical=false`, `VALIDATION_PENDING`, `NOT_PUBLISHED`, `candidate_release_id=null` | [plugin-candidate/ESTADO_FABLE.json](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/ESTADO_FABLE.json), `package_version` y `policy_version` |
| Inicialización de sesión candidata | `4.3.2-rc.1` | B | Candidato; release ID no asignado | [plugin-candidate/SESSION_INIT.md](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/SESSION_INIT.md), título y texto de estado |
| Declaración de canon candidata | `4.3.2-rc.1` | B | Candidato; explícitamente no publicado | [plugin-candidate/README_ESTADO_CANONICO.md](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/README_ESTADO_CANONICO.md), título y estado |
| Distribución Python `fable-safety-runtime` | `4.3.2rc1` | B | Candidato; representación Python de `4.3.2-rc.1`, ya explicada por el cierre previo | [plugin-candidate/runtime/pyproject.toml](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/runtime/pyproject.toml), `project.version`; [docs/CLOSURE_20261022.md](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/docs/CLOSURE_20261022.md) |
| Política del runtime Python | `4.3.2-rc.1` | B | Candidato; valor vigente en código | [plugin-candidate/runtime/policy.json](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/runtime/policy.json), `policy_version`; [core.py](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/runtime/fable_runtime/core.py), `Policy.policy_version` |
| Política exigida por mediación D06 | `4.3.2-rc.1` | B | Candidato; coincide con policy.json | [src/d06-mediation.ts](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/src/d06-mediation.ts), `D06_POLICY_VERSION` |
| Descripción del módulo Python activo | `FABLE 4.2` | B | Referencia histórica residual en un archivo activo; corregir docstring | [plugin-candidate/runtime/fable_runtime/__init__.py](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/runtime/fable_runtime/__init__.py), primera línea |
| Plugin registrado, según auditoría previa | `4.3.1` | ND para el commit de esa release; evidencia en B | Histórico: identidad registrada reportada por las fuentes, no revalidada ahora | [RELEASE_COMPATIBILITY.md](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/RELEASE_COMPATIBILITY.md); README candidato identifica la misma fuente |
| Índice maestro de Drive, según registro | `4.1.0-RC2` | ND para Drive; evidencia en B | Histórico; reconciliación pendiente, sin lectura remota actual | [plugin-candidate/ESTADO_FABLE.json](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/ESTADO_FABLE.json), `documentary_canon.index`; [docs/RECONCILIATION_20261022.md](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/docs/RECONCILIATION_20261022.md) |
| STATE MASTER de Drive, según registro | `4.2.7` | ND para Drive; evidencia en B | Histórico; no existe archivo STATE_MASTER en el árbol Git auditado | [plugin-candidate/ESTADO_FABLE.json](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/ESTADO_FABLE.json), `documentary_canon.state_master`; [RELEASE_COMPATIBILITY.md](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/RELEASE_COMPATIBILITY.md) |
| Estado histórico archivado desde el paquete 4.3.1 | `4.2.7` | B; commit de la release histórica ND | Histórico; `canonical=true` pertenece a esa copia, no al candidato | [plugin-candidate/history/4.3.1_ESTADO_FABLE.json](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/history/4.3.1_ESTADO_FABLE.json), `release` |
| Canon histórico archivado desde el paquete 4.3.1 | `4.2.7`; anterior `4.2.6`; referencia antigua `4.2.1` | B; commits de releases ND | Histórico; el nombre `4.3.1_` indica procedencia del archivo, no su declaración interna | [plugin-candidate/history/4.3.1_README_ESTADO_CANONICO.md](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/history/4.3.1_README_ESTADO_CANONICO.md) |
| Cadena de releases preservada | `4.2.4` → `4.2.5` → `4.2.6` → `4.2.7` | B; commits de releases ND | Histórico | [plugin-candidate/history/4.3.1_ESTADO_FABLE.json](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/history/4.3.1_ESTADO_FABLE.json), `completed` y `source_refs` |
| Inicialización de sesión histórica | `4.3.0+anti-hallucination` | B; commit de release histórica ND | Histórico; conservar sin reemplazar por la candidata | [plugin-candidate/history/4.3.1_SESSION_INIT.md](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/history/4.3.1_SESSION_INIT.md), campo `version` |
| Worker observado en registro del 20-10-2026 | `0.3.1` | ND para deployment; evidencia en B | Histórico; valor aportado por operador, no versión remota actual acreditada | [docs/VERIFICACION_20261020.md](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/docs/VERIFICACION_20261020.md) |

La release fuente identificada por los documentos es `pluginrel_6abbb63b10608191945bf95ecfbb3d54` (`4.3.1`). Ese identificador **no** es un commit Git ni un release ID de `4.3.2-rc.1`. No existe en los archivos examinados una identidad publicada del candidato que permita declarar su promoción.

El README histórico también conserva las etiquetas `RC1`, `RC2` y `RC3` sin una SemVer completa en esa mención; no se les atribuye una versión ampliada que el archivo no declare.

## 3. Identificadores que no deben convertirse a la versión del producto

| Componente | Versión/identificador declarado | Commit SHA | Estado | Fuente |
|---|---|---|---|---|
| Reglas de memoria del proyecto | `2026-10-20.1`; `schemaVersion=1` | B | Vigente en código; versión documental independiente | [src/project-memory.ts](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/src/project-memory.ts) |
| Configuraciones Wrangler base y staging | `compatibility_date="2026-10-01"`; sin versión de producto propia | B | Vigentes en código para destinos distintos | [wrangler.toml](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/wrangler.toml); [wrangler.staging.toml](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/wrangler.staging.toml) |
| Plantilla de staging | `compatibility_date="2026-10-01"`; sin versión de producto | B | Ejemplo; declara `main="src/index.ts"`, distinto del staging real `src/d07-worker.ts` | [config/wrangler.staging.example.toml](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/config/wrangler.staging.example.toml) |
| Protocolo verificador D06 | `d06-1` | B | Vigente en código; no es la versión del paquete | [src/d06-mediation.ts](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/src/d06-mediation.ts); [mediation.py](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/plugin-candidate/runtime/fable_runtime/mediation.py) |
| Gateway D07 y migración del Durable Object | `schema_version=1`; `d07-sqlite-v1` | B | Vigentes en código; identificadores de protocolo/esquema | [d07-storage-worker/src/index.ts](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/d07-storage-worker/src/index.ts); wrangler.staging.toml |
| Backends D06/D07 | Sin SemVer independiente declarada en sus entrypoints | B | Candidatos vinculados al commit del repositorio | [d06-bridge-worker/src/index.ts](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/d06-bridge-worker/src/index.ts); d07-storage-worker/src/index.ts |
| Runtime Python requerido / imagen base | `>=3.10` / `python:3.12-slim-bookworm` | B | Restricción de plataforma / etiqueta de contenedor; no versión FABLE | pyproject.toml; [d06-bridge-worker/Dockerfile.python](https://github.com/ALDO5412/FABLE-RAZONA/blob/99fe8c4497dd9a4fcf985c454f79a089c769a4fe/d06-bridge-worker/Dockerfile.python) |

Dependencias declaradas en `package.json` y resueltas en `package-lock.json` (B):

| Dependencia | Rango/versión declarada | Versión resuelta |
|---|---|---|
| jose | `^5.10.0` | `5.10.0` |
| TypeScript | `^5.8.3` | `5.9.3` |
| esbuild | `0.28.2` | `0.28.2` |
| Wrangler | `4.151.3` | `4.151.3` |
| @cloudflare/workers-types | `5.20261019.1` | `5.20261019.1` |
| Miniflare, transitiva | No declarada directamente | `5.20261019.1-beta` |
| workerd, transitiva | No declarada directamente | `1.20261019.1` |

El workflow de validación declara además `playwright@1.56.1` en `.github/workflows/validate.yml`. `docs/DEPLOY_VERSION.md` registra históricamente Node `v22.16.0`, npm `10.9.2` y Git `2.47.3`; son herramientas de aquella sesión, no versiones oficiales de FABLE ni del entorno actual.

## 4. Diagnóstico de D08

1. [V] El grupo candidato plugin/estado/sesión/política ya apunta a `4.3.2-rc.1`. El runtime Python declara `4.3.2rc1`; el cierre del 22-10-2026 explica la equivalencia de representación.
2. [V] El Worker ya es coherente internamente: package, ambos campos del lock, fuente y bundle declaran `0.3.2-rc.1`. `tests/version.test.mjs` compara manifiesto, lock y fuente.
3. [V] Existe deriva descriptiva en el docstring activo `FABLE 4.2`. No demuestra que el código ejecute aquella release: la política efectiva en fuente es `4.3.2-rc.1`.
4. [V] Las copias archivadas desde el paquete 4.3.1 contienen declaraciones internas 4.2.7 y 4.3.0+anti-hallucination. Están en `history/`; reescribirlas borraría trazabilidad.
5. [V] Los archivos de estado reconocen canon remoto no conciliado y candidato no publicado. [ND] Esta fase no determina el contenido actual de Drive, el plugin instalado ni el SHA de los tres deployments efectivos.
6. [V] La plantilla staging conserva un entrypoint anterior. No debe presentarse como equivalente a la configuración de integración de tres Workers sin actualizarla o marcarla explícitamente como ejemplo legado.

## 5. Propuesta de reconciliación hacia FABLE 4.3.2-rc.1

### Identidad oficial común con componentes explícitos

[I] Adoptar **`4.3.2-rc.1` como identidad objetivo de la release FABLE**, manteniendo explícitos `worker_version=0.3.2-rc.1`, `python_distribution_version=4.3.2rc1`, `verifier_version=d06-1`, revisiones de esquema y fechas de compatibilidad. La propuesta ya estaba anticipada en `docs/CLOSURE_20261022.md`: componentes distintos no requieren números idénticos.

Que todos los documentos apunten a una release común no exige sustituir cada cadena de versión por la misma. `4.3.2-rc.1` conserva su naturaleza de candidata mientras falten publicación, evidencia y aprobación; llamarla objetivo oficial no la convierte en producción.

| Archivo/ámbito | Cambio propuesto | Condición y criterio de aceptación |
|---|---|---|
| Nuevo manifiesto de identidad de release, por ejemplo `release-manifest.json` | Registrar `release_version=4.3.2-rc.1`, versiones de componentes y referencias verificadas de fuentes, política y artefactos | Es una propuesta de archivo, no existe en B. Usar el commit de la fuente auditada y generar la atestación de publicación desde el commit final, sin autorreferenciar su SHA. No inventar release ID o deployment ID. |
| README principal, README canónico candidato y SESSION_INIT candidato | Referenciar la misma identidad FABLE y el manifiesto, manteniendo versión de cada componente y los límites `VALIDATION_PENDING` | Un lector debe distinguir objetivo candidato, release fuente e instalación efectiva sin ambigüedad. |
| `plugin-candidate/ESTADO_FABLE.json` | Mantener `package_version` y `policy_version`; añadir vínculos al manifiesto/evidencias aprobadas cuando existan | No cambiar `canonical`, `candidate_release_id`, `deployment_status` o `documentary_canon.reconciled` por simple sustitución de texto. |
| `plugin-candidate/runtime/fable_runtime/__init__.py` | Corregir el docstring residual a la identidad candidata o a una descripción sin número duplicado | Sin cambiar el comportamiento de seguridad. |
| pyproject.toml y política | Mantener representación Python `4.3.2rc1` y política `4.3.2-rc.1`; comprobar correspondencia automáticamente | Si cambia cualquier byte de policy.json, recalcular su SHA y actualizar/verificar el pin D06 de forma coordinada. No tocar política solo para uniformar rótulos. |
| package.json, package-lock.json, src/version.ts, deploy/worker.js | Mantener por defecto versión propia del Worker y vincularla a la release FABLE en el manifiesto | Si se decide renumerar también el Worker a `4.3.2-rc.1`, hacerlo como decisión explícita de versionado: actualizar los cuatro soportes, regenerar lock/bundle y validar. Ese cambio no se implementa aquí. |
| wrangler.staging.toml y plantilla example | Mantener fechas, migraciones y destinos; conciliar la plantilla con el entrypoint y bindings actuales o marcarla como legado | No sustituir compatibility_date por una SemVer, no renombrar migraciones existentes ni alterar la configuración de producción para maquillar alineación. |
| RELEASE_COMPATIBILITY.md y MASTER_DOCUMENT_RECONCILIATION.md | Referenciar esta matriz y la identidad objetivo, conservando observaciones históricas fechadas | Añadir una actualización fechada, sin reescribir pruebas antiguas como si acreditaran la candidata. |
| Índice Drive / STATE MASTER / registro de validación | Incorporar una sección coordinada de release objetivo `4.3.2-rc.1` y versiones de componentes, estado de validación y evidencias | Requiere lectura actual, aprobación vinculada al producto exacto, control de revisión nativo y lectura posterior. No se ejecuta en esta tarea; versiones actuales remotas siguen ND. |
| `plugin-candidate/history/*` y registros históricos | Preservar íntegros; enlazar desde la matriz como historia | No cambiar referencias antiguas a `4.3.2-rc.1` ni reutilizar un release ID histórico para la candidata. |

### Criterios para cierre integral de D08

- Todas las referencias activas de identidad FABLE resuelven a la release objetivo y a versiones explícitas de componentes.
- Candidato, histórico e instalación efectiva están separados; no quedan rótulos activos engañosos como el docstring residual.
- El manifiesto y los controles automáticos verifican correspondencia Node/Python/política; la identidad de lo desplegado se liga a SHA y artefactos efectivamente observados.
- Los maestros se actualizan solo con aprobación y concurrencia nativa, y se comprueba readback; la historia permanece intacta.
- La publicación autorizada del plugin proporciona un release ID real, verificado posteriormente. Hasta entonces permanece `null`/`NOT_ASSIGNED`.
- La limitación D06 de headers efectivos y el smoke remoto **NOT_TESTED** siguen visibles; la conciliación de versiones no resuelve ese defecto arquitectónico ni habilita expedientes reales.

## 6. Validación de esta entrega y deudas observadas

La única modificación publicable de FASE 5 es **este documento**. El inventario y sus versiones se contrastaron con B; los SHA de blobs se verificaron al reconstruir los 141 archivos. Se ejecutaron instalación desde lock, TypeScript, suite de Workers y compilaciones dry-run en esa copia aislada; el resultado se registra en la entrega de esta fase. No se incorporan al commit los cambios pendientes del checkout anterior.

Resultados: `npm ci --offline` **PASS**; `npm run check` **PASS**; `npm test` **77/77 PASS**, cero fallos y cero omitidas; `wrangler deploy --dry-run` **PASS** para frontal, `d06_bridge` y `d07_storage`. Las pruebas requirieron permiso de red para loopback: el primer intento recibió EACCES del entorno, y la repetición con dicho permiso pasó completa. Se comprobaron además los enlaces del inventario, las declaraciones de versión y la ausencia de espacios finales en el documento. No se ejecutó nuevamente la suite histórica POSIX del plugin Python; este resultado no la presenta como aprobada en Windows.

No se modificó `main`, no se desplegó a Cloudflare, no se publicó el plugin ni se actualizaron maestros Drive. El usuario confirmó la eliminación de `Codex-Deploy` y `CLOUDFLARE_API_TOKEN`; se registra como declaración humana, sin inspección independiente de secretos.

Hallazgo operativo concreto: `.github/workflows/staging-deploy.yml` en B se activa con push a esta rama, depende del token eliminado y contiene valores literales de claves internas D06/D07. Sus valores no se reproducen aquí. Requiere una reparación separada: retirar literales, rotar las claves afectadas coordinando emisor/verificador/almacén y, para la clave de recibos, planificar compatibilidad con recibos existentes. El borrado del token de despliegue no revoca esas claves internas. La publicación documental puede activar ese workflow y su fallo por credencial ausente no debe confundirse con un fallo de versiones.

**Cierre del alcance solicitado: matriz y propuesta documentadas y publicables. No se declara ejecutada la reconciliación canónica ni levantado el dictamen VALIDATION_PENDING.**
