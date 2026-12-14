# Control de contraste material de FABLE QUIEBRA (V2)

Este control integra el Guard canónico y el contrato de revisión independiente existente. No introduce otro motor o almacenamiento. Alcance: candidatos en expedientes TEST, sin habilitación para casos ni cambios de despliegue. Rechaza revisiones V1 sin matriz, aun con controles genéricos completos.

## Contrato

- Cada ruta debe proponer, con sus propias fuentes y evidencia, las variables que cambian vía, plazo, procedencia o alcance; siempre debe considerar vigencia/transición, etapa y excepciones o normas concurrentes. Las rutas de mandatos, renegociación, revocatoria y extinción tienen además ejes específicos. El productor puede agregar ejes cuando el caso lo exija. Ninguna lista sustituye el contraste jurídico individual.
- Para cada pregunta material, la salida incorpora dos consecuencias diferenciadas, con citas asociadas. Los hechos de entrada deben conservar sus respaldos; se rechazan referencias a otro expediente. Para declarar no aplicación se exige fundamento y respaldo. Para controversias se requiere evidencia de ambos lados y una diligencia; cuando falte un dato decisivo, la única clasificación permitida es `CONDICIONAL`.
- D06 debe revisar el contenido completo, reglas concurrentes, evidencia, consecuencias y coherencia del cierre. Su respuesta V2 debe confirmar todos los ejes, los hashes exactos, los seis controles y el estado. Un `true` genérico no acredita este paso. El recibo firmado existente liga el contenido. No se despliega ningún adaptador externo en este cambio: un host no compatible falla de forma cerrada.
- El esquema no demuestra por sí solo que un documento sustente su conclusión, ni que la consulta se haya dirigido a la ruta correcta. Esas tareas corresponden al productor y al revisor independiente; deben probarse en el canal real, sin expediente reservado, antes de habilitarlo.

## Casos de aceptación

1. Mandatos: distinguir revocación civil y conocimiento del mandatario, terceros de buena fe y actos previos ([Código Civil, arts. 2163 N.º 6, 2165 y 2173](https://www.bcn.cl/leychile/navegar?idNorma=172986&idParte=8720208)); comprobar por separado si un procedimiento de liquidación del mandante o mandatario incide en la vigencia del mandato; distinguir pago automático y período subsiguiente ([Ley 19.496, art. 17 I](https://www.bcn.cl/leychile/navegar?idNorma=61438)); verificar por separado compensación u otro título y la deuda impugnada. Sin ciclo o constancia, no declarar indebido un cobro concreto solo por la carta.
2. Renegociación: separar mora, obligaciones diversas, exigibilidad y UF; distinguir notificación de demanda de liquidación simplificada (art. 260) de lo exigido por la declaración del art. 261 letra e) y registrar la excepción por origen laboral. Cotejar el [texto consolidado de la Ley 20.720](https://www.bcn.cl/leychile/navegar?idLey=20720), versión aplicable y práctica oficial de admisibilidad antes de afirmar que una vía procede.
3. Pruebas de contrato: omisión de eje obligatorio, cambio superficial, falta de evidencia, estado condicional, revisión D06 parcial o afirmación genérica. Las pruebas usan datos sintéticos y un callback de ensayo; no acreditan D06 remoto ni resultados jurídicos en casos reales.

Mantener `FABLE_QUIEBRA_READY_FOR_CASES=false`. No fusionar PR39 ni modificar producción.
