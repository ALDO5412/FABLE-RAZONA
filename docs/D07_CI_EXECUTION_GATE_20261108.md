# D07 — CI execution and staging gate (2026-11-08)

Status: VALIDATION_PENDING. READY_FOR_CASES=false.

## GitHub workflow
Path: .github/workflows/d07-synthetic-validation.yml
Branch: remediation/cloudflare-and-validation
Workflow commit: 70a0edb7b96ba3a655a503f85b47019e5ff99704

Workflow is configured with pull_request and workflow_dispatch triggers. The workflow does not deploy. It uses Node 22, npm ci with lockfile integrity, toolchain checks, TypeScript checks, synthetic D07 tests and full npm test, uploading sanitized logs.

## Actual execution evidence
At the time of this review, querying workflow runs for commit 70a0edb7b96ba3a655a503f85b47019e5ff99704 returned zero runs. No CI PASS or CI FAIL is claimed. The connector does not provide an Actions workflow-dispatch action, so execution must be initiated through an authorized GitHub Actions UI or runner. Do not infer results from local tests.

## Staging gate (PLAN ONLY)
Do not execute staging before successful real CI logs are obtained and reviewed. Before staging, independently confirm that Cloudflare Access, D1, KV, service bindings, OAuth origin and Google Drive test resources are isolated from production and contain synthetic data only. Require evidence of denied unauthorized access, actual encrypted write, successful decrypt, integrity tamper rejection, receipt creation and rollback exercise. Verify key_id-to-effective-key binding by positive and negative cryptographic tests.

## Remaining blockers
H01: CI installation has not been demonstrated.
H02: key_id-to-effective-key cryptographic proof not demonstrated.
H03: CI logs, full tests, job outcomes not yet available.
H05: remote staging and rollback not executed; resource isolation not independently verified.

No merge to main. No production deployment. No real case data. No certification.
