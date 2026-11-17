# OpenJarvis PR #35 — P0-1/P0-2/P0-4 synthetic evidence handoff (2026-11-17)

## Scope and safety
Branch `audit/openjarvis-isolation-20261114`, Draft PR. No institutional providers, deployment, real files, secrets or main runner modifications. `VALIDATION_PENDING`, `READY_FOR_CASES=false`; Human Gate remains blocked.

## Evidence matrix
| Control | Implementation reviewed | Tests | Final SHA CI | Institutional gap |
|---|---|---|---|---|
| P0-1 invalid identity, ACL and context | `server_gate.py`, `boundary.py` | `test_openjarvis_p0_extended_negative.py:test_p01_*`, existing `test_openjarvis_p0_contracts.py` | PENDING | Real identity/ACL service; server-side exception normalization |
| P0-2 envelope excludes plaintext and raw data key; wrong key/context rejected | `envelope_crypto.py` | `test_openjarvis_p0_extended_negative.py:test_p02_*`, existing `test_openjarvis_p0_crypto.py` | PENDING | Approved institutional KMS, key lifecycle and non-persistence audit |
| P0-3 WORM preflight denial | `worm_gate.py` | `test_openjarvis_worm_gate.py` | prior SHA 8592ba9 SUCCESS | Real WORM sink, verifiable provider receipt, completion reconciliation |
| P0-4 missing or mocked institutional services fail closed | `institutional_contracts.py` | `test_openjarvis_p0_extended_negative.py:test_p04_*`, existing `test_openjarvis_institutional_contracts.py` | PENDING | Approved real integrations and E2E |
| Isolation | Only tests and docs changed in this increment | existing isolated CI | PENDING | Senior architecture attestation |
| Human Gate | unchanged, disabled | institutional mode always rejects | PENDING | Senior approval; cannot enable here |

## Senior findings
- Current ACL test explicitly documents that an unavailable ACL provider may raise `ConnectionError`; request is denied, but exception normalization for a production API is not established.
- `envelope_crypto.py` uses ephemeral data keys and injected KMS; the test verifies no plaintext in serialized envelope fields, **not** absence of sensitive material in every possible runtime/log/persistence surface.
- Institutional provider attestation remains unimplemented by design. Do not equate synthetic tests with accreditation.
- CI outcome for final SHA must be filled only after GitHub Actions reports job conclusions.

## Decision
**Only synthetic contract evidence is offered for review.** Keep Draft, no merge/deploy, no real cases or institutional connections.
