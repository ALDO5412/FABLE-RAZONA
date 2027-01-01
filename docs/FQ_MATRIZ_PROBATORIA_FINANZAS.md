# Matriz Probatoria y Cálculos Financieros — FQ-P05

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — estructura y reglas. Requiere implementación reproducible y revisión humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Dependencia:** FQ-P04 para cierre.

### Principios
- Toda conclusión financiera o probatoria debe ser reproducible y reconciliable.
- Ningún cálculo sin fórmula explícita y fuente normativa.
- Matriz hecho-evidencia-norma-carga-contradicción obligatoria.
- Abstención si falta evidencia decisiva o norma aplicable.
- Resultados marcados con certeza: [V], [I], [S], [ND].

### Matriz probatoria (plantilla)

| Hecho | Evidencia disponible | Norma aplicable | Carga de la prueba | Contradicción | Certeza | Acción |
|-------|----------------------|-----------------|--------------------|---------------|---------|--------|
| Cesación de pagos | Documentos / declaraciones | Ley 20.720 | Deudor / Acreedor | — | [ND] | Requerir más evidencia |
| Existencia de crédito | Título / contrato | Código Civil / Ley 20.720 | Acreedor | — | [ND] | Verificar |
| Garantía real | Inscripción / contrato | Código Civil | Acreedor | — | [ND] | Confirmar vigencia |
| ... | ... | ... | ... | ... | ... | ... |

### Cálculos financieros (reglas base)
1. **Intereses**: Aplicar tasa legal o contractual según norma vigente a la fecha. Documentar fórmula.
2. **Prelación**: Seguir orden del Código Civil arts. 2465 y ss. + disposiciones especiales de Ley 20.720.
3. **Pasivos**: Listado completo con montos, fechas y naturaleza. Reconciliar con declaraciones.
4. **Escenarios**:
   - Base (datos verificados).
   - Adverso (supuestos razonables marcados [S]).
   - Abstención cuando falte dato decisivo.
5. Todo cálculo debe poder reejecutarse con los mismos insumos y producir el mismo resultado.

### Estrategia procesal (borrador)
- Plazos críticos (Protección Financiera, presentación de créditos, impugnaciones).
- Riesgos identificados y mitigaciones.
- Recomendación de Human Gate antes de cualquier acto procesal.

### Criterios de aceptación FQ-P05
- [ ] Matriz poblada con al menos un caso sintético de referencia.
- [ ] Cálculos de intereses y prelación reproducibles (código + tests).
- [ ] Pruebas de límites y reconciliación.
- [ ] Ninguna conclusión sin respaldo normativo o evidencia.
- [ ] Revisión humana de los casos de referencia.
- [ ] Evidencia en CI.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Estructura de diseño. No acredita cálculos ni matriz hasta implementación y validación.
