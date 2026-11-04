# FABLE RAZONA

Sistema privado de apoyo jurídico-documental para el Fiscal Instructor Aldo Enrique Flores Puentes.

## Estado
`RELEASE_STATUS=VALIDATION_PENDING`. Implementación y pruebas sintéticas disponibles;
integración remota bloqueada por OAuth Google. **No autorizado para datos reservados**.
No se acredita el estado remoto de un Worker por la presencia de archivos en Git.

Estado técnico vigente: [reparación 2026-10-28](docs/REPAIR_STATUS_20261028.md).
Punto de reanudación y condiciones de cierre: [RESUME_CHECKLIST.md](docs/RESUME_CHECKLIST.md).
Operación de staging: [runbook único](docs/GITHUB_STAGING_RUNBOOK.md), con
`wrangler.staging.toml` como configuración ejecutable. Los informes fechados anteriores
y `docs/evidence/` conservan su valor histórico; no son certificaciones de esta revisión.

## Principios obligatorios
- Expedientes separados por identificador y autorización expresa; prohibida la contaminación cruzada.
- Etiquetas [V] verificado, [I] inferido, [S] supuesto y [ND] no determinado.
- No inventar fuentes, hechos ni resultados; toda autoridad jurídica requiere verificación.
- Human Gate para actos sumariales y decisiones de alto impacto: el fiscal conserva la competencia decisoria.
- Acceso autenticado, autorización en servidor, mínimo privilegio y registro de auditoría.
- Credenciales DeepSeek en secretos del servidor, nunca en GitHub ni en el navegador.
- No almacenar en el repositorio declaraciones, expedientes, datos personales ni claves.

## Remediación de seguridad (4 de noviembre de 2026)

Consultar [REMEDIATION.md](REMEDIATION.md) para el contrato offline, [MEMORIAS.md](MEMORIAS.md) para persistencia sintética y [VERIFICATION.md](VERIFICATION.md) para la matriz de certificación externa pendiente. Esta rama no despliega ni habilita expedientes reales.

## Verificación
`npm ci`, `npm run check`, `npm test`, `npm audit`,
`python3 scripts/verify-recovery.py` y la suite `plugin-candidate/tests`.
`npm run build:dashboard` genera `deploy/worker.js` desde `scripts/dashboard-entry.ts`;
CI comprueba que no diverja de las fuentes. No editar el bundle a mano.
`python3 scripts/repository-inventory.py` actualiza el inventario sin acceder a servicios.

`plugin-candidate/` es un candidato aislado, con historial y pruebas propios; no es el
plugin publicado. `tests/fixtures/` contiene dobles sintéticos. Ninguno acredita por sí
solo ChatGPT → Worker → Drive remoto ni habilita expedientes reales.


<!-- FASE 6.2: deployment trigger audit, 2026-11-02; no production readiness certification. -->

<!-- workers.dev one-shot deployment requested 2026-11-02; no case activation -->

<!-- Fase 6.2 authorized one-shot provisioning trigger 2026-11-03; cases remain disabled. -->

<!-- production one-shot after environment secret was configured, 2026-11-03; no case activation -->

<!-- FASE7: one-shot deploy of fail-closed PRODUCTION_SYNTHETIC_DRIVE_V1 policy on 2026-11-03; real cases disabled -->

<!-- FASE7 one-shot deployment of exact FABLE-TEST-PROD-2026 pilot IDs; readyForCases=false; 2026-11-03 -->
