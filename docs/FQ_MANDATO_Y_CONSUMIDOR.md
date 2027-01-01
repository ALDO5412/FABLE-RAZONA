# Término y Modificación de Mandato + Demanda en Juzgado de Policía Local (Ley del Consumidor)

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — herramientas prácticas. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Fuentes:** Código Civil (arts. 2116 y ss., 2163 y ss.), Ley 19.496 (Protección al Consumidor), Ley 18.287 (Procedimiento JPL), Ley 20.009 (fraudes bancarios), contexto Ley 20.720.

### 1. Término de mandato (revocación)

**Causales relevantes (Código Civil)**
- Revocación expresa o tácita por el mandante (arts. 2163-2165).
- Muerte o interdicción del mandante o mandatario.
- Si el mandante o mandatario entra en procedimiento de liquidación concursal.
- Renuncia del mandatario.
- Cumplimiento del negocio encomendado.

**Cómo hacerlo (orientado al deudor)**
1. Otorgar revocación ante notario (escritura pública o documento con firma autorizada).
2. Notificar formalmente al mandatario y a las instituciones donde se usaba el poder (bancos, tribunales, etc.).
3. Conservar copia notarial y constancia de notificación.
4. En contexto concursal: evaluar si el poder vigente podría ser usado en contra del interés del deudor y revocarlo oportunamente.

**Estrategia al deudor:** Revocar poderes amplios otorgados a terceros (incluyendo familiares o exasesores) antes o durante el procedimiento para evitar actos no controlados.

### 2. Modificar mandato

**Formas**
- Otorgar un nuevo poder que limite, amplíe o precise facultades del anterior.
- La revocación tácita opera cuando se encarga el mismo negocio a otra persona o se realiza personalmente (art. 2164).
- Recomendable formalizar por notario para oponibilidad frente a terceros.

**Contenido recomendado en el nuevo poder**
- Facultades específicas y limitadas.
- Plazo de vigencia o condición de término.
- Prohibición de subdelegar si no se desea.
- Exclusión expresa de actos de disposición no necesarios.

**Estrategia al deudor:** Sustituir poderes generales por especiales con vigencia limitada, especialmente durante reorganización o renegociación.

### 3. Demanda en Juzgado de Policía Local — Ley del Consumidor contra banco

**Competencia y acciones**
- Juzgado de Policía Local del domicilio del consumidor o del proveedor (Ley 19.496).
- Acciones: denuncia por infracción + demanda civil de indemnización de perjuicios (pueden ir juntas).
- Procedimiento: Ley 18.287 (oral, concentrado, no exige abogado obligatorio).
- En fraudes bancarios (Ley 20.009): el banco puede demandar al usuario por dolo/culpa grave; el usuario puede demandar o defenderse alegando infracción a deberes de seguridad y restitución.

**Usos estratégicos para el deudor**
- Cobros no reconocidos o abusivos.
- Negativa a respetar suspensión de ejecuciones durante protección financiera o renegociación.
- Incumplimiento de deberes de información o seguridad (Ley 20.009).
- Publicidad engañosa o cláusulas abusivas.

**Pasos prácticos**
1. Reunir prueba: cartolas, avisos, comunicaciones, denuncias.
2. Presentar denuncia-demanda en el JPL competente (formulario SERNAC disponible).
3. Asistir a la audiencia; no comparecer puede dejar la causa solo con la versión del banco.
4. Solicitar multa + indemnización si hay perjuicios.

**Estrategia al deudor:** Usar la vía de consumo como herramienta de presión o defensa cuando el banco actúe fuera de los límites de la Ley 20.720 o de la Ley 19.496, especialmente durante el período de protección.

### Reglas de diseño del módulo

1. Identificar si existen poderes vigentes que deban revocarse o limitarse.
2. Evaluar si hay actos bancarios susceptibles de reclamo en JPL.
3. Abstenerse si no hay prueba mínima o si la vía concursal ya resuelve el conflicto.
4. Marcar como [I] cualquier recomendación de acción judicial o notarial.
5. Exigir Human Gate antes de sugerir demanda o revocación formal.
6. Priorizar siempre la protección del patrimonio y la continuidad/rehabilitación del deudor.

### Plantilla de evaluación (sintética)

```yaml
tipo_herramienta: REVOCACION_MANDATO | MODIFICACION_MANDATO | DEMANDA_JPL_CONSUMIDOR
contexto: EMPRESA | PERSONA | BANCO
fundamento: "Art. 2163 CC" | "Ley 19.496" | "Ley 20.009"
prueba_disponible: true | false | ND
recomendacion_deudor: "Proceder" | "Abstenerse" | "Consultar humano"
certeza: "[I]"
human_gate: true
```

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Herramientas prácticas de diseño. No constituyen asesoría legal ni acreditan el módulo.
