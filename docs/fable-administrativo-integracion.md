# FABLE-Administrativo — integración pendiente

Estado: VALIDATION_PENDING. READY_FOR_CASES=false.

El módulo Python autocontenido `fable_administrativo` y sus pruebas sintéticas están incorporados a la rama `feature/fable-administrativo` mediante PR #34 en borrador. Las ocho pruebas locales anteriores corresponden a una versión distinta; no acreditan el código de la rama. Las 13 pruebas originales y las tres pruebas adicionales de regresión requieren ejecución y evidencia CI sobre el HEAD remoto.

## Corrección defensiva
`InMemoryStorage` realiza copias profundas al leer y guardar. Esto impide que una mutación previa a `_save` modifique directamente el estado almacenado cuando falla el registro de auditoría. No proporciona atomicidad entre auditoría y almacenamiento, aislamiento concurrente, durabilidad ni rollback de eventos huérfanos. Se requiere almacenamiento transaccional real para cerrar el riesgo P0.

## Restricciones
- Sin merge a main, staging ni producción.
- Sin expedientes reales ni datos reservados.
- Sin acceso cruzado automático a FABLE-CIA, FABLE-CIVIL, CIVIUM, FABLE-HIPÓDROMO ni otros subsistemas.
- Las decisiones y actos jurídicos requieren revisión y autorización humana.
- Cifrado real, firma electrónica, notificaciones, ACL de servidor, auditoría inmutable y validación jurídica vigente siguen pendientes.

## Validación exigida
1. Ejecutar pruebas sintéticas y regresión integral sobre SHA remoto; conservar logs, fecha y resultado.
2. Probar fallo de auditoría, fallo de persistencia, concurrencia y ausencia de escrituras parciales mediante adaptador transaccional.
3. Verificar fuentes legales oficiales vigentes y jurisprudencia CGR aplicable.
4. Validar aislamiento, autenticación, ACL, cifrado, integridad documental y firma con adaptadores reales en entorno autorizado de pruebas.
5. Mantener Human Gate y READY_FOR_CASES=false hasta acreditación expresa. Ningún resultado unitario autoriza uso real.
