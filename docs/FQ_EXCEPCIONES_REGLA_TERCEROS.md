# Aclaración de Excepciones a la Regla General de Protección a Terceros

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — aclaración normativa y práctica. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Base principal:** Artículo 2173 del Código Civil (especialmente su inciso final) + normas especiales de irrevocabilidad.

### Regla general (recordatorio)

Por regla general, la revocación del mandato **no es oponible** a los terceros de buena fe. Los actos del mandatario los obligan frente a ellos (art. 2173 incisos 1° y 2°).

La buena fe se presume y la carga de probar la mala fe o el conocimiento del tercero recae sobre el mandante.

### Excepciones principales a la regla general

| Excepción | Fundamento | Efecto | Observación |
|-----------|------------|--------|-------------|
| Notificación al público por periódicos | Art. 2173 inciso final | El juez **puede** absolver al mandante | No es automático; es facultad judicial prudencial |
| No pareciere probable la ignorancia del tercero | Art. 2173 inciso final | El juez **puede** absolver al mandante | Depende de las circunstancias del caso |
| Tercero de mala fe | Lógica del art. 2173 + art. 707 CC | La revocación es oponible | Debe probarse la mala fe |
| Formalidades especiales de publicidad cumplidas | Códigos de Comercio, registros, etc. | Mayor oponibilidad | No siempre decisiva por sí sola |
| Mandato en interés del mandatario o de terceros (irrevocabilidad) | Art. 241 Código de Comercio (mercantil) + doctrina | Puede impedir la revocación misma | Distinto de la oponibilidad a terceros; afecta la facultad de revocar |

### Detalle de las excepciones del inciso final del art. 2173

1. **Notificación al público por periódicos**  
   - Si la expiración del mandato se publicó en periódicos, el juez tiene facultad para absolver al mandante.  
   - La publicación es un elemento relevante, pero **no obliga** al juez a absolver. Es una facultad discrecional basada en la prudencia.

2. **Ignorancia no probable**  
   - Cuando, atendidas las circunstancias, no parezca probable que el tercero ignorara la expiración del mandato.  
   - Ejemplos posibles: relaciones cercanas, acceso fácil a registros públicos, poder muy conocido en un círculo reducido, etc.  
   - También es facultad judicial prudencial.

### Otras situaciones que limitan o modifican la regla

| Situación | Efecto sobre la regla general |
|-----------|-------------------------------|
| Mandato irrevocable por interés del mandatario o tercero (art. 241 C. de Comercio en materia mercantil) | Puede impedir la revocación misma, no solo su oponibilidad |
| Pacto expreso de irrevocabilidad | Su validez es discutida en materia civil; más aceptada en mercantil |
| Formalidades de publicidad específicas (Registro de Comercio, etc.) | Fortalecen la oponibilidad, pero no siempre la determinan de forma absoluta |
| Conocimiento efectivo del tercero | Convierte al tercero en de mala fe → revocación oponible |

### Riesgos y matices para el deudor

1. Las excepciones del inciso final del art. 2173 son **facultades judiciales**, no reglas automáticas.
2. La publicación en periódicos ayuda, pero no garantiza que el juez absuelva.
3. La irrevocabilidad por interés del mandatario o de terceros es una excepción distinta: puede impedir revocar, no solo hacer inoponible la revocación.
4. En contratos de adhesión financieros o de consumo puede haber restricciones legales adicionales a la irrevocabilidad.
5. La carga de probar que se configura alguna excepción sigue siendo exigente.

### Orientación estratégica al deudor

1. No confiar solo en la publicación en periódicos como mecanismo automático de oponibilidad.
2. Preferir la **notificación directa** a los terceros relevantes, que es más segura que las excepciones del inciso final.
3. Documentar todas las circunstancias que permitan argumentar que la ignorancia del tercero no era probable.
4. Evaluar previamente si el mandato podría considerarse irrevocable por interés del mandatario o de terceros (especialmente en materia mercantil).
5. Abstenerse de asumir que una excepción se configura automáticamente solo por haber publicado o anotado.
6. Human Gate obligatorio.

### Plantilla de evaluación de excepciones (sintética)

```yaml
publicacion_periodicos: true | false
ignorancia_no_probable: true | false | ND
tercero_mala_fe_probada: true | false | ND
formalidades_especiales_cumplidas: true | false | NA
mandato_irrevocable_posible: true | false | ND
facultad_judicial_probable: true | false | ND
recomendacion_deudor: "Suficiente" | "Reforzar notificación directa" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

### Limitaciones
- Las excepciones del inciso final son facultativas para el juez.
- La irrevocabilidad es un tema distinto y de interpretación restrictiva en materia civil.
- Requiere análisis del caso concreto y revisión jurídica humana.
- No sustituye la notificación directa a terceros ni al mandatario.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Aclaración de diseño. No constituye asesoría legal ni acredita el módulo.
