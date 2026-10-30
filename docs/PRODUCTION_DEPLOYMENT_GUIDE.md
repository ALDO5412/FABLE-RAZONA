# FABLE RAZONA — Production deployment guide

Base: commit `a4e9b8ae9e9e89b74cd52a9818edb187d6b49092`  
Scope: production infrastructure preparation only. Do not reuse staging IDs or secrets.

## 0. Preconditions

- Work on branch `feature/production-ready`.
- Install Node.js 20+ and run `npm ci && npm test && npm run check`.
- Authenticate Wrangler: `npx wrangler login`.
- Replace every `REPLACE_*` marker in `wrangler.production.toml` before deploying.
- The current D1 schema accepts only `synthetic` and `disabled` cases. Do not load real case data until the production schema and legal controls are separately approved.

## 1. Create the production D1 database

Dashboard path: **Cloudflare Dashboard → Storage & Databases → D1 SQL Database → Create**.

Name: `fable-razona-prod-db`

CLI alternative:

```bash
npx wrangler d1 create fable-razona-prod-db
```

Copy the returned `database_id` into both `database_id` fields in `wrangler.production.toml`. Both `FABLE_DB` and `D06_NONCES` intentionally use the same isolated production database.

## 2. Create the production KV namespace

Dashboard path: **Cloudflare Dashboard → Storage & Databases → KV → Create namespace**.

Name: `fable-razona-prod-auth`

CLI alternative:

```bash
npx wrangler kv namespace create FABLE_AUTH_KV
```

Copy the returned namespace ID into `REPLACE_WITH_PRODUCTION_KV_NAMESPACE_ID`.

## 3. Generate and store the encryption key

Generate one random 32-byte key and print its base64 and hexadecimal representations:

```bash
node -e "const {randomBytes}=require('node:crypto');const b=randomBytes(32);console.log('BASE64='+b.toString('base64'));console.log('HEX='+b.toString('hex'))"
```

Important compatibility note: `src/at-rest.js` at commit `a4e9b8a` accepts **64 hexadecimal characters**, not base64. The two values above represent the same 32 random bytes. Store:

- GitHub secret `ENCRYPTION_MASTER_KEY_B64`: the `BASE64` value, for controlled custody/reference.
- GitHub environment secret `ENCRYPTION_MASTER_KEY`: the `HEX` value used by the current Worker runtime.
- Cloudflare Worker secret `ENCRYPTION_MASTER_KEY`: the same `HEX` value.

Never paste either value into TOML, logs, issues, commits or workflow output.

```bash
npx wrangler secret put ENCRYPTION_MASTER_KEY --config wrangler.production.toml
```

Also configure the existing production-only secrets (`D07_CASE_ACL`, `D07_RECEIPT_KEY`, Google OAuth credentials, D06 keys/tokens and Cloudflare Access values) on the Worker that consumes each one. Do not copy staging secrets unless the security design explicitly requires the same credential.

## 4. Apply D1 migrations and optionally migrate reviewed legacy data

Schema only:

```bash
ENCRYPTION_MASTER_KEY='<64-hex-runtime-key>' node scripts/migrate-production.js
```

Optional reviewed legacy import:

```bash
ENCRYPTION_MASTER_KEY='<64-hex-runtime-key>' node scripts/migrate-production.js --legacy-json ./private/legacy-export.json
```

The JSON must contain `cases[]` and `case_states[]`. The importer encrypts `payload_json`, actor identity and receipt using the same AES-256-GCM envelope and additional authenticated data as `src/at-rest.js`. It rejects unsafe schemas, unsupported statuses, files over 16 MiB and historical state versions other than `1`; it never silently flattens history. Keep exports outside Git and securely erase them after verified migration according to the retention policy.

## 5. Configure Cloudflare Access and the custom domain

1. Add `fable-razona.cl` to the correct Cloudflare account and update the registrar nameservers if Cloudflare requests it.
2. In **Zero Trust → Access → Applications**, create a production self-hosted application for `fable-razona.cl`.
3. Copy the production Access audience (`AUD`) and team domain into `ACCESS_AUD` and `ACCESS_TEAM_DOMAIN` in `wrangler.production.toml`.
4. In **Workers & Pages → fable-razona-prod → Settings → Domains & Routes**, add the custom domain `fable-razona.cl`.
5. Configure Google OAuth's authorized origin and redirect URI for the exact HTTPS production hostname. `GOOGLE_OAUTH_ORIGIN` is already set to `https://fable-razona.cl`.
6. Wait for DNS and TLS status to become active before testing.

## 6. First production deployment

Deploy private dependencies first, then the frontal Worker:

```bash
npm ci
npm test
npm run check
npx wrangler deploy --config wrangler.production.toml --env d06_bridge
npx wrangler deploy --config wrangler.production.toml --env d07_storage
npx wrangler deploy --config wrangler.production.toml
```

Do not enable synthetic tests in production. Keep `ENABLE_SYNTHETIC_TESTS = "false"`.

## 7. Verification and rollback gate

1. Confirm all three Workers exist with the `-prod` names.
2. Verify D1 and KV bindings point only to production resources.
3. Verify unauthenticated requests are rejected and no secret appears in logs.
4. Perform a read-only health check through Cloudflare Access.
5. Verify one controlled encrypted write/readback only after the production schema is approved.
6. If any check fails, stop; do not point DNS to the Worker and do not promote real cases.

The first deployment prepares infrastructure; it does not by itself authorize production case processing.
