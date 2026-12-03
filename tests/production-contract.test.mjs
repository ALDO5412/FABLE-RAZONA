import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectContract} from '../scripts/verify-production-contract.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const fixture=()=>({toml:read('wrangler.production.toml'),
 workflow:read('.github/workflows/provision-prod-workers-no-routes.yml'),
 e2e:read('scripts/run-e2e-automated.js')});
test('production contract passes offline but never certifies remote state',()=>{
 const result=inspectContract(fixture());
 assert.equal(result.status,'PASS_OFFLINE_ONLY');
 assert.equal(result.remote_access,'NOT_TESTED');
 assert.equal(result.real_cases,'DISABLED');
});
test('fails closed when real cases enabled',()=>{
 const x=fixture();x.toml=x.toml.replace('READY_FOR_CASES = "false"','READY_FOR_CASES = "true"');
 assert.ok(inspectContract(x).failures.includes('REAL_CASES_DISABLED'));
});
test('rejects public D07 and unauthorized push trigger',()=>{
 const x=fixture();x.toml=x.toml.replace('[env.d07_storage]\nname = "fable-razona-d07-prod"\nmain = "d07-storage-worker/src/index.ts"\nworkers_dev = false',
 '[env.d07_storage]\nname = "fable-razona-d07-prod"\nmain = "d07-storage-worker/src/index.ts"\nworkers_dev = true');
 x.workflow+='\n  push:\n';
 const r=inspectContract(x);
 assert.ok(r.failures.includes('D07_PRIVATE'));
 assert.ok(r.failures.includes('NO_PUSH_TRIGGER'));
});
test('rejects mismatch between configured origin and frontend',()=>{
 const x=fixture();x.toml=x.toml.replace('GOOGLE_OAUTH_ORIGIN = "https://fable-razona-prod.aldofloresp.workers.dev"',
 'GOOGLE_OAUTH_ORIGIN = "https://wrong.example"');
 assert.ok(inspectContract(x).failures.includes('OAUTH_ORIGIN_MATCH'));
});
