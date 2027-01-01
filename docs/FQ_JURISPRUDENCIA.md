# Jurisprudencia Trazable FQ-P03
## Corpus de fallos y criterios administrativos oficiales

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — estructura y reglas. No contiene fallos inventados.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Dependencia:** FQ-P02 para cierre formal.

### Principios obligatorios
- Solo fallos y criterios de fuentes oficiales (tribunales chilenos, SUPERIR, Contraloría cuando aplique).
- Toda cita debe incluir: tribunal/organismo, rol o número, fecha, partes (cuando públicas), fundamento relevante y enlace o referencia verificable.
- Citas inexistentes o no verificables → rechazo automático.
- Contradicciones entre fallos deben registrarse explícitamente.
- No se usan fallos como fundamento hasta validación humana y registro en el corpus versionado.

### Estructura de registro (plantilla)

```yaml
id: FQ-JUR-XXX
tipo: fallo | criterio_administrativo | dictamen
tribunal_organismo: ""
rol_numero: ""
fecha: YYYY-MM-DD
materia: ""  # ej. Protección Financiera, prelación, desasimiento
fundamento_clave: ""
articulos_aplicados: []
resultado: ""
contradicciones: []
fuente_oficial: ""  # enlace leychile, pjud, superir, etc.
estado_validacion: pendiente_revision_humana
notas: ""
```

### Fuentes oficiales recomendadas
- Poder Judicial de Chile (pjud.cl) — búsquedas de roles.
- Biblioteca del Congreso Nacional / Ley Chile.
- Superintendencia de Insolvencia y Reemprendimiento (criterios, oficios, NCG).
- Jurisprudencia sistematizada de Cortes de Apelaciones y Corte Suprema en materia concursal.

### Reglas de incorporación
1. Buscar y verificar el fallo en fuente primaria antes de registrarlo.
2. Extraer solo el fundamento relevante para FABLE QUIEBRA (no copiar textos extensos sin necesidad).
3. Marcar contradicciones con otros fallos del corpus.
4. Revisión jurídica humana obligatoria antes de usar en inferencias.
5. Abstención si no hay fallo trazable aplicable.

### Criterios de aceptación FQ-P03
- [ ] Corpus inicial con al menos los fallos/criterios de referencia más relevantes (a definir por revisión humana).
- [ ] Todas las citas verificables en fuente oficial.
- [ ] Registro de contradicciones.
- [ ] Vinculación a rutas de FQ-P02.
- [ ] Evidencia en CI o acta de aceptación.

**Ejemplo de entrada (ilustrativa, no verificada — no usar como fundamento):**
```yaml
id: FQ-JUR-EJEMPLO
tipo: fallo
tribunal_organismo: "Corte de Apelaciones de Santiago"
rol_numero: "XXXX-YYYY"
fecha: "2024-XX-XX"
materia: "Protección Financiera Concursal"
fundamento_clave: "Ejemplo de estructura solamente"
estado_validacion: pendiente_revision_humana
notas: "Reemplazar por fallo real verificado. No inventar."
```

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Este documento define el formato y las reglas. El corpus real debe ser poblado con fuentes verificadas y revisión humana.
