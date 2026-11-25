# FABLE Architecture V3 — proposed contract
Status: VALIDATION_PENDING
READY_FOR_CASES=false
Baseline: 7c9fd3ad3c958ef07e6b87699ea31c3237e4f3df; CI run 45528666773, job 138918218908 passed. This is not independent reproduction.

## Canonical architecture
One Memory V2 service owns durable state. All callers use its versioned contract through server authentication and D06 mediation. Legacy adapters must be inventoried and migrated before retirement; no dual writes or silent fallback.
Persist immutable encrypted revisions and operation receipts, with a transactional head pointer and audit record. Scope keys by tenant, case and state. Separate read, write, retention and administration permissions. Idempotent retries return the original authenticated receipt; conflicting reuse is rejected. Concurrent writes use compare-and-swap and never mistake a later valid head for a failed commit.
Semantic, episodic and operational memory are typed records within this service, not separate persistence engines. Evidence, decisions and tasks carry provenance, version and authorization. Legal claims distinguish verified primary sources, inference, assumptions and unavailable evidence.

## Adaptive control plane
OBSERVER emits evidence-backed defects; ARCHITECT proposes bounded changes; SANDBOX runs synthetic tests with isolated credentials, filesystem and network; AUDITOR independently checks reproducibility, regression and security; GOVERNANCE requires external human approval. No agent can change its own controls or promote its own work. Kill switch and rollback must be externally controlled.

## Migration and acceptance
1. Inventory all branches, entrypoints, workflows, adapters and dependencies; reproduce baseline.
2. Specify and test the canonical transactional contract before replacing implementation.
3. Implement encrypted revision history, idempotency, concurrency, granular ACL, retention, deletion and audit. Validate migration and rollback on synthetic data.
4. Validate isolated remote D1 and real Access/D06, including negative tests and credential isolation.
5. Demonstrate two independent ChatGPT conversations retrieving the same authenticated synthetic state without manual transfer.
6. Independently test adaptive control plane, legal provenance, injection resistance, recovery and rollback.
7. Require all critical tests to pass, zero critical regressions or unauthorized access, reproducible evidence and explicit human authorization.

## Restrictions
No merge to main, deployment to production, real case ingestion or autonomous promotion. No legacy removal before proven parity. Remote infrastructure and institutional authorization remain unverified. This document is a proposed contract, not implementation or readiness evidence.
