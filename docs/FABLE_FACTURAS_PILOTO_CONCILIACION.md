# FABLE FACTURAS: piloto de conciliación y memoria

Estado: desarrollo sintético en la rama de PAICP, no habilitado para sumarios reales. Se reutiliza el reconciliador y MEMORY_V2 canónicos; no se agregan rutas, bases, un motor nuevo ni se relaja PAICP/D06.

## Flujo reproducible

1. El reconciliador de facturas acepta un identificador TEST, clase documental, identificador contable y punteros SHA-256 + foja en el mismo caso. Separa lo facturado, validado, notas de crédito, neto según documentos, pago declarado en planilla y comprobante bancario. Una planilla no acredita que se pagó. Una nota de crédito no acredita que hubo egreso. Una cadena documental completa no acredita el servicio ni responsabilidad.
2. Copias del mismo documento contable, con misma huella y mismo importe/estado, se cuentan una vez y se conservan ambos localizadores. Diferencias de importe o fuente bajo la misma identidad, fuentes monetarias reutilizadas, abonos o créditos incompatibles y documentos controvertidos requieren revisión. Presencia de un documento no es prueba de su contenido. Los números son CLP enteros; la suma se realiza sin redondeo en la vista del reconciliador.
3. El host sintético guarda cada versión del informe, sus punteros y recibo CAS cifrado en MEMORY_V2. Al recuperar reproduce el cálculo y coteja el resultado almacenado. Tras reinicio, un informe previo sin comprobante se conserva distinto de una revisión que contiene uno. La escritura genérica no puede reemplazar el resultado.
4. Un abono sin evidencia verificada permanece desconocido; la falta de una nota de crédito en el conjunto presentado no demuestra que no exista. El informe no declara pago real, verificación D06, culpabilidad ni base fiscal.

    npx tsc --noEmit false --outDir .test-build
    node --test tests/memory-v2-facturas*.test.mjs tests/memory-v2-evidence-reconciliation.test.mjs

Las pruebas son deliberadamente sintéticas. La prueba integrada usa el esquema D1 canónico y un reinicio local workerd; comprueba recibo, recuperación de dos versiones, separación de montos y fojas, exactitud del reintento y denegación por ACL. No accede a un Drive institucional, SIGFE, DTE ni expediente real.

## Puerta de habilitación

Sigue vigente [la admisión de casos reales](REAL_CASES_ADMISSION_GATE_20261121.md): infraestructura institucional autorizada, alcance del tratamiento, custodia, acceso segregado, D06 independiente y acreditación P0. Un enlace o referencia a Drive no reemplaza esa autorización. La aceptación debe verificar originales y foliación, historia de revisiones, anexos y el cálculo, y probar dos sesiones independientes; las pruebas locales no sustituyen ese paso. No subir ni identificar expedientes reservados en GitHub. No se cambia producción, no se fusionan ramas ni se declara READY_FOR_CASES.

Validación local: 19/19 enfocadas (13 nuevas) y 252/252 en ejecución conjunta de Facturas y PAICP Node. SHA-256 registro conjunto: f1f332f46e8c090952dc570242794e9fc263e5d5590dbe839db81c9e7825a6c6.
