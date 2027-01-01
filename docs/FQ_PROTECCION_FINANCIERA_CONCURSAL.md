# Análisis de la Protección Financiera Concursal (PFC)

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — análisis normativo y estratégico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Base principal:** Artículos 57 y 58 de la Ley 20.720 (y normas relacionadas, incluyendo modificaciones de la Ley 21.563).

### Concepto

La Protección Financiera Concursal es el periodo de resguardo temporal que se otorga al deudor (principalmente en el procedimiento de reorganización) desde la notificación de la Resolución de Reorganización.

Su finalidad es crear un espacio protegido para negociar un acuerdo con los acreedores, evitando que se inicien o continúen acciones de cobro individual que desarticulen el patrimonio o impidan la reorganización.

### Plazo base y prórrogas (reorganización ordinaria)

| Tipo | Duración | Requisitos principales |
|------|----------|------------------------|
| Inicial | 60 días desde la notificación de la Resolución de Reorganización | Automático con la resolución |
| Primera prórroga | Hasta 60 días adicionales | Apoyo de 2 o más acreedores que representen más del 30% del pasivo (excluidas Personas Relacionadas) |
| Segunda prórroga | Otros 60 días | Apoyo de 2 o más acreedores que representen más del 50% del pasivo (excluidas Personas Relacionadas). Debe solicitarse hasta el décimo día anterior al vencimiento |
| Prórroga única | Hasta 120 días en un solo acto | Apoyo de 2 o más acreedores que representen más del 50% del pasivo (excluidas Personas Relacionadas) |

**Nota:** En reorganización simplificada (MIPES) los plazos base y de prórroga son distintos (generalmente más cortos).

### Efectos principales de la PFC (art. 57)

1. **No puede declararse ni iniciarse** un Procedimiento Concursal de Liquidación en contra del Deudor.
2. **No pueden iniciarse** juicios ejecutivos, ejecuciones de cualquier clase ni restituciones en juicios de arrendamiento.
3. **Se suspende** la tramitación de los procedimientos ya iniciados (con excepciones en ciertos juicios laborales de primera clase).
4. **Se suspenden** los plazos de prescripción extintiva.
5. **Los contratos mantienen su vigencia y condiciones de pago**: no pueden terminarse anticipadamente, exigirse anticipadamente ni hacerse efectivas garantías invocando el inicio del procedimiento de reorganización.
6. El Deudor queda sujeto a la intervención del Veedor.

### Excepciones y limitaciones relevantes

- No se aplica plenamente a ciertos juicios laborales sobre obligaciones de preferencia de primera clase (solo se suspende la ejecución y realización de bienes, con excepciones adicionales para familiares y personas relacionadas).
- Durante la PFC existen restricciones a la administración (intervención del Veedor).
- La empresa puede, bajo ciertas condiciones, vender activos (hasta un porcentaje del activo fijo) y obtener financiamiento para sus operaciones.

### Orientación estratégica al deudor

1. La PFC es el principal “escudo” del procedimiento de reorganización: debe usarse para negociar, no solo para ganar tiempo.
2. Preparar con anticipación la propuesta de acuerdo y el apoyo de acreedores clave (especialmente para prórrogas).
3. Documentar la viabilidad y la necesidad del tiempo adicional al solicitar prórrogas.
4. Cumplir con las obligaciones de información hacia el Veedor y evitar actos que puedan ser calificados como abusivos durante la PFC.
5. Evaluar si se requiere la prórroga única de 120 días o las sucesivas, según el nivel de apoyo de acreedores.
6. Recordar que el rechazo del acuerdo de reorganización puede derivar en liquidación.
7. Coordinar con otras herramientas (documentación completa, análisis de riesgo pauliano, consignación si corresponde).
8. Abstenerse de iniciar reorganización solo para obtener la PFC sin una propuesta realista.
9. Human Gate obligatorio.

### Plantilla de evaluación de la PFC (sintética)

```yaml
resolucion_reorganizacion_notificada: true | false
plazo_inicial_60_dias: true
apoyo_acreedores_prorroga_30: true | false | ND
apoyo_acreedores_prorroga_50: true | false | ND
prorroga_solicitada: "primera" | "segunda" | "unica_120" | "ninguna" | ND
efectos_activos: true | false
recomendacion_deudor: "Usar para negociar" | "Solicitar prórroga" | "Evaluar viabilidad" | ND
certeza: "[I]"
human_gate: true
```

### Limitaciones
- Los plazos son estrictos y las prórrogas requieren apoyo de acreedores (con exclusión de Personas Relacionadas).
- Existen excepciones (especialmente laborales).
- En procedimientos simplificados (MIPES) y en renegociación de personas las reglas de protección son distintas.
- Requiere análisis del caso concreto y revisión jurídica humana.
- No es un derecho absoluto ni sustituye la necesidad de un acuerdo viable.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Análisis de diseño. No constituye asesoría legal ni acredita el módulo.
