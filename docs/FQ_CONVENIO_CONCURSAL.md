# Convenio Concursal / Acuerdo de Reorganización — Orientación Estratégica al Deudor

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — estudio y reglas de diseño. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Fuente principal:** Ley N° 20.720 (con modificaciones de Ley 21.563) y criterios SUPERIR.

### Concepto
Bajo la Ley 20.720 el antiguo “convenio” se materializa principalmente como:
- **Acuerdo de Reorganización Judicial** (Empresa Deudora — Capítulo III).
- **Acuerdo de Renegociación** (Persona Deudora — Capítulo V).
- Acuerdos extrajudiciales o simplificados en ciertos casos (MIPES).

El objetivo estratégico prioritario para el deudor es **evitar la liquidación** y preservar la continuidad o lograr una rehabilitación ordenada.

### Ventajas estratégicas para el deudor

| Elemento | Efecto favorable al deudor | Norma de referencia |
|----------|----------------------------|---------------------|
| Protección Financiera Concursal | Suspende ejecuciones, impide liquidación forzosa, da plazo de negociación (inicial 60 días, prorrogable) | Arts. 57, 58, 264 |
| Continuidad del giro | Permite seguir operando, obtener financiamiento limitado, enajenar hasta cierto % de activos | Arts. 64 y ss. |
| Acuerdo vinculante | Puede novar, remitir o repactar créditos con quórum legal; obliga a todos los acreedores | Arts. 66, 83, 268 |
| Rehabilitación | En renegociación, al finalizar el acuerdo el deudor queda rehabilitado | Art. 268 |
| Bienes inembargables | Se preservan según reglas generales y especiales | Código Civil + Ley 20.720 |
| Abstención de intereses moratorios | En ciertos procedimientos se suspenden | Art. 264 (renegociación) |

### Reglas de diseño del módulo (orientación al deudor)
1. Preferir siempre la vía de reorganización o renegociación cuando los datos indiquen viabilidad razonable.
2. Identificar y maximizar el uso de la Protección Financiera Concursal.
3. Calcular escenarios de quórum necesarios para aprobar el acuerdo (2/3 de acreedores + 3/4 del pasivo en la clase, según caso).
4. Destacar bienes y derechos que el deudor puede preservar.
5. Abstenerse y solicitar más datos si no es posible evaluar viabilidad o quórum.
6. Marcar supuestos [S] y exigir Human Gate antes de recomendar presentación formal.
7. No recomendar liquidación si existe vía de acuerdo viable según los datos disponibles.

### Plantilla de evaluación estratégica (sintética)

```yaml
tipo_deudor: EMPRESA | PERSONA
procedimiento_sugerido: REORGANIZACION | RENEGOCIACION | ABSTENCION
proteccion_financiera_disponible: true | false
quorum_estimado_alcanzable: true | false | ND
viabilidad_giro: [V] | [I] | [S] | [ND]
bienes_preservables: []
riesgo_liquidacion: bajo | medio | alto
recomendacion_deudor: "Iniciar reorganización / renegociación" | "Abstenerse" | "Revisar con abogado"
certeza: "[I]"
human_gate: true
```

### Criterios de aceptación para este componente
- [ ] Revisión jurídica humana de las reglas y plantilla.
- [ ] Casos de referencia sintéticos positivos y negativos.
- [ ] Integración con clasificación FQ-01 y cálculos de FQ-P05.
- [ ] Evidencia en CI.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Estudio de diseño. No constituye asesoría legal ni acredita el módulo.
