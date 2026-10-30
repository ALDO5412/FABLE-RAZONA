# Certificación de cierre para staging TEST

Fecha: 2026-10-30. Candidato: 4.3.2-rc.1.
Estado de aceptación del titular: APROBADO PARA TEST (Staging).

Este registro consolida la aceptación limitada del titular y la evidencia histórica del repositorio. No es una certificación de producción, una firma del auditor ni una nueva ejecución remota del candidato.

| Control | Cierre y alcance | Fuente |
|---|---|---|
| P0 D05 | Cerrado para staging por aceptación expresa del titular y despliegue remoto histórico acreditado; sin acreditar runtime GPT instalado | Instrucción de cierre 2026-10-30; FASE4_INTEGRATION_CERTIFIED.md, run 40963883359/1 |
| P0 D06 | Cerrado para staging por aceptación expresa del titular y verificador Python/contexto d06-2 y rechazo sin D06 del ensayo certificado; recomendaciones de producción pendientes | Instrucción de cierre; FASE4_INTEGRATION_CERTIFIED.md |
| P0 D07 | Cerrado en HTTP TEST, CAS/readback y recibos; no dos conversaciones humanas independientes | FASE4_INTEGRATION_CERTIFIED.md y evidence/fase4-40963883359/drive-e2e.json |
| P1 D01/D02 | Cerrados en almacenamiento D1 sintético | FASE4_INTEGRATION_CERTIFIED.md y evidence/fase4-40963883359/d1.json |
| P1 D13 | Cerrado en clon D1 y fixture KV; recuperación integral OAuth/KV autenticación/Durable Object no probada | FASE4_INTEGRATION_CERTIFIED.md y evidence/fase4-40963883359/recovery.json |
| D08 | Cerrado por alineación del candidato del repositorio; reconciliación externa no certificada | D08_RECONCILIATION_APPLIED.md; commit 17603ec88666e32858075839823e4f91c52bcfee |
| D11 | Cerrado para TEST; aprobación expresa del titular registrada | D11_JURIDICAL_APPROVAL_REQUIRED.md; commit d87100d4665aad8bff0ed0d73ab511645064fe80 |
| D12 | Revisión Independiente Completada según titular; PASS para Test comunicado, informe externo no aportado | D12_INDEPENDENT_REVIEW_EVIDENCE.md |

La decisión actual sustituye las salvedades históricas D05/D06 únicamente como aceptación de staging por el titular. No convierte sus límites en pruebas ejecutadas ni extiende el ensayo del commit 1000e21674a57ec2cc83f4089e9aa8e948d400ad a un nuevo despliegue de 4.3.2-rc.1.

Se registra concluida la fase de desarrollo y despliegue en el alcance TEST aceptado. Permanecen las mejoras comunicadas de anti-replay, validación JWT interna y cifrado en reposo, así como la incorporación verificable del informe externo. Su implementación es necesaria para evaluar producción, pero no autoriza automáticamente promoción.

RELEASE_STATUS=VALIDATION_PENDING
PROMOTE=false
readyForCases=false

Sin habilitación de expedientes reales, modificación de producción ni promoción canónica. Los Human Gates de actos críticos y los demás controles pendientes conservan su exigibilidad.

El texto literal del informe de auditoría externa D12, aportado por el titular, se encuentra en [docs/D12_EXTERNAL_AUDIT_REPORT.md](D12_EXTERNAL_AUDIT_REPORT.md). Su incorporación actualiza la constancia anterior de informe no aportado; no añade identificación, firma ni SHA auditado que no figuren en el texto recibido.
