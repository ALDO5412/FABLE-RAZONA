# Plan concreto de sincronización de recibos D07 — solo TEST

Estado: AUTORIZADO POR EL TITULAR. Ejecución iniciada; resultado pendiente.

## Evidencia
Run https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40950341373, job 123716485016, commit ec60853b2daec6affae9d7290c1383845c4e52dc.
Preflight Access/Google/Python PASS; bootstrap Docs y vault PASS; despliegues e inyección PASS.
La lectura inicial llegó a PASS tras las lecturas de disponibilidad y la escritura produjo un recibo; su verificación independiente falló con RECEIPT_SIGNATURE a 2026-10-29T20:36:32.601Z.
Esto acredita que la firma no verifica con D07_RECEIPT_KEY del runner, no cuál de los extremos contiene el valor deseado. La rotación de recibos se mantuvo false en los intentos previos.

## Acción preparada
Usar el D07_RECEIPT_KEY ya guardado privadamente en GitHub; no generar ni mostrar claves.
Nueva ejecución en integration/staging-deploy con:
- maintenance=STAGING_ONLY
- bootstrap_drive_vault=true
- rotate_receipt_key=true
- receipt_plan=D07_RECEIPTS_PLAN_CONFIRMED
- diagnostics_only=false, preflight_only=false
- run_d1=true, run_recovery=true

La ejecución prepara primero otro Doc/case_id TEST nuevo con CAS/readback y ACL nueva, y después instala esa clave en el frontal staging y la utiliza en el verificador independiente.
No se reutilizan estados antiguos ni operation_id para ocultar el fallo. No se borran Docs, recibos, ledgers, DO ni clones anteriores. Producción/main quedan fuera.

## Compatibilidad pendiente
El runtime admite una sola clave de recibos. Antes de sustituirla, conservar la clave anterior y sus recibos en el gestor privado; los recibos anteriores no deben validarse con la nueva.
Si la clave anterior no está disponible, el titular debe decidir explícitamente sobre la pérdida de verificación independiente de los pilotos TEST anteriores: conservarlos aislados con estado NO_VERIFICABLE_CON_CLAVE_DISPONIBLE, sin presentarlos como continuidad certificada. Ese caso no equivale a migración ni restauración acreditada.
No ejecutar la rotación ni declarar conformidad hasta la decisión humana sobre esta compatibilidad.

D01/D02/D07/D13 siguen sin cierre remoto. No emitir FASE4_INTEGRATION_CERTIFIED.md antes del E2E y la revisión de sus límites.

## Decisión humana

El titular indicó «tu define lo adecuado y termina» y luego «termina rapido». Se eligió y comunicó conservar los pilotos TEST anteriores aislados y sus documentos/recibos sin borrarlos, marcados NO_VERIFICABLE_CON_CLAVE_DISPONIBLE. Se autoriza aplicar el D07_RECEIPT_KEY existente de GitHub solo a un TEST nuevo; no se afirma que se haya recuperado la clave antigua. Nueva ejecución con rotate_receipt_key=true y receipt_plan=D07_RECEIPTS_PLAN_CONFIRMED. El resultado se documentará por evidencia, sin declarar continuidad de los pilotos antiguos.
