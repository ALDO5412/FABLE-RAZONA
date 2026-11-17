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
