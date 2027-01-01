# Efectos Jurídicos del Acuerdo de Reorganización / Renegociación

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — análisis normativo. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Fuentes:** Ley N° 20.720 (arts. 66, 95, 96, 264, 266, 268 y relacionados), Ley 21.563.

### 1. Efectos del Acuerdo de Reorganización Judicial (Empresa Deudora)

| Efecto | Descripción | Norma | Beneficio para el deudor |
|--------|-------------|-------|--------------------------|
| Vinculación universal | Obliga a todos los acreedores cuyos créditos se originaron antes de la Resolución de Reorganización, hayan o no votado | Art. 66 | Cierra el pasivo anterior bajo las nuevas condiciones |
| Reestructuración | Puede novar, remitir o repactar créditos según lo acordado | Arts. 60 y ss. | Reduce carga o alarga plazos |
| Fin de Protección Financiera | Termina el período de suspensión de ejecuciones | Arts. 57-58 | Restaura normalidad operativa bajo el acuerdo |
| Efectos sobre garantías | Dependiendo de si el bien es esencial y si el acreedor votó, la garantía se sujeta al acuerdo o puede ejecutarse por separado | Arts. 94-95 | Preserva activos esenciales para el giro |
| Incumplimiento | Puede generar declaración de incumplimiento y paso a liquidación | Arts. 96 y ss. | Riesgo controlable si el acuerdo es realista |

**Créditos posteriores:** No quedan incluidos en el acuerdo (art. 66).

### 2. Efectos del Acuerdo de Renegociación (Persona Deudora)

| Efecto | Descripción | Norma | Beneficio para el deudor |
|--------|-------------|-------|--------------------------|
| Extinción / Novación / Repactación | Las obligaciones comprendidas se extinguen, novan o repactan según lo acordado | Art. 268 | Descarga total o parcial del pasivo |
| Rehabilitación | El deudor queda rehabilitado para todos los efectos legales | Art. 268 | Fin de inhabilidades asociadas al procedimiento |
| Vinculación universal | Obliga a todos los acreedores de la nómina reconocida, hayan o no asistido | Art. 266 | Evita cobros residuales de los que no votaron |
| Certificado de incobrabilidad | SUPERIR lo emite a solicitud de acreedores de deudas remitidas | Art. 268 | Facilita castigo contable de los acreedores |
| No afecta fiadores | La extinción no libera a fiadores, codeudores o terceros garantes | Art. 268 | Limita el beneficio solo al deudor principal |
| Durante el procedimiento (pre-acuerdo) | Suspensión de ejecuciones, cese de intereses moratorios, suspensión de prescripción | Art. 264 | Oxígeno financiero inmediato |

### Orientación estratégica al deudor

1. **Maximizar el alcance del acuerdo:** Incluir el mayor pasivo posible en la nómina para que quede vinculado.
2. **Diseñar condiciones realistas:** Un acuerdo incumplible puede derivar en liquidación (empresa) o pérdida de beneficios.
3. **Preservar activos esenciales:** Negociar que bienes necesarios para el giro queden sujetos al acuerdo y no se ejecuten.
4. **Aprovechar la rehabilitación:** En personas, planificar el uso del estado de rehabilitación post-acuerdo.
5. **Abstenerse** si no hay claridad sobre qué créditos quedarán incluidos o sobre la viabilidad de cumplimiento.
6. **Human Gate** obligatorio antes de presentar o aceptar un acuerdo formal.

### Plantilla de evaluación de efectos (sintética)

```yaml
tipo_acuerdo: REORGANIZACION | RENEGOCIACION
creditos_incluidos: []
efectos_esperados: ["vinculación universal", "novación/remisión", "rehabilitación"]
bienes_preservados: []
riesgo_incumplimiento: bajo | medio | alto
recomendacion_deudor: "Proceder con acuerdo" | "Renegociar términos" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Análisis de diseño. No constituye asesoría legal ni acredita el módulo.
