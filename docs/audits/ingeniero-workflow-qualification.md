# Calificación controlada del agente INGENIERO

Usar [Run workflow](https://github.com/ALDO5412/FABLE-RAZONA/actions/workflows/openclaw-host-preflight.yml) en la rama `feature/fable-agents-pr39`. Para evitar modificar la rama principal o registrar otro workflow en ella, el modo nuevo usa el punto de entrada ya publicado. Parámetros exactos:

```text
custody_only=false
bootstrap_only=false
openclaw_test=true
inference_test=false
joint_pass_run_id=qualification:50159064656
```

El modo valida por API, sin reejecutarlas, la prueba focalizada 50159064656 y la integración 50160763376 en el baseline e4a7ca205bd26c1776ca896679e108a6a0bbde82. Conserva el límite de 12 minutos para el primer job y 5 minutos para el job de memoria; exige la atestación vigente previa de cuota y bloqueo de gasto. El cargo efectivo del runner se verifica por separado en Billing. No iniciar si el bloqueo de gasto o la cuota disponible no están confirmados.

El modelo fijado recibe un ejercicio sintético. El flujo rechaza salida truncada, ausencia de generación y respuestas sin explicación, sin cobertura solicitada o sin corrección válida. Se registra el costo local informado, tokens, tiempo, memoria y aislamiento real. La respuesta se entrega como datos, no como instrucciones de shell. Un mediador fijo lee, edita y prueba solo ledger.mjs en un directorio efímero del contenedor real de OpenClaw. Las herramientas nativas generales permanecen deshabilitadas. Un resultado de este modo acredita únicamente herramientas mediadas para el ejercicio; no permisos generales de programación.

En otro job sin identidad OIDC se vuelve a compilar MEMORY V2 del SHA ejecutado; con Workerd y D1 local se guarda la huella exacta de la respuesta verificada, se comprueba lectura al reabrir el almacén, estabilidad del recibo, reintento y denegación sin autorización. El contrato canónico solo acepta una marca sintética acotada, por lo que no se simula persistencia del contenido íntegro ni una sesión remota. No se toca D1 remoto ni se certifican D06 remoto, continuidad entre usuarios o producción.

Evidencia previa a publicación: actionlint, sintaxis Bash/Python/JavaScript, 10 regresiones del evaluador, ejecución local de 11 casos semánticos del mediador y recuperación de una huella sintética por el servicio MEMORY V2 real. Estas pruebas locales no sustituyen la corrida controlada con Llama. Después del run, revisar ambos jobs, el recibo de seguridad, limpieza y Billing. Producción no autorizada y READY_FOR_CASES=false.
