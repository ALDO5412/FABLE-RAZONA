# Notificación al Mandatario en la Revocación del Poder

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — detalle normativo y práctico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Fuentes:** Código Civil arts. 2165 y 2173; práctica notarial y procesal chilena.

### Regla legal central

**Artículo 2165 del Código Civil:**  
“El mandante puede revocar el mandato a su arbitrio, y la revocación, expresa o tácita, produce su efecto desde el día que el mandatario ha tenido conocimiento de ella; sin perjuicio de lo dispuesto en el artículo 2173.”

**Consecuencias:**
- La revocación no produce efectos automáticos respecto del mandatario hasta que este toma conocimiento.
- La carga de probar que el mandatario tuvo conocimiento recae sobre el mandante.
- Mientras no se acredite el conocimiento, los actos del mandatario pueden obligar al mandante frente a terceros de buena fe (art. 2173 CC).

**Artículo 2173 del Código Civil (protección a terceros):**  
Si el mandato expira por causa ignorada por el mandatario, lo que este haya hecho es válido y da derecho a terceros de buena fe contra el mandante. Incluso si el mandatario ya sabía, el mandante queda obligado frente a terceros de buena fe, con derecho a repetir contra el mandatario.

### Formas recomendadas de notificación (de mayor a menor seguridad probatoria)

| Forma | Nivel de prueba | Recomendación para el deudor |
|-------|-----------------|------------------------------|
| Notificación notarial (gestión notarial) | Alta | Preferente. El notario deja constancia fehaciente. |
| Carta certificada con aviso de recepción | Media-Alta | Útil cuando el mandatario es de difícil localización. |
| Correo electrónico con acuse de recibo + constancia | Media | Solo si el mandato original lo autoriza o se complementa con otra vía. |
| Notificación personal con testigos | Media | Riesgosa si no se documenta bien. |
| Presentación en causa judicial (art. 10 CPC) | Alta en el proceso | Obligatoria si el poder es judicial y hay juicio en curso. |

### Pasos prácticos orientados al deudor

1. Otorgar la revocación notarial (escritura pública o documento con firma autorizada).
2. Solicitar al notario que practique notificación al mandatario (o encargarla por separado).
3. Conservar:
   - Copia autorizada de la revocación.
   - Constancia de la notificación (acta notarial, comprobante de correo certificado, etc.).
4. Si el poder original es por escritura pública: solicitar anotación marginal de la revocación en la matriz.
5. Si el poder es judicial: presentar escrito en la causa acompañando la revocación y la constancia de notificación.
6. Notificar también a terceros relevantes (bancos, registros, contrapartes) cuando el poder se usaba frente a ellos.

### Modelo breve de carta de notificación

```
[Ciudad], [fecha]

Señor/a
[Nombre completo del mandatario]
RUT [número]
[Dirección o correo]

Por medio de la presente le notifico que con fecha [fecha de la revocación] he revocado expresa, total e irrevocablemente el mandato/poder que le conferí con fecha [fecha del poder original], autorizado ante el notario público don/doña [nombre] de [ciudad].

Desde la fecha en que tome conocimiento de esta notificación, queda sin facultades para actuar en mi representación en virtud de dicho mandato.

Adjunto copia de la revocación notarial.

[Firma del mandante]
[Nombre y RUT]
```

### Riesgos si no se notifica correctamente

- El mandatario puede seguir actuando válidamente.
- Terceros de buena fe pueden exigir el cumplimiento de actos celebrados por el mandatario.
- El mandante queda obligado y solo tiene acción de repetición contra el mandatario (art. 2173).
- En juicios, el procurador sigue representando hasta que conste en el expediente (art. 10 CPC).

### Orientación estratégica al deudor

1. Nunca considerar la revocación completa solo con la escritura notarial: la notificación es el paso que activa los efectos.
2. Preferir siempre notificación notarial cuando el poder es amplio o se usó en bancos/registros.
3. Conservar toda constancia de notificación de forma ordenada.
4. En contexto concursal, notificar también al veedor o liquidador cuando corresponda.
5. Abstenerse de revocar si no se puede asegurar la notificación efectiva y el mandatario está actuando a favor del deudor.
6. Human Gate obligatorio antes de considerar la revocación plenamente efectiva.

### Plantilla de control de notificación (sintética)

```yaml
revocacion_otorgada: true | false
forma_notificacion: "notarial" | "correo certificado" | "judicial" | "otra"
fecha_conocimiento_mandatario: null
constancia_conservada: true | false
anotacion_marginal: true | false | NA
consta_en_expediente: true | false | NA
riesgo_terceros: bajo | medio | alto
certeza: "[I]"
human_gate: true
```

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Detalle de diseño. No constituye asesoría legal ni acredita el módulo.
