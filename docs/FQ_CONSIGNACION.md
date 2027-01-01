# Estudio de la Consignación (Pago por Consignación)

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — estudio normativo y práctico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Base principal:** Artículos 1598 a 1605 del Código Civil chileno.

### Concepto

La consignación es el depósito de la cosa que se debe, realizado a virtud de la repugnancia o no comparecencia del acreedor a recibirla, o de la incertidumbre acerca de la persona de éste, con las formalidades necesarias, en manos de una tercera persona (art. 1599 CC).

**Artículo 1598:**  
“Para que el pago sea válido, no es menester que se haga con el consentimiento del acreedor; el pago es válido aun contra la voluntad del acreedor, mediante la consignación.”

### Casos en que procede (art. 1599)

1. Negativa del acreedor a aceptar el pago.
2. No comparecencia del acreedor a recibirlo.
3. Incertidumbre acerca de la persona del acreedor.

### Procedimiento (síntesis práctica)

| Etapa | Descripción | Observación |
|-------|-------------|-------------|
| Oferta | Debe ser hecha por persona capaz de pagar, al acreedor capaz o su representante, y en tiempo hábil (art. 1600). Preferente por notario, receptor u oficial del Registro Civil. | En algunos casos de demanda que se puede enervar con el pago, o pagos periódicos, puede simplificarse. |
| Consignación / Depósito | Depósito de lo debido (dinero en cuenta del tribunal, Tesorería, BancoEstado u otra entidad; otras cosas en depositario) según art. 1601. | Extrajudicial en principio. |
| Declaración de suficiencia | Solicitud al juez para que se notifique al acreedor y se declare suficiente el pago. | Etapa judicial contenciosa si el acreedor se opone o no responde. |

### Efectos de la consignación suficiente (art. 1605)

- Extingue la obligación.
- Hace cesar los intereses.
- Exime al deudor del peligro de la cosa.
- Todo ello **desde el día de la consignación**.

### Relevancia estratégica para el deudor (orientación concursal)

1. Permite cumplir la obligación y detener intereses incluso cuando el acreedor se niega a recibir.
2. Útil para demostrar buena fe y voluntad de pago antes o durante un procedimiento concursal.
3. Puede servir para enervar demandas o reducir el pasivo exigible.
4. En contexto de reorganización o renegociación, documenta el intento de cumplimiento.
5. No sustituye el análisis de viabilidad del procedimiento concursal ni las reglas especiales de la Ley 20.720.

### Orientación estratégica al deudor

1. Documentar previamente la negativa o imposibilidad de pago voluntario.
2. Realizar la oferta de forma fehaciente (preferente notarial).
3. Consignar el monto completo incluyendo intereses vencidos cuando corresponda.
4. Conservar constancia del depósito y solicitar la declaración de suficiencia.
5. Evaluar si la consignación es estratégica antes de iniciar o durante un procedimiento concursal (no es automática ni siempre conveniente).
6. Abstenerse de asumir que la sola consignación detiene todos los efectos concursales o ejecutorios sin resolución judicial.
7. Human Gate obligatorio.

### Plantilla de evaluación (sintética)

```yaml
causa_consignacion: "negativa" | "no_comparecencia" | "incertidumbre_acreedor"
oferta_realizada: true | false
deposito_realizado: true | false
declaracion_suficiencia_solicitada: true | false
intereses_cesan_desde: "fecha_consignacion" | ND
utilidad_estrategica_deudor: "alta" | "media" | "baja" | ND
recomendacion_deudor: "Proceder" | "Evaluar caso concreto" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

### Limitaciones
- Requiere formalidades precisas (oferta + consignación + eventual declaración judicial).
- Los gastos pueden ser de cargo del acreedor si es válida (art. 1604), pero inicialmente los asume el deudor.
- En contexto concursal debe coordinarse con las reglas de la Ley 20.720.
- Requiere revisión jurídica humana.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Estudio de diseño. No constituye asesoría legal ni acredita el módulo.
