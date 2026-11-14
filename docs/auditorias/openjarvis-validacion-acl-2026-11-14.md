# Validación local de contrato ACL — 2026-11-14

[V] Fuente: rama `audit/openjarvis-isolation-20261114`, archivos `boundary.py` y `test_openjarvis_boundary.py` recuperados mediante GitHub. Pruebas reproducidas manualmente en directorio temporal local, sin clonación íntegra ni verificación byte a byte de SHA del blob.

Comando: `python -m unittest discover -s tests -p test_openjarvis_boundary.py -v`

Resultado: `Ran 12 tests in 0.002s` / `OK`. 12 aprobadas, 0 fallidas.

Casos: solicitud sintética permitida, expediente real rechazado, acceso cruzado, identidad no autenticada, suplantación simulada, shell, red, streaming, herramientas, contenido vacío, contenido excesivo y rechazo de argumentos de autorización autodeclarada.

[I] Las condiciones del contrato funcionan para el doble de ACL empleado. [ND] No existe evidencia de identidad confiable emitida por servidor, ACL persistente, pruebas de integración, aislamiento de procesos ni ejecución OpenJarvis. El llamador Python puede instanciar el principal o inyectar un proveedor de autorización permisivo: estos controles requieren una frontera de confianza efectiva.

Decisión: VALIDATION_PENDING; READY_FOR_CASES=false; NO MERGE, NO DEPLOY, NO EXPEDIENTES REALES.
