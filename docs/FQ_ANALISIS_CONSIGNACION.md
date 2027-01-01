# Análisis Práctico de la Consignación (Pago por Consignación)

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — análisis práctico y estratégico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Base principal:** Artículos 1598 a 1605 del Código Civil.  
**Documento relacionado:** docs/FQ_CONSIGNACION.md

### Concepto y fundamento

La consignación permite pagar válidamente **aun contra la voluntad del acreedor** (art. 1598). Consiste en el depósito de la cosa debida, con formalidades, en manos de un tercero, cuando el acreedor se niega a recibir, no comparece o hay incertidumbre sobre su persona (art. 1599).

### Etapas del procedimiento

| Etapa | Descripción | Formalidad clave | Observación práctica |
|-------|-------------|------------------|----------------------|
| 1. Oferta | Manifestación formal de voluntad de pagar | Por notario, receptor u oficial del Registro Civil (sin orden judicial previa). Minuta con monto, intereses vencidos y cargos líquidos (art. 1600) | En casos de demanda que se puede enervar con el pago o en pagos periódicos, puede omitirse en ciertos supuestos |
| 2. Consignación (depósito) | Depósito de lo debido | Según art. 1601. No requiere decreto judicial previo | El acreedor no puede obstaculizarla judicialmente |
| 3. Notificación e intimación | Puesta en conocimiento del acreedor | Solicitud al juez para que ordene notificar con intimación de recibir (art. 1603) | Inicia el plazo para que el acreedor cuestione |
| 4. Declaración de suficiencia | Calificación del pago | Judicial. Si el acreedor no acredita juicio dentro de 30 días hábiles desde la notificación, el juez puede declararla suficiente a petición del deudor | Etapa contenciosa si hay oposición |

### Lugares de consignación (art. 1601)

**Para dinero:**
- Cuenta bancaria del tribunal competente.
- Tesorería comunal / Tesorería General de la República (Formulario 89-A en la práctica).
- Banco u otra entidad financiera del lugar del pago.

**Para otras cosas:**
- Feria, casa de remates (martillo), almacén general de depósitos, o
- Depositario nombrado por el juez.

### Efectos de la consignación suficiente (art. 1605)

- Extingue la obligación.
- Hace cesar los intereses.
- Exime al deudor del peligro de la cosa.
- **Todo desde el día de la consignación**.

Las expensas de oferta y consignación válidas son de cargo del acreedor (art. 1604).

### Orientación estratégica al deudor

1. **Documentar la negativa o imposibilidad** de pago voluntario antes de la oferta.
2. Realizar la **oferta de forma fehaciente** (preferente notarial) con minuta completa.
3. Consignar el **monto completo** (capital + intereses vencidos + cargos líquidos).
4. Preferir consignación en **cuenta del tribunal** o Tesorería cuando se trate de dinero, por mayor control y trazabilidad.
5. Solicitar inmediatamente la **notificación e intimación** al acreedor y vigilar el plazo de 30 días hábiles.
6. Útil para:
   - Detener el devengo de intereses.
   - Demostrar buena fe y voluntad de pago.
   - Enervar demandas o reducir el pasivo exigible.
   - Documentar cumplimiento antes o durante un procedimiento concursal.
7. No sustituye el análisis de viabilidad concursal ni las reglas de la Ley 20.720.
8. Abstenerse de asumir que la sola consignación produce todos los efectos sin declaración de suficiencia o aceptación del acreedor.
9. Human Gate obligatorio.

### Checklist práctico (deudor)

- [ ] Calcular monto exacto (capital + intereses + cargos líquidos)
- [ ] Preparar minuta de oferta
- [ ] Realizar oferta por ministro de fe (notario/receptor)
- [ ] Consignar en tribunal / Tesorería / banco según art. 1601
- [ ] Solicitar al juez notificación e intimación al acreedor
- [ ] Vigilar plazo de 30 días hábiles
- [ ] Solicitar declaración de suficiencia si corresponde
- [ ] Conservar toda documentación

### Plantilla de evaluación (sintética)

```yaml
causa: "negativa" | "no_comparecencia" | "incertidumbre"
oferta_fehaciente: true | false
deposito_realizado: true | false
lugar_deposito: "tribunal" | "tesoreria" | "banco" | "otro"
notificacion_solicitada: true | false
plazo_30_dias_vigilado: true | false
utilidad_estrategica: "detener_intereses" | "buena_fe" | "enervar_demanda" | "concursal" | ND
recomendacion: "Proceder" | "Evaluar caso" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

### Limitaciones
- Formalidades estrictas (oferta + consignación + eventual calificación judicial).
- El acreedor puede cuestionar la suficiencia en juicio separado.
- En contexto concursal debe coordinarse con las reglas de la Ley 20.720.
- Requiere revisión jurídica humana y adaptación al caso concreto.
- No constituye modelo de escrito ni asesoría legal.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Análisis práctico de diseño. No constituye asesoría legal ni acredita el módulo.
