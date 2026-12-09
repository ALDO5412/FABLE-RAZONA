# PAICP: validación funcional de memoria y controles jurídicos

Alcance: candidato TEST-only del PR #42. Solo se agregan pruebas y documentación, sin modificaciones al motor, D06, producción, ni expedientes reales.

## Resultados reproducibles

| Categoría principal, sin doble conteo | Desarrollo local | Mínimo | Faltan para la cuota |
| --- | ---: | ---: | ---: |
| Ingestión e integridad | 94 | 60 | 0 |
| Memoria y persistencia | 17 | 60 | 43 |
| Lógica y estructura | 29 | 80 | 51 |
| Jurídica | 23 | 80 | 57 |
| DATA | 16 | 60 | 44 |
| Adversarial | 8 | 60 | 52 |
| Verificación independiente | 0 | 50 | 50 |
| Recuperación, orquestación y cierre | 57 | 50 | 0 |
| Total | 244 | 500 | 297 por cuota |

Los excedentes no sustituyen pruebas de otras categorías. El total acumula 205 Node, 15 OCR y 24 Python dirigidas a PAICP (10 DATA y 14 del guard jurídico). Las 14 recorren FableGuard.validate_output y el control procedimental. Los textos normativos y los revisores son fixtures y no se consultaron proveedores reales; las pruebas no acreditan vigencia de normas chilenas ni operación D06. Entre otras comprobaciones, se distingue el día exacto de vigencia de una regla sucesora, se rechaza un texto ajeno aunque la URL use un hostname autorizado, y se exige respaldo para competencia y autorización para cargos.

Las 15 pruebas nuevas de memoria ejecutan los servicios canónicos sobre D1 local con workerd y el esquema real: versiones históricas, operaciones idempotentes, recibos por contexto, revocación, continuidad tras reinicio, escenario de dos escritores, trazas inmutables y caso aislado. Este resultado no acredita D1 remoto, consultas históricas para universos grandes, custodia duradera de los contenidos completos de bloques, ni reconstrucción automática de una sesión institucional. No se activa ninguna bandera.

    npx tsc --noEmit false --outDir .test-build
    node --test tests/paicp-*.test.mjs
    python -m unittest discover -s tools/paicp -v
    cd plugin-candidate/runtime
    python -B -m unittest -v test_data_reproducibility test_paicp_legal_functional

Evidencia local SHA-256: Node a8c07401b58214551322bc93ac548e70eabe4aa6c734d7de430bed2f64683e21; guard jurídico 3b042e15f8fc2f9679e72a6db06f05b7416a2b8866b8d7a1e93f0ab66c66f41f.
