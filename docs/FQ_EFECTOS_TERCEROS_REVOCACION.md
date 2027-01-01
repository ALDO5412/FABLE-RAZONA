# Análisis de Efectos de la Revocación del Poder frente a Terceros

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — análisis normativo y práctico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Base principal:** Artículo 2173 del Código Civil chileno + arts. 2165 y 707.

### Texto del artículo 2173 del Código Civil

“En general, todas las veces que el mandato expira por una causa ignorada del mandatario, lo que éste haya hecho en ejecución del mandato será válido y dará derecho a terceros de buena fe contra el mandante.

Quedará asimismo obligado el mandante, como si subsistiera el mandato, a lo que el mandatario sabedor de la causa que lo haya hecho expirar, hubiere pactado con terceros de buena fe; pero tendrá derecho a que el mandatario le indemnice.

Cuando el hecho que ha dado causa a la expiración del mandato hubiere sido notificado al público por periódicos, y en todos los casos en que no pareciere probable la ignorancia del tercero, podrá el juez en su prudencia absolver al mandante.”

### Regla general de protección a terceros

La revocación **no es automáticamente oponible** a los terceros de buena fe.

| Situación | Efecto frente al tercero de buena fe |
|-----------|---------------------------------------|
| Mandatario ignora la revocación | Los actos son válidos y obligan al mandante |
| Mandatario conoce la revocación, pero el tercero está de buena fe | El mandante queda obligado; puede repetir contra el mandatario |
| Tercero está de mala fe (conoce la revocación) | La revocación es oponible; el acto no obliga al mandante |
| Publicidad por periódicos o ignorancia improbable | El juez puede absolver al mandante (inciso final) |

### Buena fe y carga de la prueba

- La buena fe se presume (art. 707 CC).
- La carga de probar que el tercero conocía la revocación (o que no era probable su ignorancia) recae sobre el **mandante**.
- No basta con probar que el mandatario fue notificado; se debe acreditar el conocimiento o la mala fe del tercero.

### Mecanismos para hacer oponible la revocación a terceros

| Mecanismo | Utilidad | Limitación |
|-----------|----------|------------|
| Notificación directa al tercero | Alta | Solo alcanza a quienes se notifica |
| Anotación marginal en escritura pública | Media-Alta | Útil como publicidad, no siempre decisiva sola |
| Publicación en periódicos / Diario Oficial | Media-Alta | Elemento relevante (inc. final art. 2173), no absoluto |
| Inscripción en Registro de Comercio (cuando aplica) | Alta en contexto mercantil | Depende del tipo de poder y sociedad |
| Presentación en expediente judicial | Alta en el proceso | Solo para la causa específica |

### Riesgos principales para el deudor

1. El mandatario sigue actuando válidamente frente a terceros de buena fe mientras no se acredite su conocimiento.
2. Aunque el mandatario ya sepa, el mandante puede quedar obligado frente a terceros de buena fe (con derecho de repetición).
3. La sola escritura de revocación no basta para oponerla a terceros.
4. La publicidad (periódicos, Diario Oficial, registros) ayuda, pero no garantiza automáticamente la absolución del mandante.

### Orientación estratégica al deudor

1. **Notificar al mandatario de forma fehaciente** (preferente notarial) para activar los efectos del art. 2165.
2. **Avisar directamente a los terceros relevantes** con los que el poder se usó o podría usarse (bancos, registros, contrapartes, notarios).
3. Solicitar **anotación marginal** si el poder es por escritura pública.
4. Considerar **publicación en periódicos** cuando el poder es amplio y se usó frente a muchos terceros.
5. En juicios, presentar la revocación en el expediente.
6. Conservar toda constancia de notificación y aviso a terceros.
7. Evaluar el riesgo residual frente a terceros no notificados antes de considerar la revocación plenamente oponible.
8. Abstenerse de basar decisiones patrimoniales importantes solo en la escritura de revocación sin medidas de publicidad y notificación.
9. Human Gate obligatorio.

### Plantilla de evaluación de oponibilidad a terceros (sintética)

```yaml
notificacion_mandatario: true | false
terceros_notificados_directamente: true | false | ND
anotacion_marginal: true | false | NA
publicacion_periodicos: true | false
registro_comercio: true | false | NA
carga_prueba_cumplida: true | false | ND
riesgo_residual_terceros: bajo | medio | alto
recomendacion_deudor: "Suficiente" | "Reforzar publicidad" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

### Limitaciones
- La protección a terceros de buena fe es amplia.
- La jurisprudencia valora la publicidad, pero no siempre la considera decisiva por sí sola.
- Requiere análisis del caso concreto y revisión jurídica humana.
- No sustituye la notificación al mandatario ni el aviso a terceros.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Análisis de diseño. No constituye asesoría legal ni acredita el módulo.
