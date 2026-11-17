# OpenJarvis PR #35 — P0 WORM evidence and limitations (2026-11-17)

Branch: `audit/openjarvis-isolation-20261114`. Gates: `VALIDATION_PENDING`, `READY_FOR_CASES=false`, PR Draft.

## Security finding and correction
Existing `audit_contract.audited_synthetic_call` performs `action()` before sink acknowledgement; its post-action receipt therefore **cannot** be used as a precondition for authorization. Do not describe that function as transactionally fail-closed.

New isolated `worm_gate.authorize_synthetic_operation` checks an externally injected sink acknowledgement **and** separately injected receipt verifier **before** invoking an action. No institutional wiring or principal executor modification. Synthetic event contains event ID, trace, actor, resource, UTC timestamp, INTENT outcome, operation and SHA-256 digest of canonical event fields.

**Limitations:** no actual external WORM connection, no provider-backed receipt signature or attestation, no institutional credentials, no demonstrated durable/immutable storage. Injected verifier is only a test double. This preflight is **not** a distributed transaction: downstream action may fail after INTENT acknowledgement; post-action outcome event, durable reconciliation, idempotency and transactional semantics require a separate design and authorization. Existing post-action audit contract is unchanged. No authorization for real critical operations.

## Traceability
| Control | Implementation | Automated test | CI evidence | Institutional gap |
| --- | --- | --- | --- | --- |
| P0-3 intent emission, metadata, SHA-256 | `worm_gate.py:make_intent` | `test_openjarvis_worm_gate.py:test_event_fields_integrity_and_verified_preflight` | pending final SHA | Real WORM sink and provider attestation |
| P0-3 receipt verification | `worm_gate.py:authorize_synthetic_operation` | `test_forged_receipt_never_executes`, `test_empty_receipt_never_executes` | pending final SHA | Independent institutional verifier |
| P0-3 outage fail closed | `worm_gate.py:authorize_synthetic_operation` | `test_sink_unavailable_never_executes`, `test_verifier_failure_never_executes`, `test_missing_dependencies_fail_closed` | pending final SHA | Real outage and resilience testing |
| P0-1 Auth + ACL | `boundary.py`, `server_gate.py` | `test_openjarvis_p0_contracts.py` | prior CI success | Institutional identity and ACL |
| P0-2 KMS | `envelope_crypto.py` | `test_openjarvis_p0_crypto.py` | prior CI success | Institutional KMS |
| P0-4 contracts | `institutional_contracts.py` | `test_openjarvis_institutional_contracts.py` | prior CI success | Real provider integrations |
| Isolation | `worm_gate.py` only; no principal runner change | negative synthetic tests | pending final SHA | Independent architecture review |
| Human Gate | unchanged, blocked | existing gate checks | prior CI success | Senior authorization required |

## Senior decision
Synthetic WORM P0-3 is ready for CI validation, **not** institutional accreditation. Keep PR Draft; no merge, deploy, production connections, real cases, signature, notifications or Human Gate.
