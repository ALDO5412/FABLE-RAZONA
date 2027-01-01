# Revocación Judicial del Poder / Mandato

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — análisis de diseño. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Fuentes:** Código Civil arts. 2163-2165 y 2173; Código de Procedimiento Civil arts. 6, 7 y 10; contexto Ley 20.720.

### Distinción fundamental

| Tipo de revocación | Vía principal | Cuándo se usa |
|--------------------|---------------|---------------|
| Extrajudicial (notarial) | Escritura pública o documento con firma autorizada + notificación | Vía ordinaria y preferente |
| Judicial | Hacer constar la revocación en el proceso + eventuales incidentes | Cuando el poder es judicial y se necesita que conste en el expediente, o cuando el mandatario sigue actuando |

**Regla general:** El mandante puede revocar el mandato a su arbitrio (art. 2165 CC). La vía judicial no es un juicio autónomo de revocación, sino el mecanismo para hacer oponible la revocación dentro de un proceso judicial.

### Mandato judicial (Código de Procedimiento Civil)

**Art. 10 CPC:**  
El procurador legalmente constituido conserva su carácter mientras en el proceso no haya testimonio de la expiración de su mandato.

**Consecuencias prácticas:**
- Aunque se revoque notarialmente, el procurador sigue actuando válidamente en el juicio hasta que la revocación conste en el expediente.
- Es necesario presentar la revocación notarial (o un escrito de revocación) en la causa para que el tribunal tenga por terminado el poder.
- La designación de un nuevo mandatario judicial suele operar como revocación tácita del anterior, pero conviene hacerlo constar expresamente.

**Pasos orientados al deudor:**
1. Otorgar revocación notarial del poder judicial.
2. Presentar escrito en la causa (o en el procedimiento concursal) acompañando la revocación y solicitando que se tenga por terminado el mandato.
3. Notificar al mandatario y a la contraparte.
4. Designar nuevo patrocinio y poder si se desea continuar representado.

### En contexto concursal (Ley 20.720)

| Situación | Efecto sobre poderes | Acción recomendada al deudor |
|-----------|----------------------|------------------------------|
| Reorganización / Renegociación | El deudor conserva administración (con restricciones y veedor). Poderes pueden seguir vigentes. | Revisar y revocar poderes no deseados; hacer constar en el proceso si son judiciales. |
| Liquidación | El deudor pierde la administración de los bienes. El liquidador asume representación. | Los poderes anteriores suelen quedar sin efecto práctico; confirmar con el liquidador y el tribunal. |
| Poder judicial en juicios paralelos | Art. 10 CPC sigue aplicando. | Hacer constar la revocación en cada causa relevante. |

### Cuándo puede requerirse intervención judicial adicional

- El mandatario continúa actuando después de ser notificado de la revocación y ello causa perjuicio.
- Se necesita dejar constancia formal en el expediente de un proceso en curso.
- Existe disputa sobre la validez o alcance de la revocación.
- En liquidación, para aclarar frente al liquidador o terceros qué poderes quedaron sin efecto.

En estos casos se puede:
- Presentar escrito incidental o de mero trámite en la causa existente.
- En casos extremos, evaluar acción de responsabilidad contra el mandatario (no es la vía principal de revocación).

### Orientación estratégica al deudor

1. Preferir siempre la revocación notarial + presentación en el proceso (más rápida y menos costosa).
2. No confiar solo en la revocación notarial si hay un juicio en curso: debe constar en el expediente.
3. Revisar todos los poderes vigentes (civiles y judiciales) al inicio de un procedimiento concursal.
4. Abstenerse de revocar si el mandatario está gestionando activamente a favor del deudor y se necesita continuidad.
5. Human Gate obligatorio antes de presentar cualquier escrito judicial de revocación.

### Plantilla de evaluación (sintética)

```yaml
tipo_poder: CIVIL | JUDICIAL
proceso_existente: true | false
revocacion_notarial_hecha: true | false
consta_en_expediente: true | false | ND
accion_recomendada: "Presentar escrito en causa" | "Solo notarial" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Análisis de diseño. No constituye asesoría legal ni acredita el módulo.
