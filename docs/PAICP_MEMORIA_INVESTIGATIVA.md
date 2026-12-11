# Memoria investigativa FABLE: auditoría y desarrollo aislado

## Diagnóstico inicial

Base de auditoría: PR #39 231e7e43ecdbd231dce3829ee14aef61def8bd9e y PR #42 35535b18c80ba6e3a2cb0921af3f01d15876677e, ambos borradores, sin fusionar. La [CI de PAICP](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/48430661065) pasó controles locales y omitió pruebas remotas. La [auditoría de PR39](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/47650791402) no acreditó acceso remoto ni el digest/recursos del verificador independiente D06.

- MEMORY_V2 conserva versiones cifradas, operaciones, permisos y recibos. El checkpoint anterior solo guardaba el plan, avances y huellas. Tras reiniciar podía identificar bloques ya examinados, pero no recuperar el contenido probatorio por sí mismo. Su revisión dependía de que se reenviaran los bytes. Los contextos recuperados contienen como máximo 100 estados, no un expediente inventariado. No había integración de inicio de sesión con la conversación.
- Se conocen referencias a expediente consolidado, planillas, Anexo DATA, matrices, cuestionarios, actuaciones y análisis anteriores, pero no un inventario autenticado ni recibos de escritura y lectura en MEMORY_V2 para estos materiales. No se inspeccionaron archivos reservados en desarrollo: no se puede afirmar que existan únicamente en conversaciones, que se hayan perdido ni que estén indexados. El estado de cada uno queda por cotejar en el entorno autorizado.
- DATA separa cálculo y valoración; sus comprobantes locales no persisten por sí mismos una revisión ni acreditan D06. PAICP verifica estructura y correspondencia de huellas; no certifica exactitud de fojas o suficiencia real mediante autovalidación.

## Cambios implementados

1. El host TEST-only guarda los bytes exactos de cada resultado y su checkpoint en la misma operación VERSIONADA de MEMORY_V2. El SHA-256 se calcula antes de confirmar la revisión; se conserva el recibo y se coteja el alcance caso/estado/manifiesto y el resultado. El último bloque guarda la cobertura que ya estaba comprometida por hash. El wrapper reusa ACL, CAS, cifrado, revisión inmutable y auditoría; no crea tablas, bases, motores ni rutas.
2. Tras reinicio, un consumidor interno puede recuperar el análisis previo con su caso, identificador del estado y huella del manifiesto, sin el paquete original de la conversación. Reconstituye solo bloques registrados y la cronología, evidencia, afirmaciones, contradicciones y descargos almacenados. Un checkpoint antiguo sin bytes arroja PAICP_CUSTODY_RECORD_MISSING; nunca reconstruye contenido faltante por inferencia. Las clases de afirmación se conservan. Una recuperación completa de la ficha de prueba no autoriza una conclusión ni acredita el conjunto real.
3. El índice acotado guarda referencias privadas de originales por hash, ordinal de la página, foja escrita con estado de revisión, y fichas de apoyo, contradicción, descargo o contexto. Rechaza referencias cruzadas, fojas divergentes, originales duplicados dentro del índice y enlaces externos. No elimina originales ni resuelve duplicados documentales reales; conserva y permite consultar versiones anteriores.
4. El comparador exacto de revisiones identifica documentos nuevos, ausentes, modificados y sin cambios. Señala las fichas del documento modificado o del ordinal afectado que requieren revisión; no modifica automáticamente sus conclusiones ni borra su historia. No confundir este delta acotado con propagación transitiva completa de un caso.

## Qué se probó

    npx tsc --noEmit false --outDir .test-build
    node --test tests/paicp-*.test.mjs

233 pruebas Node PAICP aprobadas en desarrollo, con 28 nuevas. 26 comprueban índice, relaciones, duplicados y brechas de cobertura; dos recorren D1 local con workerd y el esquema canónico, incluyendo reinicios con el programa sin contexto conversacional, versiones de índice, restauración literal de datos, separación entre inferencia y hecho, denegaciones y detección de registros históricos sin contenido. No es una validación operacional de dos sesiones ChatGPT. SHA-256 del registro Node: 647bb41f118b158e27870d343b57caf5b627c172b6698d37fb6eebcf83a2db58.

## Brechas y condición de cierre

- La prueba es sintética y acotada: máximo 10 bloques por revisión recuperable, 20 KiB por salida, sujeto al límite exacto por registro; índice máximo 24 documentos, 160 referencias de página, 48 fichas. No se desplegó ni se cambió PR39. No se acreditó documento original, texto OCR íntegro, matriz por funcionario en explotación, recuperación automática al invocar una especialización, ni persistencia entre sesiones reales.
- La arquitectura debe terminar el almacenamiento privado custodiado de originales/OCR, un manifiesto de fragmentos independientes y versionados con raíz atómica, referencia de sesión autenticada, resolución de función física, deber y funcionario, e invalidación transitiva selectiva con revisión adversarial. El índice implementado no sustituye dicho vínculo ni asigna cargos.
- El expediente RE 1625/2026 (1.130 fojas informadas) queda expresamente pendiente de acceso institucional autorizado. Cotejar allí desde inventario de originales hasta matriz probatoria, aplicando los 10 criterios de aceptación, con control de hashes y revisión independiente D06. No hay inventario real recuperado, porcentaje de cobertura real ni bandera de acreditación habilitada.
