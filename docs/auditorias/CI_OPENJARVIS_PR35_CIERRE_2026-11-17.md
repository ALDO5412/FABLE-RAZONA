# OpenJarvis PR #35 — evidencia de cierre CI (17-11-2026)

Estado: **VALIDATION_PENDING; READY_FOR_CASES=false; PR Draft.** Este documento no acredita habilitación institucional.

## Causas históricas verificadas
- Run 44127571780, job 134195428401: `ModuleNotFoundError: No module named 'cryptography'` en tests P0 crypto y memoria. Clasificación: dependencia ausente del runner CI.
- Run 44112554470, job 134141773334: `ModuleNotFoundError: No module named 'experiments.openjarvis_adapter.synthetic_memory'`. Clasificación: importación/resolución de paquete; el log no determina por sí solo si faltaba el archivo o la ruta de importación.
- Run 44112794934: error de dependencia `cryptography`.

## Recuperación previa (commit beeebeaa3c369026abea12e64a2e2c2dadf3df35)
- 44129890777: validación sintética SUCCESS.
- 44129890287: pruebas offline SUCCESS.
- 44129890525: memoria sintética SUCCESS.
- 44129876151: sandbox efímero SUCCESS.
- 44129890577: validación técnica general SUCCESS.

## Intervención mínima en rama aislada
- Dependencia `cryptography==46.0.7` fijada en los workflows de validación aislada y memoria sintética (versión observada en los logs históricos).
- Nuevo `tests/test_openjarvis_imports.py` para comprobar importación de AESGCM y memoria sintética; workflow CI invoca el test de forma explícita.
- Verificación adicional de importación en workflow de memoria. No se modificaron algoritmos criptográficos ni el ejecutor principal.

## P0 institucional: NO acreditado
- P0-1: identidad institucional y ACL servidor reales; interfaz `InstitutionalTokenVerifier` existente, integración real pendiente.
- P0-2: KMS institucional, rotación, rewrap y revocación pendientes.
- P0-3: sink WORM externo, atomicidad y reconciliación pendientes.
- P0-4: contratos institucionales completos y pruebas de integración pendientes.
- Cifrado en tránsito/reposo institucional, controles de salida, separación de procesos institucional y validación normativa requieren evidencia adicional.
- Human Gate deshabilitado; sin firma ni notificaciones.

## Criterio de aceptación pendiente
Registrar IDs, SHA, logs y resultados de nuevos runs generados por estos commits. No afirmar éxito de los nuevos tests hasta constatar su conclusión en GitHub Actions. No merge, no deploy, no secretos, no expedientes reales.
