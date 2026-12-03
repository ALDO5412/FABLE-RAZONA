# Read-only staging preflight

Two staging authentication modes are now supported: GOOGLE_AUTH_MODE=oauth_user
(default, unchanged) or service_account (explicit). Service Account configuration,
fixture sharing, exact secret/variable names, and remaining setup are documented
in STAGING_SERVICE_ACCOUNT_MIGRATION.md. Access and signed Python gates remain
mandatory. This changes only PREFLIGHT_ONLY, not Worker storage or deployment.

The Access/Python incident is resolved for the standalone probe: run 40738402875,
attempt 7, commit 55741a701fd35df4b5ec2666d1a2bf8b25fbb4a5, observed
2026-10-28T19:06:52.004Z reports Access PASS and signed Python d06-2 PASS.
Render deployment dep-dbh4f4afngtc73fca770 applied the saved variables to the same
commit. This does not certify the Worker binding, Google grant or Drive E2E.

Use Staging Deploy on integration/staging-deploy with:
- preflight_only=true
- diagnostics_only=false
- maintenance=PREFLIGHT_ONLY
- bootstrap_drive_vault=false
- rotate_receipt_key=false
- run_d1=false
- run_recovery=false

The preflight job receives only Access/Python and Google credentials. It validates
the human JWT with at least 20 minutes remaining, signed Python context, and
refreshes the Google grant to check the owner's verified identity and narrow
scopes. It never prepares a Doc, writes KV/Drive/D1, injects Worker secrets or
deploys. The deploy job explicitly excludes preflight_only. When both read-only
flags are true, only the Access/Python diagnostic runs.

The sanitized staging-preflight.json preserves run/commit identity and fixed error
codes, never credential values or provider exception text. A PASS still leaves
worker_service_binding and drive_e2e NOT_TESTED, readyForCases=false.

Before a subsequent integration run, require actual staging writer/client pause,
a valid Google grant, a fresh human JWT, and the remaining controls in
docs/RESUME_CHECKLIST.md. Do not mark integration or production certified from
this preflight.
