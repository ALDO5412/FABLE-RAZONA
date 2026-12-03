# Staging authentication incident — 2026-10-30

Status: BLOCKED / READ_ONLY. This document is an investigation and recovery checklist, **not** proof of recovery.

## Evidence
- Run 40569689544, attempt 7 (2026-10-27): local check, tests and three Wrangler dry-runs passed; remote preflight failed with `GOOGLE_REFRESH_HTTP_400_INVALID_GRANT`. Deployment and E2E steps were skipped.
- Run 40668968744, attempt 6 (2026-10-28): diagnostic failed at configuration with `DIAGNOSTIC_OPERATION_FAILED`; Access and Python were NOT_TESTED in this attempt. Earlier attempts reported `PYTHON_VERIFY_HTTP_401`, which must not be attributed to attempt 6.
- Workflow source: `.github/workflows/staging-deploy.yml`; diagnostic source: `scripts/diagnose-staging.js`.

## Recovery sequence (do not deploy)
1. Inspect GitHub Actions staging secret **presence and configuration** (never print secret values): `STAGING_ACCESS_JWT`, `D06_SIGNING_KEY`, `D06_TRANSPORT_TOKEN`, `PYTHON_VERIFIER_URL`. Ensure signing and transport keys are distinct 64-character lowercase hex strings and Python URL is HTTPS with path exactly `/verify`, without query, fragment, username or password.
2. Investigate why the configuration exception was reduced to `DIAGNOSTIC_OPERATION_FAILED`. Add sanitized diagnostic classification and regression tests in a separate reviewed change; do not log secret contents or endpoint credentials.
3. Run `workflow_dispatch` on `integration/staging-deploy` with `maintenance=DIAGNOSTICS_ONLY`, `diagnostics_only=true`, all deployment/repair flags false. Inspect the **latest attempt** artifact and require both Access and Python PASS.
4. Investigate Python HTTP 401 independently: compare verifier's expected signing/transport credentials, request signing and deployment environment. Rotate secrets only after an approved coordinated plan; never paste tokens into tickets or logs.
5. Resolve Google `invalid_grant` through a fresh authorized OAuth grant and correct client/redirect/scopes configuration. Store the new refresh token only in the GitHub Actions secret store. Do not write it to Drive or repository.
6. Run `maintenance=PREFLIGHT_ONLY`, `preflight_only=true`, other flags false; require Access, Python and Google PASS. This must not write storage or deploy.
7. Only after review of evidence, plan a separate approved STAGING_ONLY deploy and synthetic E2E. No production changes or real cases.

## Gates
- `readyForCases=false` until authenticated Python, Google grant, Worker bindings, Drive E2E, encryption and juridical approval are independently verified.
- Never run `D1_REPAIR_APPLY`, `bootstrap_drive_vault`, `rotate_receipt_key` or deploy from this checklist.
- Do not delete or rewrite master files, history, secrets, real case files, D1 or KV.

## Evidence links
- https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40569689544
- https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40668968744
