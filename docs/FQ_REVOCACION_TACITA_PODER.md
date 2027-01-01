# Estudio de la Revocación Tácita del Poder / Mandato

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — estudio normativo y práctico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Base principal:** Artículo 2164 del Código Civil chileno.

### Texto legal

**Artículo 2164 del Código Civil:**  
“La revocación del mandante puede ser expresa o tácita. La tácita es el encargo del mismo negocio a distinta persona.  

Si el primer mandato es general y el segundo especial, subsiste el primer mandato para los negocios no comprendidos en el segundo.”

### Concepto y requisitos

La revocación tácita se produce cuando el mandante encarga **el mismo negocio** a una persona distinta del mandatario original.

**Elementos:**
1. Existencia de un mandato previo.
2. Encargo posterior del **mismo negocio** a otra persona.
3. El nuevo encargo debe ser incompatible con el anterior respecto de ese negocio.
4. El primer mandatario debe tener conocimiento de la revocación (art. 2165 CC) para que produzca efectos respecto de él.

**Regla de subsistencia (inciso segundo):**  
Si el primer mandato es **general** y el segundo es **especial**, el primero subsiste para todos los negocios no comprendidos en el segundo.  
En otras palabras, la revocación tácita es parcial en ese caso.

### Efectos

| Ámbito | Efecto |
|--------|--------|
| Respecto del primer mandatario | Termina el poder respecto del negocio encargado a otro, desde que tiene conocimiento (art. 2165). |
| Respecto del segundo mandatario | Adquiere las facultades para ese negocio. |
| Si el primero es general y el segundo especial | El primero sigue vigente para lo no comprendido en el segundo. |
| Frente a terceros | Sigue aplicando la protección del art. 2173 CC (terceros de buena fe). |

### Diferencias con la revocación expresa

| Aspecto | Revocación expresa | Revocación tácita |
|---------|--------------------|-------------------|
| Manifestación | Declaración clara de terminar el mandato | Encargo del mismo negocio a otra persona |
| Alcance habitual | Puede ser total o parcial | Limitada al negocio encargado |
| Prueba | Escritura o documento de revocación | Existencia del nuevo encargo + conocimiento |
| Riesgo de interpretación | Bajo si es clara | Mayor (¿es “el mismo negocio”?) |

### Aplicación práctica en contexto judicial

En materia procesal, la designación de un nuevo patrocinante y poder suele operar como revocación tácita del anterior (art. 10 CPC exige que conste en el proceso).  
Sin embargo, la jurisprudencia ha sido exigente: debe quedar claro en el expediente que el mandato anterior expiró.

### Riesgos para el deudor

1. **Ambigüedad del “mismo negocio”:** Si no queda claro que el nuevo encargo cubre exactamente el mismo asunto, el primer poder puede subsistir.
2. **Subsistencia del poder general:** Un poder general amplio puede seguir vigente para otros negocios no cubiertos por el especial.
3. **Falta de conocimiento:** Aunque se encargue a otro, el primer mandatario sigue pudiendo actuar válidamente hasta que sepa de la revocación.
4. **Terceros de buena fe:** La protección del art. 2173 sigue aplicando.

### Orientación estratégica al deudor

1. **Preferir la revocación expresa** cuando se busca terminar un poder amplio o de manera total. La tácita es más limitada y genera más riesgo de interpretación.
2. Si se usa la vía tácita (designar nuevo mandatario), hacerlo de forma clara y documentada, idealmente en escritura pública o en el expediente judicial.
3. Notificar al primer mandatario de la designación del nuevo (para activar los efectos del art. 2165).
4. Si el poder original es general, evaluar si conviene revocarlo expresamente en su totalidad y no solo encargar un negocio específico.
5. En juicios, presentar escrito designando nuevo patrocinio y poder, solicitando que se tenga por revocado el anterior.
6. Conservar constancia del nuevo encargo y de la notificación al mandatario anterior.
7. Abstenerse de confiar solo en la revocación tácita cuando el poder original es amplio o se usó frente a bancos y registros.
8. Human Gate obligatorio.

### Plantilla de evaluación (sintética)

```yaml
tipo_revocacion: "tacita"
primer_mandato: "general" | "especial"
segundo_mandato: "especial" | "general"
mismo_negocio: true | false | ND
subsiste_primer_poder: true | false | ND
conocimiento_primer_mandatario: true | false | ND
recomendacion_deudor: "Suficiente" | "Preferir expresa" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

### Limitaciones
- La interpretación de qué constituye “el mismo negocio” puede variar según el caso.
- Requiere revisión jurídica humana para aplicación concreta.
- No sustituye la revocación expresa cuando se busca seguridad total.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Estudio de diseño. No constituye asesoría legal ni acredita el módulo.
