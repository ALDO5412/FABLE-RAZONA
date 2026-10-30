# D08 — Alineación del candidato

Fecha: 2026-10-30. Rama: integration/staging-deploy.

Versión candidata: 4.3.2-rc.1. Se alinean package.json, las dos versiones raíz de package-lock.json, src/version.ts y la variable RELEASE_VERSION de wrangler.toml. Wrangler no utiliza un campo superior version; RELEASE_VERSION es metadata declarativa, no un identificador de despliegue.

Alcance: repositorio candidato. No se modifica STATE MASTER, canon Drive, manifest remoto ni runtime instalado. Esta alineación no constituye reconciliación canónica completa ni promoción. Versiones históricas se conservan en sus evidencias.

RELEASE_STATUS=VALIDATION_PENDING
PROMOTE=false
readyForCases: false
