import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

// Bundle the real TypeScript gateway into an in-memory ESM module.
// No Cloudflare or Google network requests are made by these denial tests.
const result=await build({entryPoints:['src/d07-drive-gateway.ts'],bundle:true,platform:'node',
 format:'esm',target:'es2022',write:false,logLevel:'silent'});
const {handleD07Drive}=await import('data:text/javascript;base64,'+
 Buffer.from(result.outputFiles[0].contents).toString('base64'));
const origin='https://fable-razona-prod.aldofloresp.workers.dev';
const request=()=>new Request(origin+'/api/d07/memory?case_id=FABLE-TEST-PROD-2026&state_id=FABLE-TEST-STATE-2026');
const base=()=>({
 D07_STORAGE_KIND:'GOOGLE_DRIVE',D07_DRIVE_POLICY:'PRODUCTION_SYNTHETIC_DRIVE_V1',
 GOOGLE_OAUTH_ORIGIN:origin,D07_GOOGLE_ACCESS_SUB:'new-prod-sub-0001',
 GOOGLE_CLIENT_ID:'synthetic-client',GOOGLE_CLIENT_SECRET:'synthetic-secret',
 D07_PROD_SYNTHETIC_DOC_ID:'NEW_PROD_DOC_ID',
 D07_PROD_SYNTHETIC_ACCESS_SUB:'new-prod-sub-0001',
 D07_PROD_SYNTHETIC_CASE_ACL:JSON.stringify([{
  case_id:'FABLE-TEST-PROD-2026',state_id:'FABLE-TEST-STATE-2026',storage_kind:'GOOGLE_DRIVE',
  file_id:'NEW_PROD_DOC_ID',tab_id:'t.0',principals:['new-prod-sub-0001']
 }]),
 D07_PROD_SYNTHETIC_RECEIPT_KEY:'x'.repeat(40),
 D07_PROD_SYNTHETIC_ENCRYPTION_KEY:'33'.repeat(32),
 D07_STAGING_DOC_ID:'STAGING_DOC_ID',
 FABLE_AUTH_KV:{get:()=>null,put:()=>null,delete:()=>null}
});
test('missing private production fixture secrets fail closed without network',async()=>{
 const res=await handleD07Drive(request(),{...base(),D07_PROD_SYNTHETIC_DOC_ID:undefined},'new-prod-sub-0001');
 assert.equal(res.status,503);assert.equal((await res.json()).error,'DRIVE_SETUP_REQUIRED');
});
test('production Doc must differ from staging Doc',async()=>{
 const env=base();env.D07_STAGING_DOC_ID=env.D07_PROD_SYNTHETIC_DOC_ID;
 const res=await handleD07Drive(request(),env,'new-prod-sub-0001');
 assert.equal(res.status,503);
});
test('same authenticated Access principal as staging is allowed up to Drive validation',async()=>{
 const env=base(); // No staging principal secret is required.
 const res=await handleD07Drive(request(),env,'new-prod-sub-0001');
 // Missing real OAuth/Google transport still fails; it must not fail the policy setup gate.
 assert.notEqual((await res.json()).error,'DRIVE_SETUP_REQUIRED');
});
test('staging Doc comparator is optional when production Doc and exclusive ACL are configured',async()=>{
 const env=base(); delete env.D07_STAGING_DOC_ID;
 const res=await handleD07Drive(request(),env,'new-prod-sub-0001');
 assert.notEqual((await res.json()).error,'DRIVE_SETUP_REQUIRED');
});
test('staging Origin cannot be accepted for production policy',async()=>{
 const env=base();env.GOOGLE_OAUTH_ORIGIN='https://fable-razona-staging.aldofloresp.workers.dev';
 const res=await handleD07Drive(request(),env,'new-prod-sub-0001');
 assert.equal(res.status,503);
});
test('non production synthetic namespace is rejected before Google access',async()=>{
 const env=base();
 const res=await handleD07Drive(new Request(origin+'/api/d07/memory?case_id=TEST-OLD&state_id=TEST-OLD'),env,'new-prod-sub-0001');
 assert.equal(res.status,403);
 assert.equal((await res.json()).denial_gate,'TEST_REFERENCE');
});
test('mismatched private ACL Doc identity fails closed',async()=>{
 const env=base();env.D07_PROD_SYNTHETIC_DOC_ID='OTHER_PROD_DOC';
 const res=await handleD07Drive(request(),env,'new-prod-sub-0001');
 assert.equal(res.status,403);
 assert.equal((await res.json()).denial_gate,'ACL_FILE');
});

test('production policy refuses older TEST-PROD namespace',async()=>{
 const env=base();
 const res=await handleD07Drive(new Request(origin+'/api/d07/memory?case_id=TEST-PROD-FASE7-PILOT01&state_id=TEST-PROD-FASE7-STATE01'),env,'new-prod-sub-0001');
 assert.equal(res.status,403);
 assert.equal((await res.json()).denial_gate,'TEST_REFERENCE');
});
