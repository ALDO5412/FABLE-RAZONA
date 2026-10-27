import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const config=readFileSync(new URL('wrangler.toml',root),'utf8');
const src=readFileSync(new URL('src/index.ts',root),'utf8');
const migration=readFileSync(new URL('migrations/0001_init.sql',root),'utf8');
test('separate worker with no RAZONA resource identifiers',()=>{
 assert.match(config,/name = "fable-electrico"/);
 for(const bad of ['fable-razona-db','59bb1dfa554145a4b534d00517c57ae5','c82cd05c-febf-4106-aace-aa5e82a65533','FABLE_AUTH_KV','FABLE_DB']) assert.equal(config.includes(bad),false);
});
test('storage and tenant restrictions',()=>{
 assert.match(src,/isolated_storage_not_configured/);
 assert.match(src,/synthetic_cases_only/);
 assert.match(src,/tenant='fable-electrico'/);
 assert.match(migration,/CHECK \(tenant = 'fable-electrico'\)/);
 assert.match(migration,/CHECK \(synthetic = 1\)/);
});
test('authentication fail-closed and real intake disabled',()=>{
 assert.match(src,/!expected \|\| !token/);
 assert.match(src,/ELECTRICO_ALLOW_CASES!=="synthetic-only"/);
 assert.match(src,/readyForCases:false/);
});
