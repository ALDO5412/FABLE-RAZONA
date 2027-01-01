# FABLE Constitucional — prototipo Blood

Módulo experimental de control documental. Recibe hechos resumidos, derecho invocado y referencia a fuente primaria. Devuelve un estado preliminar; nunca decide procedencia ni redacta presentaciones listas para interponer.

No contiene datos reales, red, persistencia, modelos ni acceso a Drive. La marca `fuente_verificada` es una declaración de quien alimenta el caso, no una comprobación automática. La salida `[V]` describe únicamente los controles documentales indicados en la entrada.

Ejecutar en un entorno con Blood instalado: `blood check` y `blood test` desde esta carpeta. La sintaxis y los tests aún no se han comprobado con el compilador en este entorno.

Integración futura: validación de fuente primaria y vigencia; competencia, legitimación y plazos con base normativa contrastada; autorización y auditoría; almacenamiento canónico en Drive; aprobación humana; aislamiento por expediente. Mantener MEMORY_V2_PR39 y READY_FOR_CASES=false hasta certificación integral.
