# PAICP: continuidad vinculada a revisión

Solo para el host sintético de MEMORY_V2. No se agrega almacenamiento, ruta, permiso ni lógica de autenticación D06. Un checkpoint completo deja de ser suficiente para pasar a revisión estructural consolidada.

1. Los bloques usan FABLE_PAICP_BLOCK_OUTPUT_V1, con caseId, stateId, manifestDigest, blockSha256, coverageSha256 y rows. El texto JSON se serializa en UTF-8 con claves ordenadas recursivamente y arrays en orden; se excluyen no finitos, accesores y estructuras no JSON. Se fija un máximo de 96 bloques, 256 KiB por bloque y 4 MiB por lote.
2. El llamador entrega los bytes canónicos al host. Su SHA-256 con dominio PAICP-BLOCK-V1 se registra como result_sha256 en el avance con CAS. Queda unido al bloque y sesión por los bytes y el checkpoint protegido. Solo el último bloque fija el compromiso de inventario, revisiones y duplicados (dominio PAICP-COVERAGE-V1). Los separadores de dominio usan NUL.
3. Al revisar, el host carga desde el mismo MEMORY_V2 y verifica el recibo del checkpoint. Recalcula la huella de cada resultado en orden, y contrasta la unión exacta de sus listas de evidencia, afirmaciones, referencias, cálculos, contradicciones, descargos y cronología. Alterar, insertar u omitir registros da VALIDATION_FAILED, incluso si se declara completado el inventario.
4. Un cambio sustantivo después de cerrar el plan de bloques requiere una nueva secuencia de revisión en el mismo caso, con nuevo estado sintético e historial anterior intacto. No se sobreescribe un resultado acreditado en la secuencia anterior. La reanudación lee remitente, alcance y recibo de la arquitectura existente.
5. Prueba local con D1/workerd: cerrar el proceso tras el primer bloque, recuperar recibo, confirmar segundo bloque, rechazar omisión del descargo o alteración de su tratamiento y mantenerlo pendiente en el paquete íntegro.

Límite: esto comprueba identidad y consolidación después de comprometer los resultados. No demuestra que el autor de cada resultado detectó toda la evidencia, que los recibos de revisión son auténticos, ni que el verificador sea independiente. No habilita READY_FOR_CONCLUSION, producción, ni casos reales. Queda por resolver la extensión a universos que superan estos límites y cómo custodiar los bytes de salida completos en el entorno autorizado.

## Reproducibilidad de DATA

Se conserva el adaptador DATA existente. Aritmética decimal con contexto explícito, independiente del proceso llamador. Razones a 256 cifras con redondeo al par; sumas y diferencias calculadas exactamente en contexto de trabajo y rechazadas si su resultado no cabe sin pérdida en la precisión declarada. Los resultados siguen siendo CANDIDATE_UNVERIFIED. No cambia el transporte ni acredita conciliación de expedientes.

    npm run check
    npx tsc --noEmit false --outDir .test-build
    node --test tests/paicp-*.test.mjs
    cd plugin-candidate/runtime
    python -B -m unittest -v test_data test_data_reproducibility

Resultado local: 190 Node PAICP y 19 DATA (10 de regresión nuevos más 9 existentes). Con las 15 pruebas OCR previas, 215 escenarios PAICP nuevos/acumulados: 94 ingestión, 2 memoria, 29 lógica, 9 jurídica, 16 DATA, 8 adversarial, 0 independiente, 57 recuperación/orquestación/cierre e integridad del paquete. Los 16 escenarios de integridad nuevos no constituyen validación independiente. Ninguna cuota faltante queda subsanada por sumar cifras entre categorías.

SHA-256 de registros locales: Node 9fe98465a4978526e04dbe11b7e0390c77df223cdab173c535e96f67bbaaa2cb; DATA f4091d95738b08a6908828c75cd6bd9f8cb88421c1bd85e2f5203140c5821379.
