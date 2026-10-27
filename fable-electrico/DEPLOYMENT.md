# Deployment gate — NOT YET APPROVED

1. Create an entirely new Cloudflare D1 database named fable-electrico-db. Never reuse RAZONA's database ID.
2. Add its ID as a new [[d1_databases]] binding ELECTRICO_DB in this subproject's wrangler.toml, migrations_dir="migrations".
3. Run `npx wrangler d1 migrations apply fable-electrico-db --remote` from fable-electrico/ after verifying account and database.
4. Set a unique secret `npx wrangler secret put ELECTRICO_API_TOKEN` for this Worker only; configure Cloudflare Access independently before real intake.
5. Keep ELECTRICO_ALLOW_CASES unset (all intake blocked) until synthetic-only validation; optionally set it to synthetic-only in a non-production environment.
6. Run `npm run check && npm test`, then integration tests against an independent synthetic database. Confirm negative access to all RAZONA resources.
7. Deployment requires manual authorization. Do not merge or deploy solely because unit tests pass.

No real case intake is implemented. No LLM call or shared memory is enabled.
