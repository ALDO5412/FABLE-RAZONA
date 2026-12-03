# D12 — Plan de revisión independiente

Fecha: 2026-10-30. Candidato: 4.3.2-rc.1. Estado: NOT_TESTED.

El auditor debe ser independiente de la implementación y emitir su propio informe firmado; este plan no acredita revisión realizada.

1. Obtener el historial completo de integration/staging-deploy desde su commit raíz hasta el commit que incorpora este plan. Registrar ambos SHA, listar todos los commits en orden inverso de fecha con git log --reverse y revisar también merges, cambios descartados y diferencias frente a main. No limitarse al último parche.
2. Revisar la ejecución base 1000e21674a57ec2cc83f4089e9aa8e948d400ad y el run 40963883359/1; contrastar los informes preservados en docs/evidence/fase4-40963883359 con docs/FASE4_INTEGRATION_CERTIFIED.md. Distinguir pruebas históricas de pruebas del candidato actual.
3. Reproducir npm ci, npm run check, npm test, auditoría de dependencias, build del dashboard y las tres compilaciones Wrangler de staging sin despliegue. La certificación base informa 157 pruebas; no atribuir ese resultado al candidato sin ejecutar nuevamente.
4. Auditar D06: identidad Access, exp/issuer/audience, contexto firmado d06-2, vinculación de petición y principal, política compartida, TTL/nonce/replay, transporte autenticado y rechazo seguro ante fallo del host Python. Revisar frontal, Bridge y verificador; buscar rutas de evasión y filtración de claves.
5. Auditar D07: ACL caso/documento/tab, aislamiento, CAS, intención HMAC, idempotencia, recibos y readback. D01/D02: guardas SQL, carreras y rollback. D13: restauración en clones y límites de OAuth/KV autenticación/Durable Object.
6. Contrastar D08 con package.json, lockfile, src/version.ts y metadata Wrangler; verificar D11 sin simular firma. Resolver la discrepancia D05/D06 del registro antes de declararlos cerrados.
7. Entregar matriz de hallazgos con evidencia por commit/línea, gravedad, reproducción, corrección y riesgos residuales. No usar expedientes reales ni modificar producción. Mantener VALIDATION_PENDING, PROMOTE=false y readyForCases=false.

Auditor: ____________________ Firma: ____________________ Fecha: ____________________
