# Quórum de Aprobación — Acuerdo de Reorganización / Renegociación

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — detalle normativo. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Fuentes:** Ley N° 20.720 (arts. 79, 83, 96, 266 y definiciones de quórum), Ley 21.563, criterios SUPERIR.

### 1. Acuerdo de Reorganización Judicial (Empresa Deudora)

**Quórum de aprobación (art. 79):**
- Consentimiento expreso del Deudor **+**
- Voto conforme de **dos tercios o más de los acreedores presentes**, que representen **al menos dos tercios del total del pasivo con derecho a voto** de la respectiva clase o categoría.

**Notas importantes:**
- Se vota por clases/categorías por separado (valistas, garantizados, etc.).
- Personas relacionadas con el deudor no votan y sus créditos no se computan en el pasivo.
- Cesionarios de créditos adquiridos en los 30 días previos al inicio del procedimiento no pueden votar.
- Si no se alcanza el quórum o el deudor no consiente → el tribunal dicta Resolución de Liquidación de oficio (art. 96), salvo que la junta disponga lo contrario por Quórum Especial.

**Definiciones de quórum (art. 2):**
- Quórum Especial: 2/3 del pasivo total con derecho a voto.
- Quórum Calificado: mayoría absoluta del pasivo.
- Quórum Simple: mayoría del pasivo presente en la junta.

### 2. Acuerdo de Renegociación (Persona Deudora)

**Quórum de aprobación (art. 266):**
- Voto conforme de la Persona Deudora **+**
- Voto de **dos o más acreedores que en conjunto representen más del 50% del pasivo reconocido**.

**Exclusiones:**
- Créditos de Personas Relacionadas no se consideran para el quórum ni para la votación.
- Acreedores garantizados que asisten y votan en contra se excluyen del cómputo en ciertos supuestos.

**Efecto estratégico:** El acuerdo obliga a todos los acreedores incluidos en la nómina, hayan o no asistido o votado.

### Orientación estratégica al deudor

| Situación | Acción recomendada | Riesgo si falla |
|-----------|--------------------|-----------------|
| Empresa viable con acreedores clave negociables | Priorizar reorganización y negociar previamente el 2/3 | Liquidación automática |
| Persona Deudora con mayoría de pasivo concentrada | Enfocarse en 2+ acreedores >50% | Paso a ejecución/liquidación de bienes |
| Presencia de personas relacionadas | Excluirlas del cómputo; no depender de ellas | Invalidación del quórum |
| Garantizados hostiles | Negociar trato diferenciado o excluir del cómputo cuando la norma lo permita | Bloqueo del acuerdo |

### Reglas de diseño del módulo
1. Calcular siempre el quórum mínimo alcanzable antes de recomendar presentación.
2. Identificar acreedores clave (los que permiten superar 2/3 o 50%).
3. Abstenerse si no hay datos suficientes de pasivo por clase o de disposición de los acreedores.
4. Marcar como [I] o [S] cualquier estimación de quórum.
5. Exigir Human Gate antes de cualquier recomendación formal.

### Plantilla de evaluación de quórum (sintética)

```yaml
tipo: EMPRESA | PERSONA
pasivo_total_voto: null
acreedores_clave: []
quorum_requerido: "2/3 acreedores + 2/3 pasivo" | ">50% pasivo + 2 acreedores"
quorum_alcanzable: true | false | ND
estrategia_deudor: "Negociar con X e Y antes de presentar"
certeza: "[ND]"
human_gate: true
```

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Detalle normativo de diseño. No constituye asesoría ni acredita el módulo.
