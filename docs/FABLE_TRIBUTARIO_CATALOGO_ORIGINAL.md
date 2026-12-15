# Conciliación de los catálogos originales con MEMORY_V2_PR39

Origen funcional: diseños del 3 de diciembre de 2026. Los identificadores del diseño se mapean a capacidades del candidato; no son un recuento de rutas. Las rutas existentes se conservan. Una ruta significa un borrador TEST con fuentes vinculadas, evidencia, controles y revisión D06. No equivale a resolver automáticamente la cuestión jurídica.

## FABLE TRIBUTARIO

| Diseño | Capacidad | Ruta / control | Comportamiento y alcance pendiente |
|---|---|---|---|
| FT-01 | Derecho tributario general | SUJETO_PERIODO + controles | No infiere obligaciones sin revisión material. |
| FT-02 | Impuesto a la renta | BASE_RENTA + RENTA_PERSONAL + RENTA_EMPRESA | Aritmética con parámetros revisados; sin clasificación automática. |
| FT-03 | IVA | IVA_DTE + IVA_F29 + FACTURAS_RCV | No determina exenciones o crédito sin respaldo. |
| FT-04 | Tributación empresarial | REGIMEN_RENTA + RENTA_EMPRESA + CONTRATOS | Parcial para reorganizaciones y regímenes especiales. |
| FT-05 | Tributación personal | RENTA_PERSONAL + HONORARIOS | No clasifica todas las remuneraciones e inversiones. |
| FT-06 | Herencias y donaciones | HERENCIAS_DONACIONES | Ruta explícita con proyección Civil; cálculo estatutario y UTM pendientes. |
| FT-07 | Tributación inmobiliaria | INMOBILIARIA | Ruta explícita con contribuciones y renta; liquidación y mayor valor no automatizados. |
| FT-08 | Planificación tributaria | PLANIFICACION_LICITA | Exige validez civil, sustancia, efectos y revisión antielusiva; sin recomendación automática. |
| FT-09 | Fiscalización del SII | FISCALIZACION | Sin emisión ni ingreso de descargos. |
| FT-10 | Defensa tributaria | RECLAMOS | Cobertura y cómputo exhaustivo de recursos no acreditados. |
| FT-11 | Cobranza fiscal | COBRANZA_FISCAL | Individualiza título, notificación, convenio, embargo y excepciones; no presenta solicitudes. |
| FT-12 | Prescripción tributaria | PLAZOS | Entradas versionadas; no declara prescripción por sí solo. |
| FT-13 | Derecho penal tributario | PENAL_TRIBUTARIO | Exige evidencia de cargo y descargo; no atribuye responsabilidad. |
| FT-14 | Contabilidad tributaria | BASE_RENTA + FACTURAS_RCV + CAPITAL_PROPIO + DEPRECIACION + PERDIDAS_CREDITOS | Aritmética parcial, no contabilidad integral. |
| FT-15 | Tributación internacional | INTERNACIONAL | Exige contextualizar tratado, jurisdicción y residencia; no decide aplicación o crédito. |
| FT-16 | Insolvencia tributaria | CONCURSAL | Referencia nativa al módulo QUIEBRA; sin efectos fiscales automáticos. |
| FT-17 | Elusión y evasión | ANTIELUSION | Vía de cumplimiento y revisión probatoria, no califica simulación/abuso por sí sola. |
| FT-18 | Auditoría tributaria | AUDITORIA_TRIBUTARIA | Conciliación con proyección FACTURAS; no sustituye un informe de auditoría. |
| FT-19 | Tributación del sector público | SECTOR_PUBLICO | Separa operación, hecho gravado, retención y respaldo; sin opinión definitiva. |
| FT-20 | Simulación económica | EVALUACION | VAN reproducible por caso; análisis integral de escenarios no acreditado. |

Evidencia local/CI: `test_tributario` ejecuta 551 vectores de las 29 rutas y 24 casos específicos (575). Los nuevos casos rechazan sustitución de fuentes de herencias e impuesto territorial, planificación sin sustancia económica y auditoría sin vínculo FACTURAS. [Ley 16.271, texto refundido art. 8 DFL 1](https://www.bcn.cl/leychile/navegar?idNorma=172986&idParte=8720755) · [Ley 17.235, texto refundido](https://www.bcn.cl/leychile/navegar?idNorma=128563) · [Código Tributario](https://www.bcn.cl/leychile/navegar?idNorma=6374) · [Convenios, SII](https://www.sii.cl/normativa_legislacion/convenios_internacionales.html) · [Cobranza, TGR](https://www.tgr.cl/) · [Contraloría](https://www.contraloria.cl/).

Los enlaces identifican fuentes; el guard requiere versión y pasaje aplicables, recibo y revisión material. No son una conexión a un proveedor operativo ni un certificado de vigencia futura.

`FABLE_TRIBUTARIO_READY_FOR_CASES=false`. Los cálculos añadidos por el candidato anterior no se extrapolan a las nuevas rutas. No se acredita transporte remoto D06, proveedor independiente, D1 remota ni despliegue.
