# Contrato de conciliación documental sintética — Memory V2

Estado: validación técnica aislada. No se ingresan documentos reales ni se producen conclusiones de responsabilidad administrativa.

## Separación de hechos y estados de evidencia
El validador `src/memory-v2/evidence-reconciliation.ts` examina únicamente registros ficticios `TEST-*`. La categoría `DOCUMENTARY_CHAIN_COMPLETE` significa que existen respaldos sintéticos etiquetados de factura, prestación y recepción conforme; **no acredita ejecución real ni cumplimiento de obligaciones**.

`UNDETERMINED` identifica falta de documentación en la entrada. `DOCUMENTARY_CONFLICT` identifica disputas o montos incompatibles. No se deduce falta de prestación, pago o autorización.

Los antecedentes de cesión, nota de crédito y pago quedan como `pending` si no hay documentos en la entrada. No se los trata como ausencia probada, y su aplicabilidad depende de examinar el expediente original.

## Condiciones de futuro cotejo documental
- Identificar documento tributario y su versión, rectificaciones y anulaciones.
- Vincularlo a una prestación específica solo si existe soporte documental contrastable.
- Requerir registro de prestación, autorización y recepción conforme pertinentes.
- Verificar cesión/factoring, notificación y legitimación según antecedentes efectivamente disponibles.
- Contrastar devengo, obligación y pago sin inferir pago o impago de la sola emisión de factura.
- Mantener trazabilidad del documento fuente, fecha de obtención, versión, huella y responsable, en repositorio documental institucional autorizado.
- Identificar contradicciones y diligencias necesarias; las conclusiones probatorias corresponden al fiscal.

## Límite operacional
Sin migración de casos, sin modificación de archivos originales en Drive, sin copias a GitHub y sin despliegue a Cloudflare. No habilitar `READY_FOR_CASES`.
