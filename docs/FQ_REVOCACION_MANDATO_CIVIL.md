# Exploración de la Revocación del Mandato Civil

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — estudio normativo y práctico. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Base principal:** Artículos 2163 a 2173 del Código Civil chileno.

### Concepto y base legal

El mandato civil termina, entre otras causas, por la **revocación del mandante** (art. 2163 N°3).

**Artículo 2165:**  
“El mandante puede revocar el mandato a su arbitrio, y la revocación, expresa o tácita, produce su efecto desde el día que el mandatario ha tenido conocimiento de ella; sin perjuicio de lo dispuesto en el artículo 2173.”

Características centrales:
- Unilateral y arbitraria (no requiere justificación ni consentimiento del mandatario).
- Recepticia (efectos desde el conocimiento del mandatario).
- Puede ser expresa o tácita (art. 2164).
- No es solemne en su forma, pero la prueba del conocimiento es esencial.

### Modalidades de revocación civil

| Tipo | Descripción | Alcance habitual |
|------|-------------|------------------|
| Expresa | Declaración clara e inequívoca de terminar el mandato | Total o parcial |
| Tácita | Encargo del mismo negocio a distinta persona | Limitada al negocio encargado |
| Parcial | Revocación de solo algunas facultades | Según lo declarado |
| Total | Revocación de todas las facultades | Preferente cuando se busca seguridad |

**Regla del inciso segundo del art. 2164:**  
Si el primer mandato es general y el segundo es especial, el primero subsiste para los negocios no comprendidos en el segundo.

### Efectos principales

| Ámbito | Efecto |
|--------|--------|
| Respecto del mandatario | Termina desde que tiene conocimiento (art. 2165) |
| Restitución de instrumentos | Derecho del mandante a exigirla (art. 2166) |
| Respecto de terceros de buena fe | Protección del art. 2173 (la revocación puede no ser oponible) |
| Mandato judicial | Sigue vigente hasta que conste en el expediente (art. 10 CPC) |

### Forma y formalidades recomendadas

| Poder original | Forma recomendada de revocación |
|----------------|---------------------------------|
| Escritura pública | Escritura pública de revocación + anotación marginal |
| Documento privado | Documento similar con constancia de notificación |
| Poder judicial | Escrito en la causa |
| Poder amplio usado frente a bancos o registros | Escritura pública + notificación notarial + aviso a terceros |

### Diferencias con el mandato mercantil

| Aspecto | Mandato civil | Mandato mercantil / Comisión |
|---------|---------------|------------------------------|
| Revocabilidad a arbitrio | Sí (art. 2165 CC) | Limitada si interesa al comisionista o a terceros (art. 241 C. de Comercio) |
| Publicidad registral | Menos exigente | Mayor relevancia del Registro de Comercio |
| Muerte del mandante | Termina el mandato | La comisión no termina (art. 240 C. de Comercio) |
| Irrevocabilidad por interés | No hay norma expresa | Sí (art. 241) |

### Riesgos principales para el deudor

1. Falta de prueba del conocimiento del mandatario → el poder sigue pudiendo usarse válidamente.
2. Terceros de buena fe → protección del art. 2173.
3. Poder general + revocación tácita parcial → el general puede subsistir para otros negocios.
4. Falta de anotación marginal o aviso a terceros → menor oponibilidad.
5. Mandato judicial no presentado en el expediente → sigue vigente en el proceso.

### Orientación estratégica al deudor

1. **Preferir la revocación expresa** y, cuando el poder original es por escritura pública, hacerla también por escritura pública.
2. Notificar al mandatario de forma fehaciente (preferente notarial).
3. Solicitar anotación marginal en la escritura original.
4. Presentar en el expediente si es poder judicial.
5. Avisar a terceros relevantes (bancos, registros, contrapartes).
6. Exigir la restitución de instrumentos y copias del poder (art. 2166).
7. Evaluar si el mandato podría tener elementos que dificulten la revocación (interés del mandatario o de terceros), aunque en materia civil no hay norma expresa de irrevocabilidad.
8. Conservar toda constancia de forma ordenada.
9. Human Gate obligatorio.

### Plantilla de control (sintética)

```yaml
tipo_revocacion: "expresa" | "tacita" | "parcial" | "total"
forma: "escritura_publica" | "documento_privado" | "judicial"
notificacion_mandatario: true | false
anotacion_marginal: true | false | NA
consta_en_expediente: true | false | NA
terceros_avisados: true | false | ND
restitucion_solicitada: true | false | NA
recomendacion_deudor: "Suficiente" | "Reforzar notificación y publicidad" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

### Limitaciones
- La forma no es solemne, pero la prueba del conocimiento es crítica.
- La protección a terceros de buena fe es amplia.
- En materia civil no existe norma expresa de irrevocabilidad equivalente al art. 241 del Código de Comercio.
- Requiere revisión jurídica humana para el caso concreto.
- No sustituye las reglas especiales del mandato mercantil ni del mandato judicial.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Estudio de diseño. No constituye asesoría legal ni acredita el módulo.
