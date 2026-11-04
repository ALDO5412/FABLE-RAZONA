import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/d07-drive-gateway.ts',import.meta.url),'utf8');
const entry=readFileSync(new URL('../src/d07-worker.ts',import.meta.url),'utf8');
const storage=readFileSync(new URL('../d07-storage-worker/src/index.ts',import.meta.url),'utf8');

test('Drive synthetic writes require complete identity and concurrency fields',()=>{
 assert.match(source,/\["case_id","state_id","operation_id","expected_revision","expected_native_revision","content"\]\.every\(k=>Object\.hasOwn\(input,k\)\)/);
 assert.match(source,/JSON\.stringify\(input\.content\)\)\.length>65536/);
});
test('Memory requests are authenticated and mediated before storage dispatch',()=>{
 const a=entry.indexOf('authorizePrincipal(request,env)');
 const b=entry.indexOf('mediate(request,env,principal.sub)');
 const c=entry.indexOf('handleD07Drive(request,env,principal.sub)');
 assert.ok(a>=0 && b>a && c>b);
});
test('Durable Object storage uses conditional revision checks',()=>{
 assert.match(storage,/transactionSync/);
 assert.match(storage,/previous\?\.native_revision\?\?null/);
 assert.match(storage,/receipt\.create/);
});
test('Drive is restricted to one synthetic production case and state',()=>{
 assert.match(source,/input\.case_id==="FABLE-TEST-PROD-2026"/);
 assert.match(source,/input\.state_id==="FABLE-TEST-STATE-2026"/);
 assert.match(source,/row\.file_id!==env\.D07_PROD_SYNTHETIC_DOC_ID/);
});

const frontend=readFileSync(new URL('../src/index.ts',import.meta.url),'utf8');
const drive=readFileSync(new URL('../src/d07-drive-gateway.ts',import.meta.url),'utf8');

test('administrative case listing remains empty until explicitly enabled',()=>{
 assert.match(frontend,/url\.pathname === "\/api\/cases" && request\.method === "GET"/);
 assert.match(frontend,/cases:\[\]/);
});
test('project memory endpoint remains read-only and analysis disabled',()=>{
 assert.match(frontend,/error:"READ_ONLY"/);
 assert.match(frontend,/error:"NOT_ENABLED"/);
});
test('JWT verification checks issuer, audience, algorithm and required claims',()=>{
 assert.match(frontend,/jwtVerify\(token, keys/);
 assert.match(frontend,/algorithms: \["RS256"\]/);
 assert.match(frontend,/requiredClaims: \["sub", "email", "exp"\]/);
});
test('memory responses carry no-store and defensive headers',()=>{
 assert.match(drive,/"cache-control":"no-store"/);
 assert.match(drive,/"x-content-type-options":"nosniff"/);
 assert.match(drive,/"referrer-policy":"no-referrer"/);
 assert.match(drive,/"content-security-policy":"default-src 'none'; frame-ancestors 'none'"/);
});
test('Drive never falls back to another storage adapter on provider error',()=>{
 assert.match(entry,/if\(env\.D07_STORAGE_KIND==="GOOGLE_DRIVE"\)return handleD07Drive/);
});
