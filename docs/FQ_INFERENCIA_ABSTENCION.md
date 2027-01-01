# Reglas de Inferencia, Contraste y Abstención — FQ-P04

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — reglas de diseño. Requiere implementación, casos de referencia y revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Dependencias:** FQ-P01, FQ-P02, FQ-P03 para cierre.

### Principios fundamentales
- No inventar hechos, normas ni resultados.
- Toda conclusión debe estar respaldada por norma o jurisprudencia trazable.
- Ante datos decisivos faltantes → abstención explícita.
- Human Gate obligatorio para decisiones de alto impacto.
- Etiquetas de certeza obligatorias: [V] verificado, [I] inferido, [S] supuesto, [ND] no determinado.

### Reglas de inferencia
1. **Especialidad**: La norma especial (Ley 20.720) prevalece sobre la general cuando hay conflicto.
2. **Temporalidad**: Aplicar la norma vigente a la fecha del hecho o del inicio del procedimiento, considerando transitorios.
3. **Concurrencia**: Registrar explícitamente cuando dos normas o fallos sean aplicables y su orden de preferencia.
4. **Excepciones**: Identificar y aplicar excepciones legales (inembargabilidad, créditos privilegiados, etc.) solo con respaldo normativo.
5. **Escenarios adversos**: Evaluar el peor caso razonable cuando falte información no decisiva, y marcarlo como [I] o [S].

### Reglas de abstención (obligatorias)
Se debe abstener y devolver `[ND]` + explicación cuando falte cualquiera de estos datos decisivos:
- Tipo de deudor (Empresa vs Persona).
- Existencia de cesación de pagos o causal específica.
- Montos y naturaleza de los créditos principales.
- Existencia de garantías reales.
- Fecha relevante para plazos (inicio de procedimiento, notificación, etc.).
- Jurisdicción competente.

Respuesta estándar de abstención:
```json
{
  "resultado": "ABSTENCION",
  "certeza": "[ND]",
  "motivo": "Falta dato decisivo: <descripción>",
  "datos_requeridos": [],
  "norma_aplicable_parcial": null
}
```

### Contraste
- Comparar resultado de la ruta jurídica con el inventario normativo y el corpus de jurisprudencia.
- Si hay contradicción no resuelta → marcar y escalar a revisión humana.
- No emitir conclusión final sin contraste positivo.

### Criterios de aceptación FQ-P04
- [ ] Casos de referencia (positivos, negativos y de abstención) con resultados esperados.
- [ ] Revisión jurídica humana de los casos de referencia.
- [ ] Implementación en código que respete las reglas.
- [ ] Pruebas automatizadas que verifiquen abstención y contraste.
- [ ] Evidencia en CI sobre SHA integrado.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Estas reglas son de diseño. No se consideran acreditadas hasta implementación y validación humana.
