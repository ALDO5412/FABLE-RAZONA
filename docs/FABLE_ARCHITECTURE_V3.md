# FABLE Architecture V3 — proposed contract
Status: VALIDATION_PENDING
READY_FOR_CASES=false
Baseline: 7c9fd3ad3c958ef07e6b87699ea31c3237e4f3df; CI run 45528666773, job 138918218908 passed. This is not independent reproduction.

## Canonical architecture
One Memory V2 service owns durable state. All callers use its versioned contract through server authentication and D06 mediation. Legacy adapters must be inventoried and migrated before retirement; no dual writes or silent fallback.
Persist immutable encrypted revisions and operation receipts, with a transactional head pointer and audit record. Scope keys by tenant, case and state. Separate read, write, retention and administration permissions. Idempotent retries return the original authenticated receipt; conflicting reuse is rejected. Concurrent writes use compare-and-swap and never mistake a later valid head for a failed commit.
Semantic, episodic and operational memory are typed records within this service, not separate persistence engines. Evidence, decisions and tasks carry provenance, version and authorization. Legal claims distinguish verified primary sources, inference, assumptions and unavailable evidence.

## Mandatory disciplinary specialization — FABLE SUMARIOS (14-12-2026)
Owner-directed architectural correction: FABLE SUMARIOS is a permanent first-level domain module under FABLE RAZONA. Individual disciplinary proceedings are case instances within FABLE SUMARIOS, never peer specialist modules. Facturas, Periodista, Licencias Médicas, Pérdida de Expediente, Ley Karin and future disciplinary proceedings are case categories or instances, not independent engines. Each actual case must have its own canonical identifier, designation authority, scope, permissions and lifecycle. Accumulation or linkage requires explicit lawful authorization and audit; no automatic cross-case transfer.
The shared disciplinary knowledge layer may reuse verified norms, jurisprudence and abstract methods; evidence, identities, statements, findings and case-specific memory remain isolated. FABLE SUMARIOS consumes the existing MEMORY_V2_PR39 service, exclusive D1, authenticated D06, private authorized Drive, shared reasoning, adaptive control plane and Human Gate. No parallel persistence, public routes, duplicated reasoning engine or new infrastructure.
Functional taxonomy (FS-01–FS-15, design identifiers, not claims of implementation):
- FS-01 administrative law; FS-02 disciplinary law; FS-03 verified jurisprudence; FS-04 procedure and deadlines; FS-05 investigation and hypotheses.
- FS-06 document management and foliation; FS-07 evidence and contradictions; FS-08 interviews and statements; FS-09 financial and contractual audit; FS-10 charges and legal classification.
- FS-11 defense and rebuttal; FS-12 fiscal report; FS-13 legality and procedural guarantees; FS-14 risks, limitations and challenges; FS-15 shared D06 verification.
Case lifecycle: authorized activation; case registration; document ingestion; investigation and evidence matrix; charges or proposed dismissal as applicable; defense and evidence stage where applicable; fiscal report; D06 verification; human approval; authorized closure and retention. This is a configurable workflow, not a universal statutory sequence. The fiscal instructor retains decisional competence; no automated disciplinary acts.
Acceptance: synthetic cases only; demonstrate activation, ACL isolation, rejection of unauthorized cross-case access, provenance, shared knowledge without evidence leakage, persistence and independent-session recovery, private Drive retrieval, D06 fail-closed, human approval, and regression testing on the same integrated revision. Preserve historical adapters until parity is demonstrated. No real cases, production, merge or extra cost; READY_FOR_CASES=false until all mandatory gates pass and the owner authorizes promotion.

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
