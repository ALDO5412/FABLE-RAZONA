# Reparación técnica — 2026-10-28

RELEASE_STATUS=VALIDATION_PENDING. Integración remota BLOQUEADA. Sin certificación FASE 4.
Repositorio exclusivo: ALDO5412/FABLE-RAZONA; rama integration/staging-deploy.
Base examinada: `4b1df6686b28aa3509bfb7c040db3f9d23840244`.

## Cambios verificables

- Regeneración de `deploy/worker.js`, que estaba atrasado: ahora exige `exp` en JWT,
  mediación D06 y vínculo OAuth al principal, igual que las fuentes actuales. Prueba
  firmada comprueba rechazo sin expiración y sin atestación D06. No desplegado a producción.
- Construcción reproducible con `npm run build:dashboard`; validación automática de
  divergencias en CI y staging. CI también se ejecuta en pushes a la rama de integración.
- Wrangler 4.151.3 → 4.154.0 y workers-types 5.20261019.1 → 5.20261028.1.
  El primer intento de actualización reveló peer incompatible; se alinearon ambos
  paquetes sin `--force` ni `--legacy-peer-deps`. Lock actualizado.
- Bootstrap conserva el ciphertext anterior del vault en KV staging y comprueba su
  lectura antes de sustituirlo. Respaldo fallido bloquea la sustitución. No se modifican
  secretos seguros ni se publican sus valores. Validación local; ejecución remota pendiente.
- Reportes `step-*.json` saneados con run, intento, commit y código cerrado de error.
  Los fallos de preflight dejan evidencia sin cuerpos de respuesta ni credenciales.
- Consolidación de configuración staging y documentación de entrada; cachés Python
  excluidos de Git. Historial, migraciones y evidencias conservados.

## Evidencia y límites

Ver [pruebas](REPAIR_TEST_REPORT_20261028.md), [limpieza](CLEANUP_REPORT_20261028.md)
y [componentes](COMPONENT_INVENTORY.md). Los commits y runs de la revisión publicada
se registran en el informe de pruebas; el SHA base no identifica las correcciones.

Run remoto iniciado con maintenance=STAGING_ONLY, bootstrap_drive_vault=true,
run_d1=true, run_recovery=false, rotate_receipt_key=false, después de confirmación
expresa del titular de que todos los escritores/clientes staging estaban pausados.
Run: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40663935244
Job: 122733572302. Resultado FAIL de preflight:
`GOOGLE_REFRESH_HTTP_400_INVALID_GRANT`.

Se comprobaron firma Access y las pruebas previas; Google rechazó el refresh grant.
Python remoto, creación de Doc, bootstrap, despliegues y E2E quedaron SKIPPED.
No se ejecutaron D1 ni recuperación remotos. El error no determina si el token está
revocado, caducado, mal copiado o pertenece a otro cliente. Repetir sin cambiar la
credencial no lo corrige. No corresponde agotar tres intentos por un prerrequisito
externo que no es un defecto de código; los reintentos por código quedan limitados a tres.

## Intervención humana para el bloqueo observado

Renovar consentimiento OAuth offline de la cuenta autorizada con el mismo cliente web
de staging, scopes mínimos openid/email/drive.file; comprobar el intercambio refresh
y guardar exclusivamente el refresh token en GitHub Secrets → GOOGLE_REFRESH_TOKEN.
Nunca enviarlo por chat. Conservar D06, Access y la clave del vault; no rotarlos para
resolver este rechazo. Tras ello, repetir el workflow y evaluar cada gate nuevo: no se
garantiza ausencia de bloqueos posteriores al punto que no pudo ejecutarse.

Segunda ejecución sobre correcciones publicadas: run 40666578033, commit
`c905a9d9610c81ca631c0b3eefb42adc542f2479`, mismo rechazo OAuth. Los controles
previos (incluidos bundle/audit y 116 pruebas) pasaron; bootstrap y deploy SKIPPED.
Artefacto de fallo descargado, digest verificado y JSON conservado en
`docs/evidence/repair-20261028/remote-step-preflight.json`. CI técnica independiente
40665326301 PASS en el mismo commit. PR de revisión en borrador:
https://github.com/ALDO5412/FABLE-RAZONA/pull/10 . No merge automático.

## Pendientes

| Control | Estado de esta revisión |
|---|---|
| Chat A → Drive → Chat B remoto | NOT_TESTED; preflight OAuth bloqueado |
| Identidades humanas distintas / aislamiento remoto | NOT_TESTED; pruebas locales disponibles |
| Reinicio de Worker / recuperación remota | NOT_TESTED; persistencia local de servicios cubierta |
| D01/D02/D03/D10 administrativos remotos | NOT_TESTED; SQL/identidad local cubiertos |
| D05/D06/D07 infraestructura integrada | Abiertos hasta evidencia remota |
| D13 KV autenticación / DO / Drive integral | No acreditado por el ensayo sintético D1/KV |
| ChatGPT y plugin publicado | NOT_TESTED; HTTP sintético no equivale a dos chats reales |
| D08/D11/D12 | Solo estrategia, sin ejecución ni promoción |

## Estrategia preparada, no ejecutada

- D08: inventariar release de manifest local/remoto, skill, runtime y STATE MASTER
  Drive; comparar contra una única release candidata, diseñar compatibilidad y rollback;
  obtener aprobación autenticada y crear validación vinculada antes de promover.
- D11: congelar catálogo cerrado versionado; vincular cada autorización externa a
  case_id/state_id/action/release/hash, probar rechazo por ausencia, expiración y replay;
  presentar evidencia al Fiscal antes de activar decisiones críticas. Sin cambiar catálogos ahora.
- D12: entregar diff, evidencia y límites a auditor independiente del implementador;
  exigir revisión de segregación, concurrencia, inyección, recuperación y gates;
  registrar hallazgos y aprobación verificable. No se sustituye por una segunda lectura propia.

No se alteraron FABLE ELÉCTRICO, expedientes, maestros Drive, plugin publicado ni producción.
No se creó `FASE4_INTEGRATION_CERTIFIED.md` porque faltan las pruebas remotas obligatorias.

Actualización tras nueva autorización expresa de refresh: tercer run 40667896348
(commit f411285) vuelve a fallar GOOGLE_REFRESH_HTTP_400_INVALID_GRANT.
Recibo del artefacto 12807730006 verificado y conservado como
`docs/evidence/repair-20261028/remote-refresh-attempt3.json`. No hubo bootstrap
ni despliegues. El consentimiento OAuth autenticado en Google sigue pendiente.

Continuación técnica: commit 72fef99 añade diagnóstico Access/Python sin Google
ni despliegue. Suite local ampliada: 119 PASS. CI Node 22 40668946888: PASS.
Diagnóstico remoto 40668968744: Access PASS, Python FAIL por PYTHON_VERIFY_HTTP_401;
deploy SKIPPED. El rechazo de transporte Python es un segundo bloqueo independiente
del grant Google. Recibo verificado y límites en ACCESS_PYTHON_DIAGNOSTICS.md.
Render está disponible como plugin, pero no conectado; se ofreció conexión para
inspeccionar el servicio sin pedir claves por chat. D06 integrado sigue abierto.

Revisión del PR: se detectó conflicto add/add únicamente en staging-deploy.yml
con el commit de main 3871b42, que había registrado una copia anterior del
workflow. Se incorporó ese historial en integración mediante 09c2436,
conservando el workflow reparado; los árboles antes/después son idénticos
(`c84dbe3b4e2e6f7d496b8e494cd4cc5f4384bedc`). main no se modificó ni se
fusionó el PR. Respaldo previo verificado: before-main-sync.bundle, junto al
respaldo inicial. CI 40669601687 PASS sobre f384809, mismo árbol de código.

Revisión adicional de recuperación: defecto D18 reproducido y corregido. El estado
previsto completo se autentica antes de CAS con intención HMAC separada del recibo;
la conciliación rechaza contenido y hashes manipulados conjuntamente. Operaciones
antiguas completas siguen siendo compatibles; pendientes sin intención autenticada
requieren conciliación externa. npm ci, typecheck y suite ampliada 124 PASS;
dry-run frontal staging PASS. Sin deploy ni validación remota de D18.
Detalles y compatibilidad: D07_WRITE_INTENT_HARDENING.md.
