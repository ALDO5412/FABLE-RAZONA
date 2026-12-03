# PDF/PAdES verification extension contract (not operational)

Status: VALIDATION_PENDING; READY_FOR_CASES=false. This document does not authorize real cases.

## Trust boundary
OCR and all transformations produce a NEW byte sequence. Any original PDF signature is evidence about the ORIGINAL artifact only. The transformed PDF MUST be labelled NOT_VERIFIED and requiresNewVerification=true. Detached ECDSA attestations are not PAdES signatures.

## Proposed specialized provider
A future audited adapter must accept only the exact derived PDF bytes, an immutable trusted policy identifier and an isolated trust store. It must return a signed or otherwise authenticated result bound to SHA-256 of the exact derived bytes; a caller-supplied boolean verified=true is never sufficient. The existing src/pdf-pades-verifier.js deliberately ignores provider claims and returns PADES_VERIFIER_NOT_CONFIGURED.

The specialist must:
1. Parse PDF cross-reference/incremental revisions and discover embedded signature dictionaries; reject ambiguous/malformed structures.
2. Validate ByteRange bounds, ordering, non-overlap and byte-for-byte coverage of the signed revision, explicitly identifying any unsigned incremental updates.
3. Decode CMS SignedData and verify signer signature, digest and signed attributes against the precise ByteRange bytes.
4. Validate certificate chain to a configured trust anchor, key usage and policy, validity at the applicable verified time, and supported algorithms.
5. Validate OCSP/CRL revocation information and trusted timestamp evidence according to the declared PAdES profile and verification policy. Unknown or unavailable evidence is not success.
6. Bind the result to the derived artifact hash and its exact revision. Do not transfer validity between original and derived PDFs.
7. Record verifier version, policy, trust store version, evidence timestamps, result and failure code without exposing secrets or sensitive document contents.

Until independently audited implementation and positive/negative signed PDF fixtures exist, return NOT_VERIFIED, verified=false, requiresNewVerification=true for every input. No API/UI/storage layer may reinterpret this result as VALID.

## Negative tests
- Inject a provider that claims verified=true: still NOT_VERIFIED.
- Malformed/unsigned PDF: NOT_VERIFIED.
- A detached attestation alone: NOT_VERIFIED.
- Changed bytes after signing: NOT_VERIFIED.

## Validation blockers
Complete TypeScript check, D07 regression, storage RPC and UI path coverage, immutable Stirling image digest and verified REST contract, real synthetic OCR with Docker/Podman, operational failure/timeout and exported metrics. No production deploy or real case files.
