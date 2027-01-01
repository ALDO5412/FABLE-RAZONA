# Estudio del Fraude Pauliano (Acción Pauliana / Revocatoria)

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — estudio normativo y práctico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Base principal:** Artículo 2468 del Código Civil chileno + relación con la Ley 20.720.

### Concepto

La acción pauliana (o revocatoria) es la que permite a los acreedores dejar sin efecto (declarar inoponibles respecto de ellos) los actos del deudor ejecutados fraudulentamente y en perjuicio de sus derechos.

**Artículo 2468 del Código Civil (texto relevante):**  
“En cuanto a los actos ejecutados antes de la cesión de bienes o la apertura del concurso, se observarán las disposiciones siguientes:

1a. Los acreedores tendrán derecho para que se rescindan los contratos onerosos, y las hipotecas, prendas y anticresis que el deudor haya otorgado en perjuicio de ellos, estando de mala fe el otorgante y el adquirente, esto es, conociendo ambos el mal estado de los negocios del primero.

2a. Los actos y contratos no comprendidos bajo el número precedente, inclusos las remisiones y pactos de liberación a título gratuito, serán rescindibles, probándose la mala fe del deudor y el perjuicio de los acreedores.

3a. Las acciones concedidas en este artículo a los acreedores expiran en un año contado desde la fecha del acto o contrato.”

### Requisitos principales

| Requisito | Actos onerosos (N°1) | Actos gratuitos (N°2) |
|-----------|----------------------|-----------------------|
| Perjuicio a los acreedores (eventus damni) | Sí | Sí |
| Mala fe del deudor (conocimiento del mal estado de sus negocios) | Sí | Sí |
| Mala fe del tercero adquirente | Sí | No se exige |
| Crédito anterior al acto (o previsión) | Generalmente sí | Generalmente sí |
| Plazo | 1 año desde el acto | 1 año desde el acto |

**Nota sobre la mala fe:** Se entiende principalmente como el conocimiento del mal estado de los negocios del deudor (insolvencia), no necesariamente la intención específica de perjudicar.

### Naturaleza y efectos

- Se discute si es nulidad o inoponibilidad. La jurisprudencia reciente tiende a considerarla **inoponibilidad** respecto del acreedor que la ejerce.
- El acto sigue válido entre el deudor y el tercero, pero el acreedor puede perseguir el bien como si no hubiera salido del patrimonio.
- Prescripción especial de **un año** contado desde la fecha del acto o contrato.

### Relación con el derecho concursal (Ley 20.720)

- El art. 2468 se aplica a actos anteriores a la cesión de bienes o apertura del concurso.
- La Ley 20.720 contempla acciones revocatorias concursales propias (con reglas y plazos diferentes, a veces con presunciones).
- La acción pauliana civil puede coexistir o ser complementaria según el momento del acto y el procedimiento.
- En liquidación, el liquidador o la masa suelen ejercer las acciones de reintegro/revocación.

### Riesgos y aspectos estratégicos para el deudor

1. Actos de disposición (ventas, donaciones, hipotecas, pagos anticipados) realizados en estado de insolvencia pueden ser atacados.
2. El plazo de un año es corto para el acreedor, pero el deudor debe conservar evidencia de buena fe y justificación económica del acto.
3. En actos onerosos, la mala fe del tercero es un requisito adicional que puede dificultar la acción.
4. En actos gratuitos, la carga es más liviana para el acreedor.
5. Una vez iniciado el procedimiento concursal, se activan reglas especiales de la Ley 20.720.

### Orientación estratégica al deudor

1. Evitar actos de disposición que disminuyan el patrimonio sin contraprestación adecuada cuando existe o se prevé insolvencia.
2. Documentar la causa económica real y la contraprestación en actos onerosos.
3. Conservar evidencia de que el tercero no conocía el mal estado de los negocios (cuando sea relevante).
4. Evaluar el riesgo de acción pauliana antes de realizar transferencias relevantes.
5. En contexto concursal, coordinar con el veedor/liquidador y preferir los mecanismos formales de la Ley 20.720.
6. Abstenerse de realizar actos que puedan ser calificados como fraudulentos; la buena fe y la transparencia reducen el riesgo.
7. Human Gate obligatorio.

### Plantilla de evaluación de riesgo (sintética)

```yaml
acto_tipo: "oneroso" | "gratuito"
perjuicio_acreadores_posible: true | false | ND
mala_fe_deudor_posible: true | false | ND
mala_fe_tercero_posible: true | false | NA
plazo_un_anio_vencido: true | false | ND
riesgo_accion_pauliana: "alto" | "medio" | "bajo" | ND
recomendacion_deudor: "Documentar y justificar" | "Evitar acto" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

### Limitaciones
- El plazo de un año es especial y de corto tiempo.
- La naturaleza exacta (nulidad vs inoponibilidad) puede variar según el caso y la jurisprudencia.
- En procedimientos concursales rigen además las reglas específicas de la Ley 20.720.
- Requiere análisis del caso concreto y revisión jurídica humana.
- No constituye defensa ni estrategia procesal lista para uso.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Estudio de diseño. No constituye asesoría legal ni acredita el módulo.
