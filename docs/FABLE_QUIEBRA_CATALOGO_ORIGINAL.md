# Conciliación de los catálogos originales con MEMORY_V2_PR39

Origen funcional: diseños del 3 de diciembre de 2026. Los identificadores del diseño se mapean a capacidades del candidato; no son un recuento de rutas. Las rutas existentes se conservan. Una ruta significa un borrador TEST con fuentes vinculadas, evidencia, controles y revisión D06. No equivale a resolver automáticamente la cuestión jurídica.

## FABLE QUIEBRA

| Diseño | Capacidad | Ruta / control | Comportamiento y alcance pendiente |
|---|---|---|---|
| FQ-01 | Insolvencia personal | REGIMEN + RENEGOCIACION + FINANZAS | Diagnóstico compuesto; no hay elegibilidad automática. |
| FQ-02 | Renegociación | RENEGOCIACION | Sin resolución automatizada de admisibilidad. |
| FQ-03 | Liquidación voluntaria | LIQ_VOLUNTARIA | Sin redacción ni presentación judicial autónoma. |
| FQ-04 | Liquidación forzosa | LIQ_FORZOSA | No cubre toda la defensa judicial. |
| FQ-05 | Reorganización empresarial | REORG_ORDINARIA | Sin motor de acuerdos ni análisis integral de continuidad. |
| FQ-06 | Procedimientos simplificados | REORG_SIMPLIFICADA + LIQ_SIMPLIFICADA | Revisión separada de ambos trámites. |
| FQ-07 | Derecho civil patrimonial | PATRIMONIO | Sin decisión sobre validez, oponibilidad ni realización. |
| FQ-08 | Prelación de créditos | CREDITOS | Sin distribución legal automática. |
| FQ-09 | Acciones revocatorias | REVOCATORIA | Sin sentencia ni imputación. |
| FQ-10 | Defensa judicial | COMPETENCIA + LEGITIMACION + ADMISIBILIDAD + PLAZOS + LIQ_FORZOSA | No cubre exhaustivamente recursos, excepciones e incidentes. |
| FQ-11 | Responsabilidad concursal | PENAL_CONCURSAL + REVOCATORIA | Responsabilidad civil y mala fe parcialmente cubiertas. |
| FQ-12 | Derecho sucesorio | SUCESIONES | Nueva ruta D06: título, cuota, inventario y cesiones; sin decisión sucesoria. |
| FQ-13 | Garantías | PATRIMONIO + CREDITOS | No discrimina autónomamente todas las garantías reales y personales. |
| FQ-14 | Extinción de obligaciones | EXTINCION | Nueva ruta D06: resolución, firmeza, excepciones y garantes; sin extinción automática. |
| FQ-15 | Análisis financiero | FINANZAS | Aritmética de recuperación, no prelación o adjudicación. |
| FQ-16 | Jurisprudencia | Controles transversales | Identidad y fecha si se cita fallo; búsqueda y contraste de criterios no acreditados. |
| FQ-17 | Insolvencia transfronteriza | TRANSFRONTERIZA | Nueva ruta D06: resolución, representación, centro de intereses, reconocimiento y bienes en Chile; sin reconocimiento automático. |
| FQ-18 | Gestión de expedientes | Guard + StateStore | Pruebas locales; persistencia y recuperación D1 remotas no acreditadas. |

Evidencia local/CI: `test_quiebra` ejecuta 462 vectores de las 21 rutas, 4 integraciones y 3 casos específicos (469). Los tres nuevos casos niegan fecha sucesoria futura, sustitución de fuente civil y reconocimiento sin individualización de bienes. [Ley 20.720, art. 255](https://www.bcn.cl/leychile/Navegar?idNorma=1058072&idParte=9398998) · [Capítulo VIII](https://www.bcn.cl/leychile/navegar?i=1058072) · [Código Civil](https://www.bcn.cl/leychile/navegar?idNorma=172986).

`FABLE_QUIEBRA_READY_FOR_CASES=false`. No se acredita transporte remoto D06, proveedor independiente, D1 remota ni despliegue.
