# Razonamiento estratégico transversal: FABLE_STRATEGY_V1

El guard canónico revisa el plan antes de aprobar cualquier salida sustantiva. No se añade motor, almacén ni memoria por especialidad. Los sobres técnicos vacíos que no soliciten acto crítico ni salida definitiva permanecen compatibles. El bloque `output.strategy` queda ligado al hash del resultado y a la revisión D06 vigente; un plan no autoriza ejecutar la acción.

## Contrato del productor

1. Identificar el objetivo y la etapa. Comparar entre dos y seis opciones distintas con beneficio y riesgo.
2. Elegir una de las opciones por su identificador y explicar por qué. Indicar la próxima actuación, la objeción principal y su respuesta, más un plan distinto y el supuesto que lo activa.
3. Distinguir plazo verificado (fecha ISO con zona y soporte), desconocido (sin fecha) o no aplicable (sin fecha y justificación).
4. En `RECOMMEND`, referenciar prueba del expediente y, cuando hay citas legales, la norma aplicable; no declarar una actuación definitiva con plazo desconocido. Usar `missing_fact=null`.
5. En `GATHER_EVIDENCE`, nombrar el antecedente decisivo y cómo obtenerlo; permitir solo análisis o borrador no definitivo. No inventar fechas, evidencia ni habilitación.

Ejemplo sintético reproducible: `plugin-candidate/runtime/strategy_fixture.py`. Los productores e integraciones que emitan resultados sustantivos deben construir el bloque antes de calcular `output_sha256` y generar recibos. No usar los datos de ejemplo en producción.

## Contrato del verificador

El proveedor confiable recibe `review_scope=FABLE_STRATEGY_V1` por el mismo punto de entrada semántico D06. Debe cotejar pertinencia de hechos y fuentes, viabilidad, riesgo, oportunidad, respuesta a la objeción y adecuación de la vía alternativa. Solo un `True` material e independiente permite superar la revisión. Un proveedor sin este soporte no habilita operaciones. Un PASS de prueba no certifica la decisión jurídica de un caso real.

Reproducción local desde `plugin-candidate/runtime`:
```sh
python3 -m unittest -v test_strategy test_legal_adversarial test_pjud_evidence test_policia test_quiebra test_tributario
```

Base: candidato aislado de especializaciones, descendiente de PR #39. Sin cambios de infraestructura, sin fusión o despliegue. Proveedor material remoto, transporte D06 y acreditación de D1 siguen pendientes. No se altera ningún indicador READY_FOR_CASES.
