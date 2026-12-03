# FABLE TRIBUTARIO: candidato de MEMORY_V2_PR39

Estado: **VALIDATION_PENDING**. **FABLE_TRIBUTARIO_READY_FOR_CASES=false**.
Base apilada sobre el candidato FABLE QUIEBRA: \`4af151c9f642914f1bcddef2534e641bb502ba38\`.
La rama no agrega un motor, un almacén, una API pública ni credenciales.
No presenta declaraciones ni abre expedientes reales.

## Veinte módulos

| N.º | Módulo | Salida y límite |
|---:|---|---|
| 1 | Sujeto, domicilio y período | Matriz de identidad y alcance; exige respaldo del mismo contribuyente. |
| 2 | Régimen de renta | Cotejo de régimen y ejercicio; no infiere elegibilidad. |
| 3 | Base de renta | Conciliación de resultado, agregados y deducciones revisados. |
| 4 | IVA por operación | IVA general sobre base aprobada; no clasifica exenciones o hechos gravados. |
| 5 | IVA mensual | Conciliación de débito, crédito y remanente reajustado ya revisado; no emite F29. |
| 6 | Facturas, notas y RCV | Diferencia de saldos y proyección del cotejo documental. No acredita crédito fiscal. |
| 7 | PPM | Base por tasa aprobada y referenciada. |
| 8 | Honorarios | Multiplicación sobre base aprobada; no asigna por sí sola tasa ni retenedor. |
| 9 | Renta de personas | Tabla marginal versionada revisada, ajuste por créditos aprobados; no suplanta el F22. |
| 10 | Renta empresarial | Base e impuesto por tasa aprobada, menos anticipos/créditos revisados. |
| 11 | Capital propio y patrimonio | Conciliación CLP con enlace Civil; no fija valor tributario de activos. |
| 12 | Depreciación | Perfil lineal con costo, residual, vida y meses aprobados; no decide vidas útiles ni regímenes especiales. |
| 13 | Pérdidas y créditos | Conciliación de saldos; no resuelve procedencia de imputación. |
| 14 | Plazos y prescripción | Regla, hito y suspensiones revisados; no calcula vencimientos oficiales. |
| 15 | Fiscalización | Acto, notificación, requerimiento y descargos, sin contactar al SII. |
| 16 | Reposición y reclamos | Acto, vía, tribunal y notificación; no interpone recursos. |
| 17 | Reajustes, intereses y multas | Concilia cargos aprobados; no deduce UTM, tasas o sanciones de oficio. |
| 18 | Contratos y sociedades | Colecta hechos y proyección Civil; no valida título patrimonial sin evidencia. |
| 19 | Insolvencia | Vincula módulo tributario de FABLE QUIEBRA; no ordena preferencias. |
| 20 | Auditoría y evaluación económica | VAN en CLP con flujos y tasa de escenario, no liquidación fiscal. |

## Trazabilidad y protección

- FableGuard conserva la revisión legal, D06 conserva la mediación y la memoria canónica no cambia.
  El recibo del candidato vincula hash de revisión, salida, citas y evidencia con expediente, estado,
  contribuyente (opaco, TEST), período, versión, acción y revisor independiente.
  Un resultado calculado se vuelve a calcular y contrasta contra sus fuentes de entrada.
- Facturas usa el reconciliador canónico, sin reimplementarlo. El adaptador produce una proyección
  con hash, y el revisor confiable debe comprobarla antes de que se acepte. Los vínculos Civil
  y Quiebra pasan por el mismo contrato; no hay consulta cruzada ni clonación del estado.
  No se acredita una interfaz externa nueva ni un proveedor operando en remoto.
- El cálculo usa enteros CLP, puntos base y fracciones exactas. Redondea resultados definidos
  una sola vez (mitades alejándose de cero) y devuelve versión, huella de entradas, regla y moneda.
  Es una convención de cálculo reproducible, no una declaración de que todo sistema fiscal
  oficial redondea de ese modo. El IVA general se admite desde la versión cotejada del
  05-03-2026. Las demás tasas y todas las bases deben estar respaldadas por antecedentes
  aprobados; no se obtienen por inferencia.

## Fuentes oficiales de referencia

[Código Tributario (DL 830)](https://www.bcn.cl/leychile/navegar?idNorma=6374),
[Ley sobre IVA (DL 825)](https://www.bcn.cl/leychile/navegar?idNorma=1210921),
[Ley de la Renta (DL 824)](https://www.bcn.cl/leychile/navegar?idNorma=6368) y
[Ley 21.713](https://www.bcn.cl/leychile/navegar?idNorma=1207746).
Se usan además Ley 20.720, los códigos Civil y de Comercio, y los repositorios oficiales del
[SII](https://www.sii.cl/), [TTA](https://www.tta.cl/jurisprudencia/) y
[Poder Judicial](https://www.pjud.cl/portal-unificado-sentencias).
La tasa de IVA general está corroborada por [SII, artículo 14](https://www.sii.cl/preguntas_frecuentes/impuestos_mensuales/001_130_0572.htm).
Un portal o enlace no constituye una fuente probada: el host debe revisar procedencia,
versión temporal y relación con la proposición. Para decisiones se exige identificar
el tribunal, el rol, la fecha, el localizador y el hash documental.

## Pruebas y límites

- Desde \`plugin-candidate/runtime\`: \`python3 -m unittest -v test_tributario\`
  (380 vectores de módulos y 20 pruebas dirigidas). Las regresiones canónicas se ejecutan
  por separado. Los fixtures no se presentan como contribuyentes ni fuentes reales.
- El workflow compila el código TypeScript y verifica la proyección con el guard Python.
  Los controles de concurrencia, reinicio, respaldo y alteraciones usan el almacén
  canónico local. Leer un respaldo en esa prueba no equivale a restaurar D1 remota.
- Pendiente: Access y binding privado D06/D1, recuperación remota, integración del proveedor
  independiente con fuentes oficiales en vivo, exhaustividad fiscal y autorización de despliegue.
  No se modificaron producción, PR #39, Workers históricos ni bases remotas.
