# Piloto de conciliación documental con evidencia sintética

## Propósito
La suite `tests/memory-v2-facturas-pilot.test.mjs` reproduce una **estructura funcional** observada en un sumario administrativo de transporte asistencial, sin copiar expediente, identificadores reales, folios, nombres, cantidades, fechas de prestaciones ni información de pacientes.

## Cadena probatoria que debe soportar la arquitectura
Prestación ejecutada → respaldo de ruta/asistencia → validación/recepción conforme → documento tributario → eventual nota de crédito o cesión → obligación y pago.

El servicio de memoria únicamente conserva **estado/revisión, huella y trazabilidad**, no sustituye un archivo documental seguro, la valoración probatoria del fiscal ni la custodia institucional.

## Escenarios de prueba
| Estado sintético | Riesgo o comprobación |
|---|---|
| `TEST-INVOICE-001` | Documento tributario relacionado con el estado de la prestación |
| `TEST-CREDIT-001` | Anulación o rectificación sin perder historial |
| `TEST-CESSION-001` | Verificar evidencia de cesión; no presumir autorización |
| `TEST-RECEIPT-001` | Recepción conforme pendiente |
| `TEST-PAYMENT-001` | Pago o devengo pendiente de respaldo |

Las pruebas exigen que una sesión B, después del reinicio, recupere los cinco estados exactos y sus recibos, sin acceso por un principal no autorizado.

## Reglas de ingreso de expediente real
1. No ingresar documentos, extractos ni metadatos identificatorios a GitHub o D1 local.
2. La futura incorporación debe realizarse desde la fuente institucional autorizada, con control de clasificación y sin trasladar datos clínicos personales a servicios externos sin base legal y habilitación.
3. No afirmar prestaciones realizadas ni responsabilidad administrativa por la mera existencia de una factura.
4. Mantener íntegros y distinguibles originales, copias, versiones y soportes de las prestaciones.
5. No permitir `READY_FOR_CASES=true` hasta verificar D1 remota segregada, Access + D06, ACL, cifrado, auditoría y aprobación competente.

**Estado:** PILOT_SYNTHEtic_ONLY; VALIDATION_PENDING; READY_FOR_CASES=false.
