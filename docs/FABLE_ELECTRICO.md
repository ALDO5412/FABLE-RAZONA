# FABLE Eléctrico · candidato aislado v0.1

Especialización para clientes regulados de distribución eléctrica chilena. El módulo
es parte de `FableGuard.validate_output`; no provisiona una base, Worker, secretos,
API, motor o memoria aparte. No modifica PR #39 ni producción. Sólo acepta
expedientes sintéticos `TEST-*`, acciones BORRADOR/ANALISIS y `final=false`.
`FABLE_ELECTRICO_READY_FOR_CASES=false` no es conmutable en la versión candidata.

| Ruta | Qué permite cotejar en borrador |
| --- | --- |
| CORTE | Evento, reposición, folio y distribuidora |
| CALIDAD | Evento de red y síntomas; no diagnostica instalaciones |
| BOLETA | Período, tarifa informada y conciliación en CLP |
| MEDIDOR | Continuidad del equipo y diferencia de dos lecturas reales en Wh |
| CORTE_PAGO | Boleta, aviso, pago, corte y reposición por deuda |
| COMPENSACION | Mecanismo, acto aplicable cuando corresponda, período y abono |
| DANOS | Evento, diagnóstico técnico, antecedentes y respuesta |
| ESCALAMIENTO | Ingreso, folio, respuesta y diferencia entre fechas de Chile continental |

## Fuentes y controles

- [Ley General de Servicios Eléctricos, Ley Chile](https://www.bcn.cl/leychile/navegar?idNorma=258171).
- [Reglamento de la Ley General de Servicios Eléctricos, Ley Chile](https://www.bcn.cl/leychile/navegar?idNorma=124102).
- [Reclamo comercial ante SEC](https://www.sec.cl/reclamar-en-sec/), [corte de suministro](https://www.sec.cl/reclamo-por-corte-de-luz/), [compensaciones](https://www.sec.cl/informe-sec-compensaciones/) y [daño de artefactos](https://www.sec.cl/area-ciudadana/dano-de-artefactos-a-causa-de-cambios-en-el-suministro/).
- Para una revisión tarifaria o técnica que exceda este alcance, identificar el decreto y la resolución aplicables desde [opciones tarifarias de la CNE](https://www.cne.cl/tarificacion/electrica/valor-agregado-de-distribucion/opciones-tarifarias-a-usuarios-finales/) y [normas técnicas de la CNE](https://www.cne.cl/normativas/electrica/normas-tecnicas/). El candidato no acepta esas materias como conclusión automática.

Las URL son un catálogo, no acreditación de vigencia ni cita suficiente. El guard
canónico exige recuperación independiente, texto, hash, pasaje, aplicabilidad
temporal y revisión semántica. El módulo agrega localizador, familias por ruta,
trazabilidad de hechos al expediente, controles de vigencia, competencia,
legitimación y plazo y revisión D06 firmada. El recibo liga caso, estado, versión,
autor, acción y hashes de salida, evidencias y citas; el host independiente
debe reconocer `FABLE_ELECTRICO_REVIEW_V1`. Conserva `FABLE_STRATEGY_V1`
y Human Gate; ninguno se puede dar por acreditado con fuentes o firmas de prueba.

En el flujo ordinario, la SEC distingue reclamo ante la distribuidora y posible
escalamiento por falta de respuesta en plazo o disconformidad. Su guía indica
hasta 30 días corridos como plazo de respuesta de la empresa, no como plazo
automático de impugnación. El cálculo de días no resuelve vencimientos,
notificaciones ni admisibilidad. El reporte urgente de corte o peligro tiene un
canal separado y no espera el flujo comercial.

La diferencia de boleta no prueba ilegalidad; el total y partidas aceptados son
enteros CLP no negativos y representan un conjunto completo de partidas ingresadas.
La diferencia de lecturas no prueba consumo facturable ni valida tarifa y se
omite con lectura estimada/mixta, medidor no confirmado o lectura regresiva.
No se calcula compensación o indemnización ni se envían reclamos automáticamente.

## Comprobación local

Desde `plugin-candidate/runtime`, con Python 3 y base de zonas IANA disponible:

    python3 -m fable_runtime.electrico ESCALAMIENTO
    python3 -m unittest -v test_electrico
    python3 -m unittest discover -q

El punto de entrada local sólo muestra la pauta; no pide ni guarda datos.
CI genera bitácoras y hashes. Pruebas de contrato con firmante y verificador
sintéticos no constituyen prueba de red, acreditación de D06, de D1 ni despliegue.

## Condición para despliegue privado

Cablear un proveedor autorizado al contrato D06 y al esquema de estrategia,
verificar evidencias y citas oficiales, y ejecutar extremo a extremo con la
memoria canónica aislada: concurrencia, persistencia, recuperación, aislamiento
y manipulación de datos. Requiere ambiente privado autorizado. No habilitar
expedientes reales ni rutas públicas con este candidato.
