#!/usr/bin/env bash
set -euo pipefail
# Never print values or matching source lines into CI logs.
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
git grep -i -E -n '(api_key|secret|password|token|private_key)' -- . > "$tmp" || status=$?
if [[ "${status:-0}" -gt 1 ]]; then echo 'GREP_ERROR'; exit 2; fi
count="$(wc -l < "$tmp" | tr -d ' ')"
printf 'SECRET_NAME_MATCHES=%s (variable names, docs and test fixtures may be false positives)\n' "$count"
# Block only unmistakable inline private-key PEM or common live token patterns.
# Never echo the matched line.
if git grep -q -E -- '-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----' -- .; then
  echo 'FAIL: inline private key marker present'; exit 1
fi
if git grep -q -E -- '(ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{60,}|sk-proj-[A-Za-z0-9_-]{20,})' -- .; then
  echo 'FAIL: likely credential literal present'; exit 1
fi
echo 'PASS: no high-confidence literal patterns in tracked working tree; manual false-positive review and Git history scanning remain outstanding.'
