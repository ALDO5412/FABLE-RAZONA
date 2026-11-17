# Hito siguiente: inferencia real local — diseño y puertas de seguridad

Estado: DESIGN_ONLY / VALIDATION_PENDING / READY_FOR_CASES=false.
No ejecutar este plan sin evidenciar sandbox de proceso, ausencia de credenciales y límites de salida.

## Alcance E2E propuesto
Entrada fija: `SYNTHETIC_TEST: responde exactamente SYNTHETIC_OK`.
Ruta: autorización FABLE de expediente sintético -> `run_experimental_synthetic` -> `openjarvis.agents.simple.SimpleAgent` -> motor local real con pesos de modelo públicos y hash fijado -> respuesta.
La salida debe ser texto acotado y no contener información institucional. Un resultado semánticamente distinto de la cadena esperada no debe ser falsamente declarado aprobado; registrar el fallo y diagnosticar el comportamiento del modelo.

## Script futuro
`tests/openjarvis_real_model_e2e.py` (NO implementado): deberá comprobar el tipo concreto de motor, registrar nombre, versión, hash del modelo, hash upstream, token count y latencia, con prompt y respuesta exclusivamente sintéticos. Nunca sustituir el motor por stub silenciosamente. Deberá demostrar un rechazo de expediente real sin invocar el modelo y confirmar que `run_openjarvis()` sigue bloqueado.

## Workflow futuro
Job separado, manual y aislado, con permisos `contents: read`, sin secrets, sin caches compartidas, sin OIDC, sin escritura de repositorio, con timeout, runner efímero y sandbox de sistema operativo. No usar `curl | bash` ni un servidor de inferencia accesible fuera del runner. Fijar SHA del upstream y digest del modelo. Restringir la red del proceso de inferencia tras obtener artefactos públicos; sin montajes de workspace con expedientes. Guardar resumen JSON con `model_executed: true` solamente tras verificar invocación real y respuesta; adjuntar pruebas de aislamiento y hashes.

## Criterios de aceptación
1. Logs prueban instalación, versión y SHA de OpenJarvis y modelo.
2. Se ejecuta un backend real, no stub, y el agente SimpleAgent llama exactamente una vez al motor.
3. ACL rechaza caso no sintético antes de inferencia.
4. Sandbox rechaza red externa, shell y accesos a rutas fuera de allowlist; evidencia de pruebas negativas.
5. La respuesta se valida, se limita y se audita sin datos sensibles.
6. Job CI passed con artefacto JSON; revisión humana de logs.
7. `run_openjarvis()` bloqueado; PR Draft; `VALIDATION_PENDING` y `READY_FOR_CASES=false`.

Este documento no acredita ejecución de inferencia real ni cierre de P0.
