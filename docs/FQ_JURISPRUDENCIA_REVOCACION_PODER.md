# Jurisprudencia sobre Revocación de Poder / Mandato

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — selección de criterios jurisprudenciales. Requiere revisión jurídica humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Nota:** Los fallos se resumen en función de su utilidad estratégica para el deudor. No reemplaza la lectura del texto completo.

### Criterios consolidados en la jurisprudencia

1. **Efectos desde el conocimiento del mandatario**  
   La revocación produce efectos desde el día en que el mandatario tiene conocimiento de ella (art. 2165 CC). La jurisprudencia reitera que la ley no exige una forma específica, pero la carga de probar el conocimiento recae sobre el mandante.

2. **Carga de la prueba del conocimiento**  
   Fallos de la Corte Suprema (entre ellos los relativos a causas con roles públicos en pjud.cl) confirman que incumbe al mandante acreditar que el mandatario supo de la revocación. Si no lo prueba, los actos del mandatario pueden obligarlo frente a terceros de buena fe.

3. **Protección a terceros de buena fe (art. 2173 CC)**  
   La buena fe se presume. El mandante debe probar la mala fe del tercero o que no era probable su ignorancia. La publicación en periódicos o Diario Oficial es un elemento relevante, pero no siempre decisivo por sí sola.

4. **Mandato judicial (art. 10 CPC)**  
   El procurador sigue actuando válidamente mientras no haya testimonio en el proceso de que el mandato expiró. La jurisprudencia exige que la revocación conste en el expediente para que cese la representación.

5. **Revocación tácita**  
   El encargo del mismo negocio a otra persona constituye revocación tácita (art. 2164). Si el primer mandato es general y el segundo especial, el primero subsiste para lo no comprendido en el segundo.

### Casos ilustrativos (criterios)

| Tema | Criterio principal | Utilidad para el deudor |
|------|--------------------|-------------------------|
| Conocimiento del mandatario | Debe probarse; no se presume | Generar constancia notarial o judicial |
| Terceros de buena fe | Protección amplia (art. 2173) | Notificar también a terceros relevantes |
| Publicación en Diario Oficial | Elemento útil pero no absoluto | Complementar con notificación directa |
| Poder judicial | Debe constar en el expediente | Presentar escrito de revocación en la causa |
| Exceso de facultades | Actos fuera del poder son inoponibles | Limitar poderes desde el inicio |

### Orientación estratégica al deudor (derivada de la jurisprudencia)

1. **Probar el conocimiento es esencial.** Sin constancia fehaciente, la revocación puede ser ineficaz frente al mandatario y a terceros.
2. **Preferir notificación notarial.** Es el medio que mejor resiste el escrutinio judicial.
3. **En juicios, presentar la revocación en la causa.** El art. 10 CPC exige que conste en el proceso.
4. **Considerar publicidad adicional** cuando el poder se usó frente a muchos terceros (anotación marginal, aviso en periódicos, notificación a bancos).
5. **Abstenerse** de basar decisiones patrimoniales o procesales únicamente en una revocación sin prueba del conocimiento.
6. Human Gate obligatorio antes de considerar la revocación plenamente oponible.

### Limitaciones de esta selección
- No es exhaustiva.
- Los fallos se interpretan en su contexto fáctico específico.
- La jurisprudencia puede evolucionar.
- No sustituye el análisis del caso concreto.

### Plantilla de chequeo jurisprudencial (sintética)

```yaml
conocimiento_mandatario_probado: true | false | ND
consta_en_expediente: true | false | NA
terceros_notificados: true | false | ND
publicidad_adicional: true | false
riesgo_inoponibilidad: bajo | medio | alto
recomendacion: "Suficiente" | "Reforzar" | "Abstenerse"
certeza: "[I]"
human_gate: true
```

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Selección de diseño. No constituye asesoría legal ni acredita el módulo.
