# FABLE RAZONA — VERIFICATION (2026-11-04)

**Scope:** branch `remediation/cloudflare-and-validation`, PR #33. **Status: PENDING / NOT READY FOR PRODUCTION.** `READY_FOR_CASES=false` must remain unchanged.

## Evidence standard
Use [V] only for inspected source or an executed check with attached results; [ND] for anything not executed. Source inspection is **not** proof of runtime success. Record execution date, operator, commit SHA, command, exit code and sanitized log link. Never paste credentials, tokens, personal data or case files.

## 1. Cloudflare Access
### Offline source checks
- [x] [V] Frontend requires an Access JWT in `src/index.ts`; `jose.jwtVerify` verifies signature against Access JWKs, issuer, audience, expiry and RS256.
- [x] [V] Production Wrangler declares `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`; D06/D07 `workers_dev=false`, `preview_urls=false`.
- [ ] [ND] Zero Trust application covers the entire frontend hostname and all paths (including `/healthz`).
- [ ] [ND] No bypass or unrestricted service token policy.
- [ ] [ND] Anonymous user blocked by edge.
- [ ] [ND] Authorized user permitted and unauthorized user denied.

**Important:** `/healthz` in `src/index.ts` returns a public liveness response if Cloudflare Access does not intercept it. The Access policy must cover this path; do not infer edge coverage from JWT verification on other endpoints.

**Access application ID / hostname:** Pending  
**Policy and identity allowlist:** Pending  
**Anonymous / authorized / unauthorized HTTP results:** Pending  
**Evidence:** Pending  
**Owner/date:** Pending

## 2. Git ↔ deployed configuration
Offline command: `node scripts/verify-production-contract.mjs`. A `PASS_OFFLINE_ONLY` result never certifies deployed SHA or Access. Check the actual deployment metadata in Cloudflare, not only `wrangler.production.toml`.

| Item | Source of truth / expected | Deployed observed | Match | Evidence |
|---|---|---|---|---|
| Frontend commit and Worker version | Git SHA of approved revision; `fable-razona-prod` | Pending | Pending | Pending |
| D06 commit/version | `fable-razona-d06-prod` private Worker | Pending | Pending | Pending |
| D07 commit/version | `fable-razona-d07-prod` private Worker | Pending | Pending | Pending |
| D1 | `FABLE_DB`, `fable-razona-prod-db` | Pending | Pending | Pending |
| KV | `FABLE_AUTH_KV` | Pending | Pending | Pending |
| Services | `D06_VERIFIER`, `D07_STORAGE` | Pending | Pending | Pending |
| Access | `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | Pending | Pending | Pending |
| Origin / routes | `GOOGLE_OAUTH_ORIGIN`; frontend workers.dev only; private backends | Pending | Pending | Pending |
| Flags | `READY_FOR_CASES=false`, `ENABLE_SYNTHETIC_TESTS=false` | Pending | Pending | Pending |
| Secret names/existence (never values) | `D06_BRIDGE_TOKEN`, `PYTHON_VERIFIER_TOKEN`, `D07_STORAGE_TOKEN` where applicable; Google OAuth and D07 synthetic secrets | Pending | Pending | Pending |

**Owner/date:** Pending

## 3. Synthetic E2E — administrative flows and memories
### Local non-network checks
```bash
npm ci
npm run check
npm test
node --test tests/memory-contract.test.mjs
node --test tests/production-contract.test.mjs
node scripts/verify-production-contract.mjs
node scripts/run-e2e-automated.js --plan
```
No commands above were executed as part of this documentation change; record actual results before checking them off.

### Required remote matrix — only after explicit authorization
| Scenario | Expected | Result / evidence |
|---|---|---|
| Unauthenticated memory request | 401 / Access interception, no content | Pending |
| Authorized synthetic case + state GET | Only ACL-bound content returned | Pending |
| Initial synthetic POST, then GET | Exact content readback; valid receipt/HMAC | Pending |
| Re-read after Worker restart | Same native revision/content | Pending |
| Wrong case or state | 403 without leakage | Pending |
| Wrong principal | Denied before storage | Pending |
| Missing required POST field / oversize content | 400, no provider write | Pending |
| Stale native or logical revision | Conflict, no overwrite | Pending |
| Repeat operation ID | Idempotent or explicit conflict, never duplicate write | Pending |
| Expired OAuth / unavailable provider | Safe error, no credentials leaked | Pending |
| `GET /api/cases` | Empty list under current guard; no real case created | Pending |
| `GET /api/memory` | Read-only project configuration | Pending |
| `POST /api/analyze` | Not enabled; no case mutation | Pending |

**Actual pass/total:** __ / __  
**Run link / sanitized logs:** Pending  
**Owner/date:** Pending

## 4. Security signoff
- [ ] Secret scanning and manual hardcoded-credential review completed
- [ ] Security headers checked at edge and application
- [ ] Dependencies scanned; no unresolved critical vulnerabilities
- [ ] CodeQL/CI and branch protection reviewed
- [ ] D06 replay protection, D07 ACL, revision checks and HMAC validated
- [ ] Google Docs at-rest confidentiality requirement addressed (application-level encryption **not certified**)
- [ ] `READY_FOR_CASES=false` confirmed both in Git and deployed environment
- [ ] Human approval recorded before merge, deployment or real-case activation

**Evidence / owner / date:** Pending

## Outcome
**Overall verification status: PENDING**  
**Ready for production? NO**  
**Last documentation update: 2026-11-04**  
**Deployment, merge and real case use: NOT AUTHORIZED by this document.**
