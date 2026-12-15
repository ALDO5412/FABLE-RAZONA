# Release Candidate 4.3.2-rc.1

Fecha: 2026-10-30. Rama: integration/staging-deploy.
RELEASE_STATUS=VALIDATION_PENDING
PROMOTE=false
readyForCases: false

La certificación FASE 4 acredita integración remota sintética de staging en run 40963883359, intento 1, commit 1000e21674a57ec2cc83f4089e9aa8e948d400ad. No certifica producción, expedientes reales ni dos conversaciones humanas independientes.

| Prioridad / control | Estado acreditado | Fuente |
|---|---|---|
| P0 D05 | Pendiente de conciliación: despliegues staging PASS, pero el registro vigente no cierra D05 | DEFECT_REGISTER.md, cierre FASE 4; docs/FASE4_INTEGRATION_CERTIFIED.md |
| P0 D06 | Python y mediación remotos PASS en alcance TEST; el registro excluye cierre automático D06 | mismas fuentes |
| P0 D07 | Cerrado como Validado Remotamente en alcance HTTP TEST | certificación FASE 4; docs/evidence/fase4-40963883359/drive-e2e.json |
| P1 D01/D02 | Cerrados como Validado Remotamente en D1 sintético | certificación FASE 4; docs/evidence/fase4-40963883359/d1.json |
| P1 D13 | Cerrado en clon D1 y fixture KV; recuperación integral no probada | certificación FASE 4; docs/evidence/fase4-40963883359/recovery.json |

No se afirma cierre conjunto de todos los P0: contradice el registro vigente. La declaración del titular sobre FASE 4 se conserva con el alcance que acredita su certificación.

D08: alineación del candidato aplicada en repositorio; canon/runtime externos pendientes. D11: aprobación jurídica requerida y sin firma. D12: plan preparado, revisión independiente no ejecutada. FASE 5 queda documentada, con estos gates abiertos.

La ejecución base aprobó 157 pruebas y compilaciones según certificación. Los cambios actuales requieren CI propio; no se atribuye PASS nuevo sin ejecución. No se modifican main, secretos, producción ni maestros Drive.
