# Informe técnico para ingeniería senior — FABLE RAZONA / OpenJarvis PR #35
Fecha: 2026-11-17. Alcance: rama aislada `audit/openjarvis-isolation-20261114`.
Estado: VALIDATION_PENDING; READY_FOR_CASES=false; PR Draft; NO MERGE / NO DEPLOY / NO EXPEDIENTES REALES.

## Resumen ejecutivo
[V] El run #32 https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/43995400228 aprobó inferencia local real con `SimpleAgent`, `sshleifer/tiny-gpt2`, contenedor sin red y caso sintético. Log: `model_executed:true`, `network_blocked:true`, `institutional_case_rejected:true`, `main_runner_blocked:true`.
[V] El run #30 falló por incompatibilidad de `huggingface-hub`; corregido en commit `7109fe9`.
[V] En commit `1a7786051610f05650f7fed57e06aba46615fdde` se añadió `set -euo pipefail` al paso Docker/tee y validación explícita de campos del JSON. Evita que un fallo de inferencia quede oculto por el éxito de `tee`. **Esta modificación requiere nuevo run CI; no acreditada aún.**

## Matriz P0 y criterios de cierre
| Control | Evidencia actual | Estado |
|---|---|---|
| Frontera sintética / ACL | Prueba de rechazo caso no sintético en run #32 | [V] parcial: ACL de prueba, no identidad institucional real |
| Ejecutador principal bloqueado | `run_openjarvis` levanta BoundaryError; log #32 | [V] experimental |
| Inferencia real | run #32; modelo público, CPU | [V] sintética |
| Sin red durante inferencia | `--network none`, prueba socket en run #32 | [V] dentro del contenedor |
| Mínimos privilegios | `--cap-drop ALL`, `no-new-privileges`, UID 65534 | [V] configuración; [ND] pruebas negativas completas |
| Lectura de ficheros | bind mounts de test/ACL/modelo readonly | [V] configuración; [ND] pruebas de denegación de lectura fuera de allowlist |
| Ejecución shell / syscalls | No hay herramientas de shell expuestas al agente SimpleAgent | [I] superficie reducida; [ND] sandbox seccomp/AppArmor verificado y prueba negativa |
| Integridad de modelo | SHA de revisión `5f91d94bd9cd7190a9f3216ff93cd1dd95f2c7be` en log #32 | [V] revisión registrada; [ND] hashes de pesos, SBOM y verificación de suministro |
| Integridad de upstream | Checkout a commit `3b1aa1792af41c5dfb14b31ed15a3d4573b58067` | [V] workflow; [ND] procedencia de imagen base por digest |
| Aislamiento de datos institucionales | no se montan carpetas de casos; solo test/ACL/modelo | [V] configuración; [ND] auditoría exhaustiva de secretos, entorno y runner |
| Auditoría transaccional y trazabilidad | JSON mínimo del E2E, artefacto Actions | [V] limitada a test; [ND] auditoría institucional inmutable |
| Cifrado real y gestión de claves | no participa en E2E | [ND] pendiente |
| Identidad, permisos y ACL servidor | ACL local `SyntheticACL` | [ND] pendiente de implementación y pruebas integradas |
| Firma, notificaciones, Human Gate | fuera de alcance del E2E | [ND] pendientes |
| Aprobación humana / despliegue | prohibidos por mandato; PR Draft | [V] política de trabajo; [ND] verificación de branch protections |

## Riesgos prioritarios
P0-1: ACL de prueba no sustituye autenticación/autoridades del servidor.
P0-2: falta acreditar aislamiento de filesystem/syscalls, gestión de secretos y ausencia de egress fuera del caso de prueba.
P0-3: suministro no plenamente reproducible: modelo identificado por revisión, no digest de cada peso; imagen base no fijada por digest.
P0-4: trazas y auditoría de producción, cifrado, firma y Human Gate no están implementados ni validados.
P0-5: el E2E actual prueba ejecución técnica, no exactitud jurídica, confidencialidad en casos reales ni aptitud productiva.

## Plan de cierre propuesto (requiere autorización técnica y pruebas)
1. Acreditar nuevo run del commit `1a778605...`, verificar artefacto JSON y logs.
2. Implementar test negativo de filesystem, capabilities y syscalls en contenedor; probar sin secretos, con inspección de montajes y red.
3. Fijar digest de imagen y hashes de archivos del modelo; generar SBOM y escaneo de dependencias.
4. Integrar identidad servidor, ACL de denegación por defecto y pruebas de autorización; nunca conectar expedientes reales antes de Human Gate.
5. Incorporar auditoría transaccional, cifrado real/gestión de claves, firma/notificaciones y validación jurídica separada.
6. Revisar con ingeniería senior y seguridad; mantener PR Draft y bloqueo principal hasta aprobación explícita.

## Dictamen
**NO APTO PARA PRODUCCIÓN / NO CIERRE INTEGRAL P0.** El E2E con modelo real está acreditado en run #32 bajo un alcance sintético; no existe fundamento para declarar completados todos los P0.


## Iteración P0 — contratos implementados, sin acreditación institucional (17-11-2026)
**No declarar cerrados P0-1 a P0-4.** Los siguientes cambios se mantienen en rama aislada y no habilitan endpoints ni ejecutor:
- P0-1: `experiments/openjarvis_adapter/server_gate.py`: autorización fail-closed con interfaz `InstitutionalTokenVerifier` y `ServerAuthorization`, validación de Bearer, principal y ACL antes de invocar. Tests negativos para token ausente, inválido, malformado, permisos insuficientes y expediente no sintético. **Pendiente:** localizar y conectar verificador institucional REAL y ACL del servidor existente; no se dispone de integración acreditada. Los dobles de prueba NO son autenticación institucional.
- P0-2: `envelope_crypto.py`: AES-256-GCM, nonce aleatorio, AAD de expediente y clave de datos envuelta mediante interfaz de KMS externo; no se almacena ni configura clave en código/variables de entorno. `test_openjarvis_p0_crypto.py` verifica round-trip, clave incorrecta y AAD incorrecto con KMS efímero exclusivamente de test. **Pendiente:** adaptador KMS institucional real, políticas de identidad, rotación, revocación, registro de key_id, reenvoltura y test de integración; sin este servicio NO se acredita gestión de claves real.
- P0-3: `audit_contract.py`: evento con `event_id`, `trace_id`, actor, caso sintético, timestamp UTC, resultado y duración; interfaz `AppendOnlyAuditSink` exige acuse durable. Tests de éxito, error y ausencia de acuse. **Pendiente:** sink remoto inmutable, permisos append-only segregados, retención/WORM, verificación de consulta por rol y pruebas de caída; el test usa un doble en memoria, NO un registro inmutable. La acción se ejecuta antes del acuse; por tanto, no hay garantía transaccional de auditoría previa a ejecución.
- P0-4: pruebas negativas de rechazo de contenido no sintético y flags de red/herramientas en `test_openjarvis_p0_contracts.py`; prueba de socket externo del E2E anterior aprobada en run #32. **Pendiente:** negativos verificables de filesystem/capabilities/syscalls y revisión de límites del contenedor.
- CI: job `p0-contract-tests` incorporado al workflow; comando `python -m unittest -v tests/test_openjarvis_p0_contracts.py tests/test_openjarvis_p0_crypto.py`. **Pendiente:** resultado de Actions de estos commits y logs verificables.

### Flujo KMS requerido para acreditar P0-2
1. Autenticación del servicio ante KMS institucional mediante identidad de workload de corta duración (no clave estática en entorno).
2. Generar DEK aleatoria de 256 bits por cifrado; enviar DEK a operación wrap de KMS con contexto de expediente sintético.
3. Persistir solo `key_id`, DEK envuelta, nonce y ciphertext AES-GCM; no persistir DEK en claro.
4. Descifrar DEK únicamente tras autorización; AAD obligatorio y rechazo de clave/contexto incorrectos.
5. Rotación: KMS cambia versión KEK; rewrap autorizado de DEK, revocación de versiones antiguas conforme política, evidencia auditada de key_id y pruebas de lectura tras rotación.
6. Configurar política KMS, RBAC y pruebas con servicio institucional real; hasta entonces P0-2 permanece abierto.

### Evidencia exigida al ingeniero senior
Run CI con conclusión `success` y logs de ambos módulos; prueba integrada de token institucional y ACL real; KMS externo con prueba de rotación; sink remoto append-only con intento de modificación rechazado; pruebas negativas de sandbox y ausencia de secretos. Mantener `VALIDATION_PENDING`, `READY_FOR_CASES=false`, PR #35 Draft, sin merge ni despliegue.


## Verificación del run #50 y nuevas pruebas negativas (actualización)
**[V]** Run #50: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/44104760955, job `p0-contract-tests` ID `134113971768` concluyó **SUCCESS**. Log: comando `python -m unittest -v tests/test_openjarvis_p0_contracts.py tests/test_openjarvis_p0_crypto.py`, `Ran 14 tests in 0.003s`, `OK`. Los 14 incluyen rutas de token ausente/inválido, ACL insuficiente, solicitud no sintética, red solicitada, auditoría con/sin recibo, AES-GCM roundtrip y clave/AAD incorrectos. Los jobs `offline-unit-tests` y `upstream-install-attestation` también concluyeron SUCCESS; `real-model-isolated-e2e` aún figuraba in_progress durante la primera consulta, con sus pasos principales de ejecución y carga de evidencia SUCCESS. **No extrapolar aprobación integral P0.**
**[V] Código nuevo:** `tests/openjarvis_isolation_negative.py` y job de Docker CI que genera `isolation-negative.json` para intentos denegados de escritura a `/etc` y `/model`, conexión externa y syscall `unshare(CLONE_NEWNS)`, más verificación UID 65534, capabilities cero y ausencia de directorios institucionales. **[ND] Resultado CI de estos tests nuevos: pendiente de verificar.** No se marcan acreditados antes de logs.
**[V] Contratos documentados:** `docs/auditorias/CONTRATOS_INTEGRACION_OPENJARVIS_P0_2026-11-17.md` establece verificador de identidad, ACL, KMS con rotación y sink de auditoría WORM con requisitos de atomicidad. No se conectaron servicios institucionales.

### Matriz de acreditación de esta iteración
| P0 | Evidencia [V] | Aún pendiente [ND] | Cierre |
|---|---|---|---|
| P0-1 identidad/ACL | 14 tests contrato del run #50 incluyen negativos token y ACL | JWT/PKI institucional, permisos servidor real y endpoint integrado | ABIERTO |
| P0-2 cifrado | Tests AES-GCM de roundtrip, clave y AAD incorrectos run #50 | KMS institucional, rotación, revocación y prueba de rewrap | ABIERTO |
| P0-3 auditoría | Tests de eventos y acuse sintético run #50 | Sink WORM externo, segregación de lectura, inmutabilidad y atomicidad previa a ejecución | ABIERTO |
| P0-4 aislamiento | E2E sin red run #32; nuevo test negativo codificado | Logs de ejecución nueva con syscall, filesystem y capabilities; revisión independiente | ABIERTO |

**Comandos de evidencia:** `python -m unittest -v tests/test_openjarvis_p0_contracts.py tests/test_openjarvis_p0_crypto.py` (run #50: 14/14 OK); `python /fable/tests/openjarvis_isolation_negative.py` (CI nuevo, resultado pendiente). Prohibido merge/despliegue/casos reales; `READY_FOR_CASES=false` y PR #35 Draft.


## Acreditación limitada de pruebas negativas de aislamiento — run #58 (17-11-2026)
**[V] Run #58 COMPLETADO CON ÉXITO**: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/44105365879, commit bajo prueba `83a0462285be057c211fb8fa519d66ed6b7af342`. Los cuatro jobs terminaron `success`: `p0-contract-tests`, `offline-unit-tests`, `upstream-install-attestation`, `real-model-isolated-e2e` (job `134116131356`).

**[V] Evidencia directa del log de aislamiento negativo:** `{"capabilities_zero":true,"filesystem_write_denied_errno":30,"institutional_paths_absent":true,"model_write_denied_errno":30,"network_denied_errno":101,"result":"PASS","uid_nonroot":true,"unshare_namespace_denied_errno":1}`. Interpretación: escritura a `/etc` y modelo rechazada con `EROFS=30`; conexión externa rechazada con `ENETUNREACH=101`; syscall `unshare(CLONE_NEWNS)` rechazada con `EPERM=1`; capabilities efectivas cero, usuario no privilegiado y rutas institucionales de prueba ausentes. Esto acredita **únicamente** estos escenarios negativos en el contenedor CI; no equivale a certificación de todas las syscalls, lecturas de filesystem o aislamiento institucional.

**[V] E2E real en el mismo job:** `model_executed=true`, `network_blocked=true`, `institutional_case_rejected=true`, `main_runner_blocked=true`, `ready_for_cases=false`, `agent_calls=1`, `result=PASS`. El artefacto `openjarvis-real-model-e2e-evidence` ID `14337019877`, SHA256 ZIP `beb6b29053eddce585e669746972800096717f60e07a988508f691aaf9c17dc5`, fue cargado con retención hasta 2026-12-01.

**Comandos ejecutados en CI:**
```bash
python -m unittest -v tests/test_openjarvis_p0_contracts.py tests/test_openjarvis_p0_crypto.py
docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
  --pids-limit 128 --memory 4g --cpus 2 --tmpfs /tmp:rw,noexec,nosuid,size=128m \
  --mount type=bind,source="$PWD/fable/tests",target=/fable/tests,readonly \
  --mount type=bind,source="$PWD/fable/experiments/openjarvis_adapter",target=/fable/experiments/openjarvis_adapter,readonly \
  --mount type=bind,source="$RUNNER_TEMP/model",target=/model,readonly \
  --entrypoint python fable-openjarvis-real-e2e /fable/tests/openjarvis_isolation_negative.py
```

### Matriz P0 definitiva de esta iteración
| Control | Subprueba acreditada [V] | Integración / garantía pendiente [ND] | Cierre |
|---|---|---|---|
| P0-1 | Contratos token/ACL sintéticos, run #58 | Identidad institucional, permisos ACL servidor, endpoints protegidos | ABIERTO |
| P0-2 | AES-GCM y negativos de clave/AAD sintéticos, run #58 | KMS institucional, rotación, revocación y rewrap | ABIERTO |
| P0-3 | Contratos de evento y recibo sintéticos, run #58 | Sink externo inmutable, consulta segregada, atomicidad y reconciliación | ABIERTO |
| P0-4 | **Pruebas negativas CI acreditadas:** EROFS escritura, ENETUNREACH red, EPERM unshare, UID/capabilities y ausencia de rutas; rechazo de expediente no sintético | Integración institucional, evaluación ampliada de sandbox/seccomp, pruebas negativas de lectura y revisión de seguridad | ABIERTO |

**Decisión:** cerrar exclusivamente el subhito de pruebas negativas enumeradas de P0-4; **NO cerrar P0-4 ni P0-1/P0-2/P0-3**. No se avanzó a firma electrónica, notificaciones ni Human Gate. `VALIDATION_PENDING`; `READY_FOR_CASES=false`; ejecutor principal bloqueado; PR #35 Draft; sin merge, despliegue, operación autónoma ni expedientes reales.
