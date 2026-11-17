# Orden de integración institucional para revisión del Ingeniero Senior — OpenJarvis PR #35

Fecha: 2026-11-17. Estado: PLAN NO AUTORIZADO PARA PRODUCCIÓN.

## Verificación de línea base
Commit `3cb76b5`: 6/6 runs SUCCESS, 12/12 jobs SUCCESS; 64 tests en validación sintética. La evidencia acredita únicamente contratos y aislamiento sintéticos. El código posterior añade un inventario no habilitante, sujeto a nueva CI.

## Orden de ejecución por dependencias
1. **Responsable institucional y alcance:** identificar autoridad competente, propietario de datos, responsable de seguridad, proveedores autorizados, políticas de retención y entorno segregado. No se presupone acceso institucional.
2. **P0-1 identidad/ACL:** obtener especificación oficial de emisor, audiencia, validación de firma, expiración, revocación, autorización servidor y pruebas negativas con identidades de ensayo.
3. **P0-2 KMS:** documentar servicio aprobado, política de claves, rotación, contexto criptográfico, rechazo de clave incorrecta y prueba de no persistencia en claro.
4. **P0-3 WORM:** documentar proveedor externo, inmutabilidad, verificación independiente de recibos, eventos INTENT/RESULT, reconciliación, idempotencia y pruebas de indisponibilidad. La preautorización sintética existente no es una transacción distribuida.
5. **P0-4 integración:** revisar red/filesystem, ACL por expediente, autenticación entre servicios, logs, errores y pruebas E2E con datos sintéticos y servicios reales de ensayo, previa autorización separada.
6. **Revisión independiente:** adjuntar artefactos, run IDs, resultados negativos, decisiones de riesgo, evidencia de seguridad y firmas verificables de responsables.
7. **Human Gate:** decisión explícita posterior y separada. Ningún resultado CI ni documento habilita ejecución real por sí mismo.

## Evidencia esperada
Inventario de claves requerido por control: `experiments/openjarvis_adapter/accreditation_evidence.py`. Cada entrada debe contener una referencia comprobable y procedencia, no solo una declaración. El inventario es una lista de verificación, **no un mecanismo de certificación**; incluso completado queda `SUBMITTED_FOR_INDEPENDENT_REVIEW`. No cargar secretos, tokens, datos personales ni expedientes reales a la rama.

## Matriz de decisión
- P0-1: BLOQUEADO — identidad/ACL institucional no acreditada.
- P0-2: BLOQUEADO — KMS institucional no acreditado.
- P0-3: BLOQUEADO — WORM externo y reconciliación no acreditados.
- P0-4: BLOQUEADO — conectores institucionales y E2E no acreditados.
- Human Gate: BLOQUEADO — faltan autorizaciones y revisión independiente.

## Restricciones
PR #35 Draft, `VALIDATION_PENDING`, `READY_FOR_CASES=false`; sin merge, deploy, producción, expedientes reales, firma ni notificaciones. Se requiere autorización institucional específica antes de conectar servicios reales.
