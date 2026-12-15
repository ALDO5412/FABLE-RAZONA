# FABLE RAZONA — Estado y ruta crítica para el cierre definitivo

Fecha de auditoría: 2026-10-26 (America/Cayenne).
Repositorio: ALDO5412/FABLE-RAZONA.
Rama: `integration/staging-deploy`.
Fuente auditada: commit `671aed71b5a53f1740f20cf748fd4a2e51dac88f`.
**Dictamen vigente: NO APTO para expedientes reales. RELEASE_STATUS=VALIDATION_PENDING.**

## 1. Alcance y evidencia

Esta auditoría usa únicamente código, pruebas y documentos del repositorio. No usa el historial del chat ni maestros Drive como evidencia. No se inspeccionó Cloudflare ni Google en vivo. El despliegue de tres Workers informado por el operador no acredita su configuración efectiva, su correspondencia con este commit ni un flujo funcional completo.

El clon Git solicitado se intentó, pero falló: primero red/DNS y después el gestor de credenciales Git/MSYS de Windows. Se continuó por el conector GitHub, fijando las lecturas de código al SHA anterior y reconstruyendo una copia de trabajo de 114 archivos de texto fuera de docs/evidence. Esa copia permite ejecutar las pruebas; no se presenta como un clon Git con historial. No se modificaron fuentes del runtime para esta auditoría.

Fuentes principales:

- [DEFECT_REGISTER.md](../DEFECT_REGISTER.md) y [FINAL_ACCEPTANCE.md](../FINAL_ACCEPTANCE.md): defectos, severidades y condiciones originales.
- [D08_VERSION_MATRIX.md](D08_VERSION_MATRIX.md): versión candidata y reconciliación.
- [FASE7_GOOGLE_DRIVE_PLAN.md](FASE7_GOOGLE_DRIVE_PLAN.md) y [FASE7_GOOGLE_DRIVE_IMPLEMENTATION.md](FASE7_GOOGLE_DRIVE_IMPLEMENTATION.md): distinguir propuesta, proveedor implementado e integración pendiente.
- [RESUMEN_PARA_ALDO.md](../RESUMEN_PARA_ALDO.md), [FASE6_SECURITY_AND_REMOTE_TESTS.md](FASE6_SECURITY_AND_REMOTE_TESTS.md) y [REMOTE_EXECUTION_UNATTENDED.md](REMOTE_EXECUTION_UNATTENDED.md): intentos remotos y sus límites.
- [D05_DEPLOYMENT_GUIDE.md](D05_DEPLOYMENT_GUIDE.md), [D06_IMPLEMENTATION.md](D06_IMPLEMENTATION.md), [GUIA_CLOUDFLARE_ACCESS.md](GUIA_CLOUDFLARE_ACCESS.md), código y tests citados abajo.

**Corrección respecto del resumen anterior:** el HEAD ya incorpora un proveedor Drive/Docs TEST con transporte HTTP real. FASE 7 no está ausente por completo; tampoco está terminada. DEFECT_REGISTER y RESUMEN no incorporan todo ese avance. Esta hoja de ruta no cambia retroactivamente sus resultados.

## A. Dashboard de estado

La categoría indica el principal trabajo restante. COMPLETADO significa código y pruebas locales satisfactorios, no aceptación productiva. Una fila puede tener dependencias adicionales, indicadas expresamente.

| ID | Prioridad | Estado actual | Evidencia y lo que falta exactamente |
|---|---|---|---|
| D01 | P1 | 🟡 PENDIENTE REMOTO | Idempotencia durable, replay y CAS implementados en 0005/handler sintético; pruebas locales pasan. Falta ejecutar scripts/test-remote-d1.js contra D1 staging y conservar evidencia. Ese ensayo no prueba el flujo D07/Drive. |
| D02 | P1 | 🟡 PENDIENTE REMOTO | Guardas de revisión, INSERT fraccional, REPLACE y rollback probados localmente. Falta comprobar esquema/triggers y ejecutar los asserts en D1 remoto; no aplicar migraciones sin control previo. |
| D03 | P1 | ✅ COMPLETADO | migrations/0006_audit_immutability.sql bloquea UPDATE, DELETE y sustitución ordinaria de auditoría; regresión local satisfactoria. Garantía limitada a DML: un administrador con DDL puede retirar triggers. La existencia de esos triggers en el D1 desplegado debe acreditarse con D05/D01. |
| D04 | P1 | 🟡 PENDIENTE REMOTO | src/index.ts exige sub/email/exp y valida RS256, issuer y audience; tests firmados locales pasan. Falta verificar Access efectivo, identidad autorizada, expiración y denegaciones remotas. |
| D05 | P0 | 🟡 PENDIENTE REMOTO | Configuración de tres Workers y builds locales disponibles. Falta inventario autenticado de deployments, SHA/configuración, bindings, D1/KV aislados, servicios y pruebas positivas/negativas. Infraestructura levantada no equivale a runtime acreditado. |
| D06 | P0 | 🔴 PENDIENTE CÓDIGO | Mediación obligatoria y verificador Python existen y pasan localmente. Falta protocolo/emisor remoto que vincule la petición a sus headers efectivos en Cloudflare, sin aproximar el hash; host Python HTTPS y transporte efectivo no acreditados. Falta smoke frontal positivo y denegaciones sin efectos. |
| D07 | P0 | 🔴 PENDIENTE CÓDIGO | src/d07-google-drive.mjs ya implementa proveedor v2 TEST, Docs CAS y recibos Drive; 11 tests con mocks pasan. El frontal sigue en contrato v1/Durable Object. Faltan gateway v2 privado, OAuth staging, credenciales cifradas, vínculo de identidades, ACL/política efectiva, bootstrap TEST, recuperación y E2E real. |
| D08 | P1 | ⚪ PENDIENTE HUMANO | Matriz y propuesta existen: FABLE 4.3.2-rc.1, Worker 0.3.2-rc.1, Python 4.3.2rc1. Falta aprobar identidad objetivo, resolver residuos activos, generar manifiesto/atestación de release, conciliar maestros con revisión/readback y verificar publicación real autorizada. No basta uniformar números; hay trabajo técnico después de la decisión. |
| D10 | P1 | 🟡 PENDIENTE REMOTO | sub firmado se propaga al ledger/trigger y se ignora actor_sub del cliente en el circuito local probado. Falta demostrar el actor Access efectivo por la ruta remota, incluyendo ACL y recibo del futuro proveedor v2. |
| D11 | P1 | ⚪ PENDIENTE HUMANO | Falta evidencia aprobatoria de catálogos y revisión documental/jurídica vinculada al producto exacto; no se acredita aprobación por declaraciones en documentos ni por tests. |
| D12 | P1 | ⚪ PENDIENTE HUMANO | Falta revisión técnica independiente por auditor distinto sobre el candidato final y sus evidencias. Esta auditoría de estado no sustituye esa revisión ni cierra D12. |
| D13 | P1 | 🟡 PENDIENTE REMOTO | Script D1/clon y prefijo KV sintético probado localmente, pendiente ejecución remota con pausa efectiva y credencial. Además falta diseñar/implementar y ensayar recuperación de KV de autenticación, D07 Durable Object y Drive según alcance final; el script actual no acredita esos almacenes. |

**Balance: 1 completado localmente, 6 pendientes remotos, 2 pendientes de código y 3 pendientes humanos. Los 3 P0 siguen abiertos.** D09 no forma parte de las doce filas solicitadas; el registro conserva la discrepancia histórica 119 frente a inventario 115/115, sin afirmar que falten cuatro archivos. No debe borrarse de la trazabilidad.

## B. Cuatro bloqueos críticos

### 1. D06: la ruta autorizada no tiene éxito remoto acreditado

src/d06-mediation.ts calcula requestDigest sobre método, URL, headers efectivos y cuerpo; solo excluye el JWT Access y la propia atestación. El emisor offline no conoce necesariamente los headers incorporados por Cloudflare. Hace falta un protocolo autenticado y reproducible que observe el contexto correcto, o retenga la misma petición mientras se emite su atestación. No se soluciona desactivando D06, quitando headers sin análisis ni publicando solamente el Bridge. También falta acreditar el host Python/emisor y el transporte privado. Sin esto, incluso OAuth y Drive pueden permanecer correctamente denegados.

### 2. D07: proveedor implementado, recorrido completo ausente

GoogleDriveMemoryStorage usa requiredRevisionId, separa revisión lógica/nativa y conserva recibos firmados en Drive. Sin embargo, src/d07-worker.ts llama a handleD07Memory y src/d07-memory.ts usa GatewayMemoryStorage v1; src/d07-storage.ts solo declara LOCAL_SYNTHETIC/CLOUDFLARE_DURABLE_OBJECT. No hay conexión productiva al proveedor v2. Cambiar el rótulo del backend no constituye integración.

El proveedor rechaza casos fuera de TEST y requiere Doc autorizado preexistente, una sola pestaña y ledger inicial. También falla cerrado al alcanzar 256 KiB de estado/ledger; faltan protocolo de archivo y operación sostenida si el alcance lo exige. La rotación de la clave HMAC con recibos antiguos necesita un plan verificable. Estos límites deben resolverse o quedar explícitamente acotados en la aceptación, sin habilitar casos reales por retirar la guarda TEST.

### 3. D05/D01/D02/D04/D10/D13: falta evidencia remota y recuperación completa

Los arranques fallidos por token/mantenimiento no ejecutaron los asserts remotos: son NOT_TESTED, no fallos de SQL ni PASS. El documento de implementación FASE 7 añade intentos bloqueados por esbuild/dependencias ausentes; tampoco son ensayos remotos. Resolver dependencias y credenciales es prerrequisito, no aceptación.

D1 administrativo y KV sintético son circuitos distintos de Access → D06 → D07 → Docs. D13 actual restaura clones y preserva el origen; no cubre KV de autenticación completo, el Durable Object ni Drive. Cada almacén necesario requiere recuperación ensayada y verificable.

### 4. D08/D11/D12: aceptación y autoridad aún abiertas

El candidato no publicado no hereda automáticamente la aprobación del plugin 4.3.1 ni de maestros históricos 4.2.7/RC2. Se necesita identidad exacta de artefactos/configuración, revisión independiente y aprobaciones documentales/jurídicas. Los tests locales no autorizan expedientes reales. La aceptación debe describir el sistema efectivamente desplegado y validado.

## C. Plan de acción: próximas cuatro sesiones/hitos

### Paso 1 — Técnico: completar D06 e integrar el proveedor Drive existente

Responsable: desarrollo; Aldo confirma identidad Google y destino TEST antes de operaciones externas.

1. Versionar el protocolo D06 para contexto efectivo y emisión autenticada; probar manipulación de URL/headers/cuerpo, actor, política, vencimiento, replay y ausencia de efectos tras denegación. Preparar host/emisor Python HTTPS sin exponer claves a clientes.
2. Conservar el proveedor Drive v2 e implementar gateway privado/service binding y recorrido frontal v2 después de Access, D06, ACL y política de destinos. No pasar file_id, URL o principal confiable desde el body.
3. Implementar OAuth exclusivo de staging, almacén privado cifrado/renovación/revocación, vínculo Access↔Google y bootstrap de Docs TEST autorizados. Resolver incompatibilidad de contratos v1/v2 y formatos de identidad.
4. Completar recuperación/rotación de recibos y tratamiento del límite del ledger; definir recuperación por almacén y restricciones del piloto.

Salida: código integrado con tests de ruta completa, CAS, reintentos y fallos; npm ci, npm run check, npm test y tres dry-run satisfactorios. Solo TEST. No declarar Drive remoto validado por mocks.

### Paso 2 — Pruebas: acreditar Cloudflare y Google reales en staging

Responsable: operador autorizado y desarrollo; requiere paso 1 para el E2E positivo. Los ensayos administrativos D1 pueden adelantarse cuando sus prerrequisitos estén listos.

- Obtener credencial administrativa temporal mediante canal privado, permisos específicos de D1/KV/Workers y dependencias instaladas. Confirmar cuenta/recursos TEST y pausa real antes de restauración. No usar claves D06/D07 como token API.
- Ejecutar `node scripts/test-remote-d1.js --execute`.
- Tras pausa efectiva, ejecutar `node scripts/backup-restore-remote.js --execute --maintenance-confirmed`. Conservar IDs de clones y evidencias; no ampliar su PASS a otros almacenes.
- Registrar deployment IDs, commit/artefactos, política/hash y bindings efectivos de los tres Workers y del host; excluir recursos productivos.
- Ejecutar E2E frontal con Access/D06: Chat A escribe TEST en Drive; Chat B, con sesión nueva, recupera el mismo estado/recibo. Verificar independientemente identidad, actor, revisión, contenido y campos preservados.
- Ensayar escritores simultáneos, edición externa, revisión obsoleta, revocación, mezcla de casos, timeouts antes/después de CAS, respuesta perdida y replay tras perder cachés. Probar recuperación de Drive/DO/KV requerida por el alcance final.

Salida: informes fechados con resultados y evidencias por defecto. Un 200 aislado, una sonda healthz o un script D1 no cierran D06/D07.

### Paso 3 — Seguridad: verificar Access y secretos efectivos

Responsable: Aldo/administrador. Es prerrequisito del piloto remoto, aunque se enumera como tercer hito.

- Aplicar/verificar Allow solo para Aldo, sin Bypass ni reglas amplias; cubrir hostname, alternativas y previews, o deshabilitarlos. Mantener backends privados.
- Comprobar issuer/AUD efectivos y coherencia con staging; probar acceso de Aldo y rechazo de identidad ajena, JWT ausente/vencido/incorrecto. Un 403 de D06 tras autenticarse no es PASS del flujo.
- Verificar aplicación efectiva de la rotación de claves antes expuestas, coordinación host/Bridge/frontal y compatibilidad de recibos históricos. El workflow actual usa secretos y workflow_dispatch: el aviso antiguo de push automático en D08 quedó superado en código; no así la necesidad de acreditar rotación.
- Comprobar mínimos permisos OAuth/ACL por caso, cifrado, revocación y política de destinos. Al terminar, revocar el token API temporal y retirar su secreto; borrar un secreto no revoca el token.

Salida: evidencia de configuración y pruebas positivas/negativas sin registrar tokens, cookies, claves ni contenido reservado.

### Paso 4 — Cierre: expediente técnico para firma de Aldo

Responsables: auditor independiente y Aldo. Se ejecuta sobre el candidato final, después de las reparaciones.

Entregar un paquete con: commit exacto y hashes de artefactos/política, deployment IDs/configuración efectiva, versión de cada componente, matriz D01–D13 actualizada, evidencia remota/E2E/recuperación, riesgos y alcance permitido, revisión técnica independiente D12, catálogos y revisión jurídica/documental D11.

Aprobar la reconciliación D08 y ejecutarla con concurrencia nativa y readback cuando corresponda; conservar historia y asignar solo IDs de publicación realmente obtenidos. Resolver cualquier hallazgo del auditor y repetir las pruebas afectadas antes de firmar.

Actualizar FINAL_ACCEPTANCE con dictamen sustentado en esas evidencias y aprobación humana verificable ligada al producto exacto. **La autorización expresa de promoción productiva y de uso con expedientes reales es una puerta separada.** Mientras falte cualquier P0/P1 exigido, mantener NO APTO / VALIDATION_PENDING y memoria real deshabilitada. No convertir una aceptación de piloto TEST en aceptación de expedientes.

## 2. Verificación ejecutada para esta hoja de ruta

Sobre la copia de código del commit auditado, sin cambios de runtime:

| Comprobación | Resultado de esta auditoría |
|---|---|
| npm ci | PASS; instalación desde lock. |
| npm run check | PASS para frontal, D06 Bridge y D07 Storage. |
| node --test tests/d07-google-drive.test.mjs | 11/11 PASS; transporte Google simulado. |
| npm test | 94/94 PASS, cero omitidas, tras configurar D06_PYTHON al intérprete disponible. |
| Wrangler dry-run staging frontal / d06_bridge / d07_storage | 3/3 PASS; sin despliegue. |
| Cloudflare autenticado, OAuth/Docs reales, E2E remoto y restauración remota | NOT_TESTED en esta auditoría. |
| Revisión independiente D12 y aprobación humana final | NOT_TESTED en esta auditoría. |

El primer npm test produjo 89/94 PASS y cinco fallos al intentar ejecutar el alias python de Windows (EACCES). Se localizó el intérprete disponible y se repitió la suite completa con D06_PYTHON: 94/94 PASS. No se cambió código para obtener ese resultado. Los avisos de Wrangler sobre entornos y bindings no heredados no impidieron el build y no prueban configuración remota.

Las 83 pruebas del resumen previo son un resultado histórico; las 94 actuales incluyen las 11 nuevas del proveedor Drive. No se ejecutó en esta auditoría una suite Python independiente completa ni pruebas de navegador adicionales.

## 3. Ruta crítica y condición de término

**Contexto D06 reproducible + integración Drive v2 → Access/credenciales efectivos → E2E y recuperación remotos → revisión independiente y reconciliación → aceptación humana y promoción expresamente autorizadas.**

Access puede prepararse en paralelo al desarrollo; los ensayos D1 pueden adelantarse. Ninguna ejecución administrativa sustituye el E2E. No se fija fecha de cierre sin resolver los prerrequisitos externos.

La publicación de este documento solo deja una hoja de ruta versionada. No cierra defectos por sí misma, no modifica maestros Drive, no despliega Workers y no emite APTO.
