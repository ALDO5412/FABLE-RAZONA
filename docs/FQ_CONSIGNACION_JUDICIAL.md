# Análisis de la Consignación Judicial

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — análisis normativo y práctico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Base principal:** Artículos 1601 y 1603 del Código Civil.  
**Documentos relacionados:** docs/FQ_CONSIGNACION.md · docs/FQ_ANALISIS_CONSIGNACION.md · docs/FQ_MODELO_MINUTA_OFERTA_CONSIGNACION.md

### Concepto

La consignación judicial se refiere a la fase del procedimiento de pago por consignación en la que interviene el tribunal. Aunque la oferta y el depósito pueden ser extrajudiciales, la puesta en conocimiento del acreedor y la eventual declaración de suficiencia son actos judiciales.

Según el art. 1601, no se requiere decreto judicial previo para la oferta ni para la consignación. Además, no se admite gestión ni recurso del acreedor tendiente a obstaculizar la oferta o la consignación.

### Intervención judicial principal (art. 1603)

| Acto judicial | Descripción | Efecto |
|---------------|-------------|--------|
| Solicitud de notificación e intimación | El deudor pide al juez que ordene poner la consignación en conocimiento del acreedor, con intimación de recibir la cosa consignada | Inicia el plazo de 30 días hábiles para el acreedor |
| Calificación de suficiencia | Puede hacerse en juicio separado promovido por el deudor o el acreedor, o en el juicio ya iniciado cuando se consigna a la orden del tribunal | Determina si el pago extingue la obligación |
| Declaración de suficiencia presuntiva | Si el acreedor no prueba dentro de 30 días hábiles desde la notificación la existencia de juicio en que deba calificarse la suficiencia, el juez (a petición del deudor) la declara suficiente y ordena alzar cauciones | Extinción de la obligación respecto de lo consignado |

**Juez competente:** El de Letras de Mayor Cuantía del lugar en que deba efectuarse el pago (art. 1601).

### Formas de calificación de la suficiencia

1. En el juicio que corresponda, promovido por el deudor o el acreedor ante el tribunal competente según las reglas generales.
2. En el juicio ya iniciado por el acreedor, cuando se consigna a la orden del tribunal lo demandado (caso de enervación de la demanda).
3. Por declaración directa del juez de la gestión, si el acreedor no acredita dentro de 30 días hábiles la existencia de juicio contradictorio.

### Plazo clave

- **30 días hábiles** contados desde la notificación de la consignación al acreedor.
- El juez puede prorrogar hasta por 30 días adicionales si por causas ajenas a la voluntad del acreedor no ha sido posible notificar al deudor.
- Se entiende que existe juicio desde el momento en que se haya notificado la demanda.

### Orientación estratégica al deudor

1. Realizar la consignación y solicitar **inmediatamente** la notificación e intimación al acreedor.
2. Vigilar estrictamente el plazo de 30 días hábiles.
3. Si el acreedor no acredita juicio dentro del plazo, solicitar la declaración de suficiencia sin más trámite.
4. Conservar constancia de la consignación, de la solicitud judicial y de la notificación.
5. Recordar que el acreedor no puede oponerse dentro de la misma gestión de consignación; debe promover juicio separado si quiere cuestionar la suficiencia.
6. Útil para documentar el pago y detener intereses desde el día de la consignación, una vez declarada suficiente o aceptada.
7. Coordinar con el contexto concursal si corresponde.
8. Human Gate obligatorio.

### Plantilla de seguimiento judicial (sintética)

```yaml
consignacion_realizada: true | false
solicitud_notificacion_presentada: true | false
notificacion_practicada: true | false
fecha_notificacion: "YYYY-MM-DD" | ND
plazo_30_dias_vence: "YYYY-MM-DD" | ND
acreedor_acredito_juicio: true | false | ND
solicitud_suficiencia_presentada: true | false
declaracion_suficiencia: true | false | pendiente
recomendacion: "Solicitar notificación" | "Vigilar plazo" | "Solicitar suficiencia" | ND
certeza: "[I]"
human_gate: true
```

### Limitaciones
- La intervención judicial es limitada: principalmente notificación e intimación, y eventual declaración de suficiencia.
- El acreedor puede cuestionar la suficiencia en juicio separado.
- Los plazos son perentorios.
- Requiere análisis del caso concreto y revisión jurídica humana.
- No constituye modelo de escrito ni asesoría legal.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Análisis de diseño. No constituye asesoría legal ni acredita el módulo.
