# Estudio de la Revocación Expresa del Poder / Mandato

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — estudio normativo y práctico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Base principal:** Artículos 2163 N°3, 2164, 2165, 2166 y 2173 del Código Civil chileno.

### Concepto

La revocación expresa es el acto unilateral por el cual el mandante declara de manera clara e inequívoca su voluntad de poner término al mandato conferido a una persona determinada.

Se diferencia de la revocación tácita (art. 2164) en que aquí existe una manifestación directa de voluntad de terminar el poder, no solo el encargo del mismo negocio a otra persona.

### Base legal

| Artículo | Contenido relevante |
|----------|---------------------|
| 2163 N°3 | El mandato termina por la revocación del mandante. |
| 2164 | La revocación puede ser expresa o tácita. |
| 2165 | El mandante puede revocar a su arbitrio. La revocación (expresa o tácita) produce efectos desde que el mandatario tiene conocimiento de ella, sin perjuicio del art. 2173. |
| 2166 | El mandante tiene derecho a exigir la restitución de los instrumentos entregados para la ejecución del mandato. |
| 2173 | Protección a terceros de buena fe. |

### Características

1. **Unilateral:** No requiere consentimiento ni justificación del mandatario.
2. **Arbitraria:** El mandante puede revocar cuando quiera (art. 2165).
3. **Recepticia:** Produce efectos desde que el mandatario tiene conocimiento (art. 2165).
4. **Puede ser total o parcial:** Se puede revocar el poder completo o solo ciertas facultades.
5. **No requiere forma solemne específica:** Puede hacerse por escritura pública, documento privado con firma autorizada, o incluso verbalmente, siempre que se pueda probar.

### Forma recomendada en la práctica

| Tipo de poder original | Forma recomendada de revocación expresa |
|------------------------|-----------------------------------------|
| Escritura pública | Escritura pública de revocación + anotación marginal |
| Documento privado con firma autorizada | Documento similar con firma autorizada |
| Poder judicial | Escrito presentado en la causa + constancia de notificación |
| Poder amplio o usado en bancos/registros | Escritura pública + notificación notarial + aviso a terceros |

### Pasos prácticos orientados al deudor

1. **Otorgar la revocación expresa** de forma clara (identificar poder original, mandatario, alcance total o parcial).
2. **Notificar al mandatario** de manera fehaciente (preferente: notificación notarial).
3. **Solicitar anotación marginal** si el poder original es por escritura pública.
4. **Presentar en el expediente** si el poder es judicial (art. 10 CPC).
5. **Avisar a terceros relevantes** (bancos, registros, contrapartes) cuando el poder se usó frente a ellos.
6. **Exigir restitución de instrumentos** (art. 2166) si se entregaron documentos o copias del poder.
7. Conservar toda constancia de forma ordenada.

### Efectos

- Termina el poder respecto de las facultades revocadas desde que el mandatario tiene conocimiento.
- El mandante puede exigir la devolución de los instrumentos entregados (art. 2166).
- Frente a terceros de buena fe sigue aplicando la protección del art. 2173.
- En juicios, el procurador sigue actuando hasta que conste en el expediente (art. 10 CPC).

### Ventajas de la revocación expresa frente a la tácita

| Aspecto | Expresa | Tácita |
|---------|---------|--------|
| Claridad | Alta | Media |
| Alcance | Puede ser total | Limitada al negocio encargado |
| Riesgo de interpretación | Bajo | Mayor |
| Prueba | Documento directo | Existencia del nuevo encargo |
| Recomendación al deudor | Preferente cuando se busca seguridad | Útil solo como complemento |

### Orientación estratégica al deudor

1. **Preferir siempre la revocación expresa** cuando se busca terminar un poder de manera clara y total, especialmente si es amplio o se usó en bancos, registros o juicios.
2. Hacerla por escritura pública cuando el poder original lo fue.
3. Notificar de forma fehaciente al mandatario (la notificación es lo que activa los efectos).
4. Solicitar anotación marginal y presentación en el expediente cuando corresponda.
5. Avisar a terceros relevantes.
6. Exigir la restitución de documentos y copias del poder.
7. Abstenerse de considerar la revocación plenamente efectiva solo con la escritura, sin constancia de notificación.
8. Human Gate obligatorio.

### Plantilla de control (sintética)

```yaml
tipo_revocacion: "expresa"
alcance: "total" | "parcial"
forma: "escritura_publica" | "documento_privado" | "judicial"
notificacion_mandatario: true | false
anotacion_marginal: true | false | NA
consta_en_expediente: true | false | NA
terceros_avisados: true | false | ND
restitucion_instrumentos_solicitada: true | false | NA
recomendacion_deudor: "Suficiente" | "Reforzar notificación" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

### Limitaciones
- La forma no es solemne, pero la prueba del conocimiento es esencial.
- Requiere revisión jurídica humana para el caso concreto.
- No sustituye la notificación al mandatario ni el aviso a terceros cuando corresponda.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Estudio de diseño. No constituye asesoría legal ni acredita el módulo.
