import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const config = readFileSync(new URL('wrangler.toml',root),'utf8');
const source = readFileSync(new URL('src/index.ts',root),'utf8');
test('distinct worker and no RAZONA resource identifiers',()=>{
 assert.match(config,/name = "fable-electrico"/);
 for(const forbidden of ['fable-razona-db','fable-razona"','59bb1dfa554145a4b534d00517c57ae5','c82cd05c-febf-4106-aace-aa5e82a65533','FABLE_AUTH_KV','FABLE_DB']) assert.equal(config.includes(forbidden),false,forbidden);
});
test('fail closed without credential and cases disabled',()=>{
 assert.match(source,/!expected \|\| !token/);
 assert.match(source,/readyForCases:false/);
 assert.match(source,/status:501/);
});
