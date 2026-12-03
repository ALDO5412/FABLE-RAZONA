import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {DOC_ID,CASE,STATE,checkInitialDocument,checkReceipt,verifyReceiptHmac,execute,syntheticPlan} from '../scripts/run-e2e-automated.js';

const doc=(text=JSON.stringify({schema_version:2,case_id:CASE,state_id:STATE,
 logical_revision:0,created_at:'2026-11-03T12:00:00Z',
 updated_at:'2026-11-03T12:00:00Z',content:{},operations:[]})+'\n')=>({
 documentId:DOC_ID,revisionId:'native-revision-123',
 tabs:[{tabProperties:{tabId:'t.0'},documentTab:{body:{content:[
 {sectionBreak:{},startIndex:0,endIndex:1},
 {paragraph:{elements:[{textRun:{content:text}}]}}
 ]}}}]
});
test('extracts actual native revision only for exact initial single-tab TEST-PROD document',()=>{
 assert.equal(checkInitialDocument(doc()).revisionId,'native-revision-123');
 assert.throws(()=>checkInitialDocument({...doc(),documentId:'OTHER_DOC'}),/DOC_ID/);
 assert.throws(()=>checkInitialDocument(doc('{}\n')),/DOC_NOT_FRESH/);
 assert.throws(()=>checkInitialDocument({...doc(),tabs:[...doc().tabs,...doc().tabs]}),/DOC_ID/);
});
test('receipt HMAC independently checked using exactly JSON.stringify(payload)',()=>{
 const key='k'.repeat(64);
 const payload={case_id:CASE,state_id:STATE,operation_id:'TEST-PROD-FASE7-OPERATION01',
  storage_kind:'GOOGLE_DRIVE',status:'PASS_READBACK',schema_version:2,
  content_sha256:'a'.repeat(64),snapshot_sha256:'b'.repeat(64)};
 const signature=createHmac('sha256',Buffer.from(key,'utf8')).update(JSON.stringify(payload)).digest('hex');
 const receipt={payload,signature};
 assert.equal(checkReceipt(receipt,{marker:'Prueba de producción FASE 7'}),payload);
 assert.equal(verifyReceiptHmac(receipt,key),true);
 assert.throws(()=>verifyReceiptHmac({payload:{...payload,content_sha256:'c'.repeat(64)},signature},key),/MISMATCH/);
});
test('without approval, never attempts network or signs a request',async()=>{
 await assert.rejects(execute({}),/EXPLICIT_SYNTHETIC_APPROVAL_REQUIRED/);
});

test('P1 E2E --plan is offline, machine-readable and refuses production certification',()=>{
 const result=spawnSync(process.execPath,['scripts/run-e2e-automated.js','--plan'],{
  encoding:'utf8',env:{PATH:process.env.PATH,NODE_ENV:'test'},timeout:10000
 });
 assert.equal(result.status,0,result.stderr);
 const plan=JSON.parse(result.stdout);
 assert.deepEqual(plan,{...syntheticPlan()});
 assert.equal(plan.status,'PLAN_ONLY');
 assert.equal(plan.network_calls,0);
 assert.equal(plan.write_operations,0);
 assert.equal(plan.deployments,0);
 assert.equal(plan.ready_for_cases,false);
 assert.equal(plan.execution_authorized,false);
 assert.ok(plan.blockers.some(x=>x.includes('plaintext JSON')));
 for(const name of ['ingress','acl','google_drive','d1','durable_objects','kv','receipt_trace','output'])
  assert.equal(typeof plan.synthetic_coverage[name],'string');
});
