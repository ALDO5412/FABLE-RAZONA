import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../.test-build/d07-worker.js';
const origin='https://fable-razona-staging.aldofloresp.workers.dev';
test('staging gateway is disabled by default and preserves the previous health route',async()=>{
 const forbidden = {fetch(){throw Error('must not dispatch');}};
 const r=await worker.fetch(new Request(origin+'/healthz'),{MEMORY_V2_CANONICAL_TEST:forbidden});
 assert.equal(r.status,200);
 const mem=await worker.fetch(new Request(origin+'/v2/memory'),{D06_STAGING_GATEWAY_ENABLED:'false',MEMORY_V2_CANONICAL_TEST:forbidden});
 assert.equal(mem.status,401);
});
test('named private binding receives the signed assertion, not credentials',async()=>{
 let calls=0;
 const env={D06_STAGING_GATEWAY_ENABLED:'true',MEMORY_V2_CANONICAL_TEST:{fetch(req){calls++;assert.equal(req.headers.get('cf-access-jwt-assertion'),'fixture');assert.equal(req.headers.has('cf-access-client-id'),false);assert.equal(req.headers.has('cf-access-client-secret'),false);assert.equal(req.headers.has('cookie'),false);assert.equal(req.headers.has('authorization'),false);return new Response(null,{status:204});}}};
 const r=await worker.fetch(new Request(origin+'/v2/memory',{headers:{'cf-access-jwt-assertion':'fixture','cf-access-client-id':'fixture-only','cf-access-client-secret':'fixture-only'}}),env);
 assert.equal(r.status,204);
 assert.equal((await worker.fetch(new Request(origin+'/v2/memory',{headers:{'cf-access-jwt-assertion':'fixture',cookie:'fixture-only',authorization:'fixture-only'}}),env)).status,204);
 assert.equal((await worker.fetch(new Request('https://different.test/v2/memory',{headers:{'cf-access-jwt-assertion':'fixture'}}),env)).status,401);
 assert.equal(calls,2);
});
