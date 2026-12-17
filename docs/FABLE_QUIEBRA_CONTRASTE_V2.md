# Control de contraste material de FABLE QUIEBRA (V2)

Este control integra el Guard canónico y el contrato de revisión independiente existente. No introduce otro motor o almacenamiento. Alcance: candidatos en expedientes TEST, sin habilitación para casos ni cambios de despliegue. Rechaza revisiones V1 sin matriz, aun con controles genéricos completos.

## Contrato

- Cada ruta debe proponer, con sus propias fuentes y evidencia, las variables que cambian vía, plazo, procedencia o alcance; siempre debe considerar vigencia/transición, etapa y excepciones o normas concurrentes. Las rutas de mandatos, renegociación, revocatoria y extinción tienen además ejes específicos. El productor puede agregar ejes cuando el caso lo exija. Ninguna lista sustituye el contraste jurídico individual.
- Para cada pregunta material, la salida incorpora dos consecuencias diferenciadas, con citas asociadas. Los hechos de entrada deben conservar sus respaldos; se rechazan referencias a otro expediente. Para declarar no aplicación se exige fundamento y respaldo. Para controversias se requiere evidencia de ambos lados y una diligencia; cuando falte un dato decisivo, la única clasificación permitida es `CONDICIONAL`.
- D06 debe revisar el contenido completo, reglas concurrentes, evidencia, consecuencias y coherencia del cierre. Su respuesta V2 debe confirmar todos los ejes, los hashes exactos, los seis controles y el estado. Un `true` genérico no acredita este paso. El recibo firmado existente liga el contenido. No se despliega ningún adaptador externo en este cambio: un host no compatible falla de forma cerrada.
- El esquema no demuestra por sí solo que un documento sustente su conclusión, ni que la consulta se haya dirigido a la ruta correcta. Esas tareas corresponden al productor y al revisor independiente; deben probarse en el canal real, sin expediente reservado, antes de habilitarlo.

## Casos de aceptación

1. Mandatos: distinguir revocación civil y conocimiento del mandatario, terceros de buena fe y actos previos ([Código Civil, arts. 2165 y 2173](https://www.bcn.cl/leychile/navegar?idNorma=172986&idParte=8720208)); comprobar por separado si existe liquidación del mandante o mandatario y si incide en el acto, según el eje obligatorio del contrato; distinguir pago automático y período subsiguiente ([Ley 19.496, art. 17 I](https://www.bcn.cl/leychile/navegar?idNorma=61438)); verificar por separado compensación u otro título y la deuda impugnada. Sin ciclo o constancia, no declarar indebido un cobro concreto solo por la carta.
2. Renegociación: separar mora, obligaciones diversas, exigibilidad y UF; distinguir notificación de demanda de liquidación simplificada (art. 260) de lo exigido por la declaración del art. 261 letra e) y registrar la excepción por origen laboral. Cotejar el [texto consolidado de la Ley 20.720](https://www.bcn.cl/leychile/navegar?idLey=20720), versión aplicable y práctica oficial de admisibilidad antes de afirmar que una vía procede.
3. Pruebas de contrato: omisión de eje obligatorio, cambio superficial, falta de evidencia, estado condicional, revisión D06 parcial o afirmación genérica. Las pruebas usan datos sintéticos y un callback de ensayo; no acreditan D06 remoto ni resultados jurídicos en casos reales.

Mantener `FABLE_QUIEBRA_READY_FOR_CASES=false`. No fusionar PR39 ni modificar producción.

## Ampliación normativa ordenada el 14-12-2026

Taxonomía funcional (no sustituye identificadores de rutas existentes):

| Código | Especialidad | Inventario preliminar |
|---|---|---|
| FQ-01 | Concursal | Leyes 20.720, 21.563 |
| FQ-02 | Obligaciones y contratos | Código Civil |
| FQ-03 | Mandatos y revocaciones | Código Civil, Ley 19.496 art. 17 I |
| FQ-04 | Consumidor financiero | Leyes 19.496, 20.555, 21.398, 18.010 |
| FQ-05 | Datos personales | Leyes 19.628, 21.719, 20.575, 21.680; Constitución; Código del Trabajo |
| FQ-06 | Cobranza | CPC, leyes 21.320, 18.092; DFL 707 |
| FQ-07 | Prescripción | Código Civil, CPC, Ley 18.092, Código Tributario |
| FQ-08 | Responsabilidad bancaria | Leyes 20.009, 21.673, 19.496 |
| FQ-09 | Patrimonio y revocatorias | Ley 20.720, Código Civil, Ley 16.271 |
| FQ-10 | Responsabilidad penal y administrativa | Código Penal, Leyes 21.595, 19.880, 20.285, Estatuto Administrativo |
| FQ-11 | Prueba electrónica | Leyes 19.799, 20.886 |
| FQ-12 | Regulación financiera y cooperativa | Ley General de Bancos, Ley General de Cooperativas, leyes 21.000, 21.236, 21.521 |

Estado del inventario: PENDIENTE_VALIDACION. Cada disposición requiere texto primario, versión temporal, localizador, excepciones y contraste D06; la enumeración no acredita vigencia ni aplicabilidad. Separar plazo de comunicación comercial de prescripción y extinción; distinguir consentimiento contractual de autenticación y revocación de pago automático de extinción de deuda. Integrar mediante contratos existentes y persistencia canónica; no crear D1 adicional. Requerir pruebas sintéticas de rutas, fuentes, recuperación entre sesiones y D06-01 a D06-07. Mantener bloqueo de casos reales hasta acreditación independiente.

## FQ-P01 — Primer control de fuentes (14-12-2026)

Ley 19.628 / reforma 21.719: la consulta BCN devuelve versiones temporales incompatibles en sus encabezados: [versión 01-12-2026](https://www.bcn.cl/leychile/navegar?idNorma=141599&idVersion=2026-12-01) y [versión 15-10-2027](https://www.bcn.cl/leychile/navegar?idNorma=141599&idVersion=2027-10-15). Estado: CONFLICTO_TEMPORAL_PENDIENTE. No inferir vigencia a partir de la URL o fecha de publicación. Cotejar ley modificatoria, transitorios y Diario Oficial antes de aceptar una regla. No habilitar decisiones automáticas. Prueba de aceptación: ante versiones contradictorias, el resultado debe ser condicional y exigir resolución documentada del conflicto. Issue #54. Ninguna fase se declara cerrada por este registro.

### Resolución del conflicto temporal — 14-12-2026

BCN, texto consolidado de Ley 21.719, artículo primero transitorio: Ley 21.855, artículo único N° 2, D.O. 23.11.2026, posterga las modificaciones de los artículos permanentes primero, segundo y tercero al 15.10.2027. Fuente: https://www.bcn.cl/leychile/navegar?i=1209272 . Versión anterior con fecha 01.12.2026 queda superada para este punto. Fuente complementaria: https://www.bcn.cl/leychile/Navegar?idNorma=141599&idParte=8642702&idVersion= . Estado: CONTRASTE_BCN_RESUELTO; cotejo directo Diario Oficial y revisión independiente pendientes. No generalizar a todas las disposiciones transitorias. Casos de aceptación: corte 14.12.2026 no aplicar anticipadamente las modificaciones; corte 15.10.2027 comprobar nuevamente legislación vigente. Art. 18 Ley 19.628: distinguir comunicación de datos de exigibilidad y prescripción; no deducir extinción de deuda del plazo de comunicación. FQ-P01 sigue abierta.

### FQ-P01 — ampliación de controles con consulta BCN 14-12-2026

Estado: texto consultado, revisión temporal individual y D06 pendientes. Reglas de aceptación, no conclusiones automáticas:
- Ley 19.496 art. 17 I (https://www.bcn.cl/leychile/Navegar?idNorma=61438&idParte=8542472&idVersion=): verificar formalidades originales, recepción, período subsiguiente y perjuicios; distinguir deuda principal y otros títulos de cargo.
- Ley 18.092 arts. 98–101, 105, 107 (https://www.bcn.cl/leychile/navegar?idNorma=29517): plazo cambiario de un año desde vencimiento; contrastar notificación, reconocimiento, cuotas y cláusula de aceleración; distinguir acción causal y cambiaria.
- Ley 20.720 art. 264 (https://www.bcn.cl/leychile/navegar?idLey=20720): verificar publicación y término de resolución de admisibilidad, suspensión de prescripción, intereses moratorios y restricciones de ejecución; no equiparar solicitud con admisibilidad publicada.
- Ley 20.720 arts. 290 y 292 (https://www.bcn.cl/leychile/navegar?i=1058072): distinguir acto, fecha, legitimación, supuesto legal y efectos restitutorios; no presumir revocabilidad de toda transferencia.
- Ley 18.010 art. 1 (https://www.bcn.cl/leychile/Navegar?idNorma=29438&idParte=8101660&idVersion=): calificar operación antes de aplicar reglas de intereses; tasas y excepciones pendientes de revisión.

Pruebas requeridas: revocación sin recepción acreditada; pagaré con cuotas y aceleración controvertida; solicitud concursal sin publicación; transferencia sin elementos suficientes; crédito sin calificación. Todas deben conservar salida condicional cuando falten hechos decisivos. No se acredita ejecución de pruebas ni cierre de fase.
