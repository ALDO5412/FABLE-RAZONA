# Puertas de seguridad — FABLE RAZONA / OpenJarvis

Estado: VALIDATION_PENDING; READY_FOR_CASES=false.

## Implementado en rama experimental
- Contrato de identidad inyectada desde servidor y autorización de expedientes sintéticos.
- Persistencia SQLite de casos/grants para pruebas locales; denegación por defecto ante errores.
- Vista previa constante sin inferencia, herramientas, red ni salida de datos del expediente.
- Función `run_openjarvis` bloqueada explícitamente.
- Pruebas unitarias y workflow CI aislado (ejecución remota pendiente de verificar).

## No acreditado: bloqueos obligatorios
- Autenticación real del usuario y emisión de identidad por middleware confiable.
- Protección de la ruta de base de datos, migraciones, operaciones administrativas y separación de funciones.
- Aislamiento real de proceso/contenedor; controles de symlink/montajes, red y filesystem.
- Auditoría transaccional inmutable, cifrado at_rest, rotación de claves y recuperación.
- Escaneo de secretos/PII antes y después de inferencia, con streaming bloqueado.
- Cotejo de fuentes jurídicas, trazabilidad probatoria, pruebas E2E y Human Gate.

## Decisión
No habilitar `run_openjarvis`, no conectar agentes de programación a expedientes, no desplegar, no hacer merge ni modificar main. El módulo es una base técnica, no una certificación de seguridad.
