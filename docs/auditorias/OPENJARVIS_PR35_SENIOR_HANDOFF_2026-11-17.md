# OpenJarvis PR #35 — Senior handoff / institutional gap register

Date: 2026-11-17. State: VALIDATION_PENDING; READY_FOR_CASES=false; PR Draft. No merge or deployment authorized.

## A1–A5
- A1: cryptography==46.0.7 pinned in isolated-validation and synthetic-memory workflows; **not yet a repository-wide lockfile**. Offline P0 contract workflow separately pins 44.0.3. Consolidation and full dependency provenance remain pending.
- A2: experiments/openjarvis_adapter/synthetic_memory.py exists; import regression test added. No ad-hoc sys.path changes.
- A3: tests/test_openjarvis_imports.py explicitly run in isolated validation. Last-head run outcome must be verified.
- A4: envelope_crypto.py untouched by these changes; P0 crypto test outcome must be verified at head.
- A5: historical failures 44127571780 (cryptography missing) and 44112554470 (synthetic_memory import missing); prior successes 44129890777, 44129890287, 44129890525, 44129876151, 44129890577. Later successes 44141878386, 44141882861 observed at intermediate commits; final SHA requires fresh verification.

## Institutional gates (interfaces != operational validation)
- P0-1: institutional identity and ACL protocols defined; server_gate.py has verifier/authorization contracts. No approved real identity middleware, ACL backend, provider attestation or institutional integration test. **OPEN**.
- P0-2: institutional KMS protocol already in envelope_crypto.py; new named institutional interface. No approved provider, rotation, rewrap or production test. **OPEN**.
- P0-3: audit_contract.py defines append_and_ack and durable receipt; no external WORM sink, immutability attestation or failure recovery proof. **OPEN**.
- P0-4: other institutional contracts, signed interface checklist and real integrations absent. **OPEN**.
- Transit encryption, institutional storage protection, process isolation attestation, output controls and normative review: **OPEN**.
- New institutional_contracts.py explicitly rejects even injected mock providers in institutional mode; this is a negative safety contract, **not** evidence of working institutional integration.

## Acceptance evidence to collect
1. All relevant workflows for final head SHA: run URLs, job names, conclusion, timestamp, failing step and artifact digest if any.
2. Import and crypto P0 tests passing at same SHA; no main runner activation.
3. Institutionally approved provider specifications, trust anchor, server-owned ACL, external KMS, WORM receipt semantics, fail-closed behavior and signed contracts, tested in an authorized separate environment later.
4. Senior legal/security approval before any state transition. No secrets or real cases in this PR.

Decision: **TECHNICAL PARTIAL; INSTITUTIONAL P0 NOT ACCREDITED**.
