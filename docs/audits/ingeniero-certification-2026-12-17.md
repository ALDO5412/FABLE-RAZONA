# Dictamen de certificación del piloto INGENIERO

**Integración experimental OpenClaw–Llama validada. Agente INGENIERO no certificado.** Baseline acreditado: `e4a7ca205bd26c1776ca896679e108a6a0bbde82`, arquitectura MEMORY_V2_PR39. No se volvió a correr el piloto ni se modificó producción.

- [Regresión focalizada 50159064656](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50159064656/job/154676750383): el prompt enviado bajó de 9.488 a 5.634 bytes (−40,6 %). Se inspeccionaron los contenedores y se verificó la limpieza. No intervino Llama ni hubo acceso a Drive.
- [Turno real 50160763376](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/50160763376/job/154682768749): 1.275 tokens reales de entrada, dos tokens generados, salida «OK», fin normal, 211,9 s de turno OpenClaw. El alcance conjunto del lanzador y Llama alcanzó 6.765.916.160 bytes (6,30 GiB), sin OOM; esta cifra no es el pico de toda la VM. OIDC, integridad SHA-256 del GGUF, aislamiento efectivo del contenedor y limpieza aprobados dentro del piloto.
- [Ejercicio de calificación de programación](https://github.com/ALDO5412/FABLE-RAZONA/commit/153be747e5d81c8878714b43af7156874c84fa52): ejercicio sintético con criterio determinista y protocolo declarativo de edición, sin ejecutar código propuesto por el modelo. Dos casos positivos y ocho rechazos verificados sobre el juez; siete comprobaciones semánticas por edición aceptada. Reproducción: `node --test test/qualification/engineer-ledger-fixture.test.mjs`. Esto no demuestra que Llama resuelva el ejercicio ni certifica herramientas.
- El registro muestra `costUsd: 0` para el modelo local y atestación de presupuesto válida. Los registros ocupan aproximadamente 2 min 10 s y 6 min 25 s del runner; no acreditan el cargo efectivo de GitHub. No se contrató infraestructura.

## Decisión

`OPENCLAW_LLAMA=VALIDATED` en piloto, `PILOT_REGRESSION=PASSED`, `AGENT_CERTIFICATION=NOT_GRANTED`, `EXECUTION=OPEN`, `PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED`, `READY_FOR_CASES=false`.

Quedan sin certificar la respuesta técnica extensa, herramientas habilitadas en el sandbox, la continuidad persistente contra MEMORY V2 canónica, rendimiento bajo esa carga, seguridad del nuevo perfil y costo efectivo. La corrida sintética previa operó con herramientas denegadas; el pico de RAM no prueba persistencia. No se habilitan herramientas en esa corrida acreditada ni se presenta la prueba del juez como operación real.

El conector de GitHub permite consultar registros y escribir commits, pero no despachar nuevos workflows con parámetros. Se necesita una sesión autenticada con capacidad de iniciar Actions para ejecutar la nueva calificación una vez configurada, además de evidencia de facturación del titular para acreditar cero cargo. No corresponde reejecutar las corridas 50159064656 o 50160763376.
