#!/usr/bin/env bash
# FABLE RAZONA production: guarded provisioning of scripts ONLY, never public routes.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
CONFIG="wrangler.production.toml"
MODE="${1:-}"
case "$MODE" in --plan|--execute) ;; *) echo "Usage: bash scripts/provision-prod-workers-no-routes.sh --plan|--execute" >&2; exit 2;; esac
node --input-type=module <<'NODE'
import fs from 'node:fs';
import assert from 'node:assert/strict';
const s=fs.readFileSync('wrangler.production.toml','utf8');
const sections=s.split(/(?=^\[env\.(?:d06_bridge|d07_storage)\]$)/m);
assert.equal(sections.length,3,'Expected exactly two named environments');
for(const [i,part] of sections.entries()){
  // Only the frontend can use workers.dev. Private D06/D07 stay unexposed.
  assert.match(part,i === 0 ? /^workers_dev\s*=\s*true\s*$/m : /^workers_dev\s*=\s*false\s*$/m);
  assert.match(part,/^preview_urls\s*=\s*false\s*$/m);
  assert.doesNotMatch(part,/^\s*(routes?|custom_domain|route)\s*=/m);
  assert.doesNotMatch(part,/^\s*triggers\s*=/m);
}
for(const [label,pattern] of Object.entries({
  prod:/^name\s*=\s*"fable-razona-prod"\s*$/m,
  bridge:/^name\s*=\s*"fable-razona-d06-prod"\s*$/m,
  storage:/^name\s*=\s*"fable-razona-d07-prod"\s*$/m,
  no_cases:/READY_FOR_CASES\s*=\s*"false"/,
  prod_synthetic_drive:/D07_DRIVE_POLICY\s*=\s*"PRODUCTION_SYNTHETIC_DRIVE_V1"/,
  no_synthetic_http:/ENABLE_SYNTHETIC_TESTS\s*=\s*"false"/,
  database:/database_id\s*=\s*"3c85254a-9c3e-4916-b026-a3ed065fc423"/,
  kv:/id\s*=\s*"93237581603641f889cc3521884dfb4a"/
})) assert.match(s,pattern,label);
console.log('PASS configuration guard: frontend workers.dev enabled; private D06/D07; production synthetic Drive selected; D1 synthetic and real cases disabled');
NODE
# In execute mode verify credentials before costly tests/dry-runs.
# GitHub Actions maps secrets.CLOUDFLARE_PROD_API_TOKEN from environment: production.
if [[ "$MODE" == "--execute" ]]; then
  [[ "${FABLE_PROD_APPROVAL:-}" == "CREATE_THREE_WORKERS_WITHOUT_ROUTES_ONLY" ]] || { echo 'ERROR: Missing explicit deployment approval' >&2; exit 3; }
  [[ -n "${CLOUDFLARE_API_TOKEN:-}" ]] || { echo 'ERROR: CLOUDFLARE_API_TOKEN is empty. Check GitHub Actions environment production secret CLOUDFLARE_PROD_API_TOKEN and its access rules. Never print the token.' >&2; exit 3; }
  [[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ]] || { echo 'ERROR: CLOUDFLARE_ACCOUNT_ID is empty' >&2; exit 3; }
  [[ "${CLOUDFLARE_ACCOUNT_ID}" == "3543787b81dd7a1931a127706f3b1848" ]] || { echo 'ERROR: Cloudflare account mismatch' >&2; exit 3; }
fi
npm run check
npm test
npx wrangler deploy --dry-run --config "$CONFIG" --env d06_bridge
npx wrangler deploy --dry-run --config "$CONFIG" --env d07_storage
npx wrangler deploy --dry-run --config "$CONFIG" --env=""
if [[ "$MODE" == "--plan" ]]; then
  echo "PLAN PASS; no remote provisioning performed."
  exit 0
fi
[[ "${FABLE_PROD_APPROVAL:-}" == "CREATE_THREE_WORKERS_WITHOUT_ROUTES_ONLY" ]] || { echo 'Explicit approval not supplied'; exit 3; }
[[ -n "${CLOUDFLARE_API_TOKEN:-}" && -n "${CLOUDFLARE_ACCOUNT_ID:-}" ]] || { echo 'Missing dedicated production Cloudflare credentials'; exit 3; }
[[ "${CLOUDFLARE_ACCOUNT_ID}" == "3543787b81dd7a1931a127706f3b1848" ]] || { echo 'Cloudflare account mismatch'; exit 3; }
# Deliberately no D1 migrations, secret put, DNS, routes or public health probes.
npx wrangler deploy --config "$CONFIG" --env d06_bridge
npx wrangler deploy --config "$CONFIG" --env d07_storage
npx wrangler deploy --config "$CONFIG" --env=""
echo 'PROVISIONING COMMANDS FINISHED. Verify frontend workers.dev is protected by Access; D06/D07 must have no public URLs.'
