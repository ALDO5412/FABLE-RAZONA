# Architecture reconciliation — candidate, Issue #54

Status: VALIDATION_PENDING. This document defines the target, not a certification.

| Responsibility | Canonical owner | Redundancy disposition |
|---|---|---|
| Identity | Cloudflare Access + Worker principal validation | No alternative identity path |
| Signed authorization | scripts/issue_d06.js | Explicit scope, case and expiry; reconcile all callers |
| Independent decision | Python FableGuard on Render | Bridge transports decision, never substitutes it |
| Enforcement | Canonical Worker | Enforce verified scope against operation and case before dispatch |
| Persistent case memory | FABLE_DB (D1) | D07 Durable Object/SQLite implementation is legacy candidate; no canonical writes |
| Documentary source | Private Google Drive | No duplicate case memory; read only when explicitly authorized |
| OAuth credentials | Dedicated auth KV/secrets | Credential storage only, never case memory |
| Evidence | GitHub CI and Issue #54 | No duplicate certification claims |

## Retirement gates
1. Inventory all imports, scripts, workflows, deployment configs and remote bindings referencing D07 legacy storage.
2. Reconcile issuer, Python, bridge and Worker authorization contract; verify positive and negative scope tests.
3. Replace legacy persistence integration tests with D1 end-to-end equivalents preserving CAS, immutable receipts, restart recovery and isolation; retain historical evidence.
4. Prove no canonical consumer or remote binding depends on legacy storage; archive code in Git history before removing active paths.
5. Regenerate lockfile, run complete integrated tests and remote D06-01..07; verify private Drive and cross-chat recovery.
6. No production technical deployment before tests and rollback plan. No additional cost. No real-case resolution. Certification reserved to owner.

Do not remove independent verification, authentication, audit, negative tests or staging isolation as redundancy. Do not delete remote data or resources without verified dependency and retention review.
