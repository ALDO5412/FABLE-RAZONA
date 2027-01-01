# Análisis de la Prueba de Conocimiento del Mandatario

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — análisis normativo y práctico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Fuentes:** Código Civil arts. 2165, 2173 y 1698; jurisprudencia y doctrina (Stitchkin y fallos relevantes).

### 1. Carga de la prueba

**Regla principal (art. 2165 CC):**  
La revocación produce efectos desde el día en que el mandatario tiene conocimiento de ella.

**Carga procesal:**  
Corresponde al **mandante** probar que el mandatario tuvo conocimiento de la revocación.  
Esto se confirma en doctrina (David Stitchkin) y en jurisprudencia de la Corte Suprema: el mandante debe acreditar el conocimiento para liberarse de las obligaciones contraídas por el mandatario.

**Relación con terceros (art. 2173 CC):**  
La buena fe de los terceros se presume (art. 707 CC). El mandante también debe probar, cuando corresponda, que el tercero no estaba de buena fe o que no era probable su ignorancia.

### 2. Medios de prueba admisibles

El Código Civil no exige una forma solemne específica para poner en conocimiento al mandatario. Se admite cualquier medio idóneo (arts. 1698 y 1708 y ss.):

| Medio de prueba | Fuerza probatoria | Recomendación al deudor |
|-----------------|-------------------|-------------------------|
| Acta de notificación notarial | Muy alta | Preferente. Deja constancia fehaciente. |
| Correo certificado con aviso de recepción firmado | Alta | Buena alternativa documentada. |
| Presentación en expediente judicial (art. 10 CPC) | Alta en el proceso | Obligatoria si el poder es judicial. |
| Anotación marginal en escritura pública | Alta (publicidad) | Complementaria y recomendable. |
| Testigos | Media | Útil como complemento; más débil sola. |
| Correo electrónico con acuse | Media | Solo como complemento o si el mandato lo autoriza. |
| Publicación en Diario Oficial o periódicos | Media-Alta (para terceros) | Útil para oponibilidad a terceros (inc. final art. 2173). |

### 3. Elementos que debe contener la prueba de conocimiento

Para ser eficaz, la prueba debería acreditar:
1. Que se puso en conocimiento del mandatario la revocación.
2. La fecha en que ocurrió ese conocimiento.
3. El contenido esencial de la revocación (total o parcial, facultades afectadas).
4. Idealmente, la recepción o toma de conocimiento efectiva (firma, acta, aviso de recepción).

### 4. Riesgos probatorios comunes

- Solo tener la escritura de revocación sin constancia de notificación al mandatario.
- Notificación informal sin respaldo (WhatsApp, llamada, correo sin acuse).
- No presentar la revocación en causas judiciales donde el poder está vigente.
- Confiar únicamente en la anotación marginal sin notificar al mandatario.
- No poder acreditar la fecha exacta del conocimiento.

### Orientación estratégica al deudor

1. **Generar prueba desde el inicio:** Encargar notificación notarial al momento de otorgar la revocación.
2. **Conservar todo:** Acta notarial, comprobantes, copias, fechas.
3. **Doble vía cuando sea posible:** Notificación notarial + presentación en el expediente judicial.
4. **Publicidad adicional:** Anotación marginal y, si el poder se usó ampliamente, considerar aviso en periódicos o notificación a terceros relevantes (bancos, registros).
5. **Abstenerse** de considerar la revocación plenamente efectiva si no se puede probar el conocimiento.
6. Human Gate obligatorio antes de basar decisiones en la eficacia de la revocación.

### Plantilla de evaluación de prueba (sintética)

```yaml
medio_principal: "notarial" | "correo_certificado" | "judicial" | "otro"
fecha_conocimiento_acreditada: true | false | ND
constancia_conservada: true | false
fuerza_probatoria: alta | media | baja
oponible_a_terceros: true | false | ND
riesgo_residual: bajo | medio | alto
recomendacion_deudor: "Suficiente" | "Reforzar prueba" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Análisis de diseño. No constituye asesoría legal ni acredita el módulo.
