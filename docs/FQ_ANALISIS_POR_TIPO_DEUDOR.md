# Análisis por Tipo de Deudor — Convenio Concursal (Ley 20.720)

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — estructura de diseño. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Fuentes:** Ley N° 20.720 (arts. 2, 57, 66, 79, 95, 260, 264, 266, 268 y relacionados), Ley 21.563.

### Comparación general

| Dimensión | Empresa Deudora | Persona Deudora |
|-----------|-----------------|-----------------|
| Procedimiento | Reorganización Judicial | Renegociación |
| Autoridad | Tribunal | SUPERIR |
| Objetivo principal | Continuidad del giro | Rehabilitación personal |
| Quórum de aprobación | Consentimiento deudor + 2/3 acreedores presentes que representen ≥2/3 pasivo de la clase | Voto deudor + 2 o más acreedores que representen >50% del pasivo reconocido |
| Efecto vinculante | Todos los créditos anteriores a la Resolución de Reorganización | Todos los de la nómina reconocida |
| Rehabilitación | Continuidad empresarial | Rehabilitación plena (art. 268) |
| Riesgo si falla | Liquidación de oficio | Ejecución de bienes / liquidación |

### 1. Empresa Deudora — Acuerdo de Reorganización Judicial

**Características clave**
- Se tramita ante tribunal con Veedor.
- Protección Financiera Concursal desde la Resolución de Reorganización.
- Votación por clases o categorías (valistas, garantizados, etc.).

**Quórum (art. 79)**
- Consentimiento del deudor.
- Dos tercios o más de los acreedores presentes que representen al menos dos tercios del pasivo con derecho a voto de la clase.

**Efectos principales**
- Vincula créditos anteriores a la Resolución (art. 66).
- Permite novación, remisión o reestructuración.
- Efectos diferenciados sobre garantías según bien esencial y voto del acreedor (arts. 94-95).
- Fin del período de protección al aprobarse el acuerdo.
- Incumplimiento puede derivar en liquidación.

**Orientación estratégica al deudor**
1. Negociar previamente con acreedores que permitan alcanzar el 2/3 por clase.
2. Declarar correctamente bienes esenciales para proteger el giro.
3. Diseñar propuesta realista para evitar incumplimiento y liquidación.
4. Excluir personas relacionadas del cómputo de quórum.
5. Abstenerse si no hay visibilidad de quórum alcanzable.

### 2. Persona Deudora — Acuerdo de Renegociación

**Características clave**
- Se tramita ante SUPERIR.
- Requisitos: ≥2 deudas vencidas >90 días, >80 UF, sin demanda de liquidación notificada.
- Efectos protectores inmediatos desde admisibilidad (art. 264).

**Quórum (art. 266)**
- Voto del deudor.
- Dos o más acreedores que en conjunto representen más del 50% del pasivo reconocido.
- Personas relacionadas y ciertos garantizados que votan en contra se excluyen del cómputo.

**Efectos principales (art. 268)**
- Obligaciones se extinguen, novan o repactan según lo acordado.
- Rehabilitación plena del deudor para todos los efectos legales.
- Vincula a todos los de la nómina, hayan o no asistido.
- No libera fiadores ni codeudores.
- Certificado de incobrabilidad para deudas remitidas.

**Orientación estratégica al deudor**
1. Concentrar negociación en acreedores que superen el 50%.
2. Incluir el mayor pasivo posible en la nómina para maximizar vinculación.
3. Aprovechar suspensión de ejecuciones e intereses moratorios durante el procedimiento.
4. Planificar uso de la rehabilitación post-acuerdo.
5. Abstenerse si el pasivo está demasiado atomizado y no se alcanza el 50%.

### Reglas de diseño del módulo

1. Clasificar primero el tipo de deudor (Empresa / Persona) antes de cualquier recomendación.
2. Calcular quórum alcanzable por tipo antes de sugerir presentación.
3. Marcar como [I] o [S] toda estimación de quórum o efecto.
4. Priorizar siempre la vía que preserve la continuidad o la rehabilitación del deudor.
5. Exigir Human Gate antes de cualquier output formal.
6. No recomendar liquidación si existe vía de acuerdo viable.

### Plantilla de análisis por tipo (sintética)

```yaml
tipo_deudor: EMPRESA | PERSONA
pasivo_relevante: null
quorum_requerido: "2/3 + 2/3 clase" | ">50% + 2 acreedores"
quorum_alcanzable: true | false | ND
efectos_esperados: []
riesgos: ["liquidación", "ejecución bienes"]
estrategia_deudor: "Negociar con acreedores clave" | "Abstenerse"
certeza: "[ND]"
human_gate: true
```

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Estructura de diseño. No constituye asesoría legal ni acredita el módulo.
