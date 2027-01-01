# Estudio de la Revocación en el Mandato Mercantil

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — estudio normativo y práctico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Base principal:** Código de Comercio (especialmente art. 241) + normas de publicidad registral + Código Civil en lo no regulado.

### Concepto de mandato comercial

El mandato comercial es el contrato por el cual una persona encarga la ejecución de uno o más negocios lícitos de comercio a otra, que se obliga a administrarlos gratuitamente o mediante retribución y a dar cuenta de su desempeño (art. 233 Código de Comercio).

Cuando versa sobre una o más operaciones mercantiles individualmente determinadas, toma el nombre de **comisión** (art. 235).

### Regla especial de irrevocabilidad (art. 241 Código de Comercio)

**Artículo 241:**  
“El comitente no puede revocar a su arbitrio la comisión aceptada, cuando su ejecución interesa al comisionista o a terceros.”

Esta norma constituye la principal diferencia con el mandato civil.

| Situación | ¿Puede revocarse a arbitrio? |
|-----------|------------------------------|
| Comisión cuya ejecución interesa solo al comitente | Sí (regla general) |
| Comisión cuya ejecución interesa al comisionista | No |
| Comisión cuya ejecución interesa a terceros | No |
| Mandato comercial general (no comisión específica) | Regla civil (revocable), salvo que se configure interés del mandatario o terceros |

### Otras reglas relevantes del Código de Comercio

| Artículo | Contenido |
|----------|-----------|
| 240 | La comisión no se acaba por la muerte del comitente (pasa a herederos). |
| 277 | Si se revoca antes de evacuar el encargo, se debe retribución proporcional por el trabajo realizado antes del conocimiento de la revocación. |
| 242 | La renuncia del comisionista no pone término a la comisión si causa perjuicio irreparable al comitente. |

### Publicidad y oponibilidad a terceros en materia mercantil

En el mandato mercantil, especialmente cuando se trata de poderes de sociedades o factores, la publicidad registral tiene mayor relevancia:

- Inscripción / subinscripción en el **Registro de Comercio** del Conservador de Bienes Raíces.
- Publicación en el Diario Oficial cuando corresponda a modificaciones societarias.
- Certificados de vigencia de poderes.

La falta de inscripción o subinscripción de la revocación puede hacer que terceros de buena fe sigan protegidos (aplicación del art. 2173 CC + normas mercantiles de publicidad).

### Diferencias principales con el mandato civil

| Aspecto | Mandato civil | Mandato mercantil / Comisión |
|---------|---------------|------------------------------|
| Revocabilidad | A arbitrio del mandante (art. 2165 CC) | Limitada cuando interesa al comisionista o a terceros (art. 241 C. de Comercio) |
| Publicidad | Menos exigente | Mayor relevancia del Registro de Comercio |
| Remuneración | Puede ser gratuito | Presuntamente onerosa |
| Muerte del comitente | Termina el mandato | La comisión no termina (art. 240) |

### Riesgos para el deudor / comitente

1. **Irrevocabilidad por interés del comisionista o terceros:** Si el mandato fue otorgado en interés del mandatario o de terceros, puede no ser revocable a arbitrio.
2. **Publicidad registral:** La revocación puede no ser oponible a terceros mientras no se subinscriba en el Registro de Comercio.
3. **Terceros de buena fe:** Sigue aplicando la protección del art. 2173 CC.
4. **Retribución proporcional:** Aunque se revoque, puede deberse pago por el trabajo ya realizado (art. 277).
5. **Uso en contratos de adhesión o financieros:** A veces se incluyen cláusulas de irrevocabilidad que deben analizarse según la normativa de consumo o financiera aplicable.

### Orientación estratégica al deudor

1. **Evaluar previamente** si el mandato mercantil podría considerarse irrevocable por interés del comisionista o de terceros (art. 241).
2. Si es revocable, preferir la **revocación expresa** por escritura pública.
3. **Subinscribir** la revocación en el Registro de Comercio cuando el poder estaba inscrito.
4. Notificar al mandatario de forma fehaciente.
5. Avisar a bancos, registros y contrapartes relevantes.
6. Solicitar certificados de vigencia actualizados después de la revocación.
7. Documentar el alcance del interés del mandatario o terceros si se pretende argumentar irrevocabilidad o su inexistencia.
8. Abstenerse de asumir que un mandato mercantil es siempre revocable a arbitrio.
9. Human Gate obligatorio.

### Plantilla de evaluación (sintética)

```yaml
tipo_mandato: "comision" | "mandato_comercial_general"
interesa_comisionista_o_terceros: true | false | ND
revocable_a_arbitrio: true | false | ND
inscrito_registro_comercio: true | false
revocacion_subinscrita: true | false | NA
notificacion_mandatario: true | false
terceros_avisados: true | false | ND
recomendacion_deudor: "Revocable y oponible" | "Reforzar publicidad" | "Posible irrevocabilidad" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

### Limitaciones
- La irrevocabilidad del art. 241 es de interpretación restrictiva y depende de la existencia real de interés del comisionista o de terceros.
- La doctrina discute si esta regla se aplica solo a la comisión o también a otros mandatos comerciales.
- Requiere análisis del caso concreto y revisión jurídica humana.
- No sustituye las reglas del Código Civil en lo no regulado específicamente.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Estudio de diseño. No constituye asesoría legal ni acredita el módulo.
