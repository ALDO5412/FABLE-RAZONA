# FABLE-Administrativo — integración pendiente

Estado: VALIDATION_PENDING. READY_FOR_CASES=false.

Esta rama está reservada para la incorporación del módulo Python autocontenido `fable_administrativo`. El paquete local fue probado con 8 pruebas unitarias sintéticas aprobadas; **el código del paquete aún no se ha incorporado a esta rama**.

## Restricciones
- Sin merge a main, staging ni producción.
- Sin expedientes reales ni datos reservados.
- Sin acceso cruzado automático a FABLE-CIA, PREINVERSION ni otros subsistemas.
- Las decisiones y actos jurídicos requieren revisión y autorización humana.
- Cifrado, verificación de firmas, ACL y auditoría inmutable deben integrarse y probarse con adaptadores reales antes de habilitar casos.

## Próximas comprobaciones
1. Incorporar los archivos `fable_administrativo/__init__.py`, `core.py`, `tests/test_core.py` y el README técnico.
2. Ejecutar pruebas del módulo y regresión del repositorio.
3. Verificar fuentes legales vigentes y jurisprudencia CGR aplicable.
4. Validar aislamiento, control de acceso y cifrado de extremo a extremo.
5. Solicitar revisión de código mediante pull request en borrador.
