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

Las peticiones de calificación y auditoría se restringen en el proxy local con `response_format.type=json_schema`; el usuario del cliente no puede inyectar ni reemplazar ese formato. llama.cpp b11600 transforma `response_format.json_schema.schema` en gramática antes de generar ([parser b11600](https://github.com/ggml-org/llama.cpp/blob/b11600/tools/server/server-common.cpp#L1306-L1320), [conversión a gramática](https://github.com/ggml-org/llama.cpp/blob/b11600/common/chat.cpp#L1472-L1478)). La validación posterior sigue siendo obligatoria: rechaza JSON malformado, constantes no JSON, claves repetidas incluso si están escapadas o anidadas, claves/citas fuera del esquema, contenido sensible y caracteres de control. Solo hay un reintento, con código de rechazo fijo, el mismo esquema y el fragmento previamente revisado, en sesión/contenedor nuevos y sin herramientas. La publicación del candidato de calificación ocurre en un job de capacidad separada y se limita a una rama sintética; no aprueba, fusiona ni despliega. La revisión/aprobación humana permanece independiente.

En otro job sin identidad OIDC se vuelve a compilar MEMORY V2 del SHA ejecutado; con Workerd y D1 local se guarda la huella exacta de la respuesta verificada, se comprueba lectura al reabrir el almacén, estabilidad del recibo, reintento y denegación sin autorización. El contrato canónico solo acepta una marca sintética acotada, por lo que no se simula persistencia del contenido íntegro ni una sesión remota. No se toca D1 remoto ni se certifican D06 remoto, continuidad entre usuarios o producción.

Evidencia previa a publicación: actionlint, sintaxis Bash/Python/JavaScript, 10 regresiones del evaluador, ejecución local de 11 casos semánticos del mediador y recuperación de una huella sintética por el servicio MEMORY V2 real. Estas pruebas locales no sustituyen la corrida controlada con Llama. Después del run, revisar ambos jobs, el recibo de seguridad, limpieza y Billing. Producción no autorizada y READY_FOR_CASES=false.
