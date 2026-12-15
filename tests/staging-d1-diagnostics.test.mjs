import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {diagnoseStagingD1} from '../scripts/diagnose-staging-d1.js';
import {STAGING_DB} from '../scripts/cloudflare-staging-client.js';

test('D1 schema diagnostic reads only metadata and fails closed with a fixed missing trigger',async()=>{
 let reads=0;
 const report=await diagnoseStagingD1({assertStaging:async()=>{},rows:async(id,sql)=>{
  assert.equal(id,STAGING_DB);assert.equal(sql,"SELECT name FROM sqlite_master WHERE type='trigger' ORDER BY name");reads++;return [];
 }});
 assert.equal(reads,1);assert.equal(report.status,'FAIL');
 assert.equal(report.missing_trigger,'trg_operations_validate');
 assert.equal(report.PROMOTE,false);assert.equal(report.readyForCases,false);assert.equal(report.deploy,'SKIPPED');
});
test('D1 diagnostic never reflects provider errors or continues after identity failure',async()=>{
 const report=await diagnoseStagingD1({assertStaging:async()=>{throw Error('synthetic-private-provider-body');},
  rows:()=>assert.fail('No reads before staging identity verification')});
 assert.equal(report.error,'D1_IDENTITY_CHECK_FAILED');
 assert.ok(!JSON.stringify(report).includes('synthetic-private'));
});
test('complete schema passes using metadata only and never emits case rows',async()=>{
 const sql=(await Promise.all((await readdir('migrations')).filter(n=>n.endsWith('.sql')).map(n=>readFile('migrations/'+n,'utf8')))).join('\n');
 const triggers=[...sql.matchAll(/CREATE TRIGGER(?: IF NOT EXISTS)? (trg_\w+)/g)].map(m=>({name:m[1]}));
 const queries=[];
 const report=await diagnoseStagingD1({assertStaging:async()=>{},rows:async(id,query)=>{
  assert.equal(id,STAGING_DB);queries.push(query);
  if(query.includes('sqlite_master'))return triggers;
  if(query==='PRAGMA table_info(synthetic_operations)')return [{name:'operation_id',pk:1}];
  if(query.startsWith('PRAGMA foreign_key_list('))return [{table:'cases',from:'case_id',to:'case_id'}];
  assert.equal(query,'PRAGMA foreign_key_check');return [];
 }});
 assert.equal(report.status,'PASS');assert.equal(report.trigger_count,12);assert.equal(queries.length,6);
 assert.ok(queries.every(q=>q.startsWith('PRAGMA ')||q.includes('sqlite_master')));
});
test('D1 schema mode excludes every other workflow job and exposes only the Cloudflare credential',async()=>{
 const workflow=await readFile('.github/workflows/staging-deploy.yml','utf8');
 for(const condition of workflow.split('\n').filter(l=>l.startsWith('    if:'))){
  if(condition.includes('&& inputs.d1_repair_only'))continue;
  if(condition.includes('&& inputs.d1_schema_only'))continue;
  assert.ok(condition.includes('!inputs.d1_schema_only'));
 }
 const job=workflow.split('  d1_schema:\n')[1].split('  diagnose:\n')[0];
 assert.deepEqual([...job.matchAll(/secrets\.([A-Z_]+)/g)].map(m=>m[1]),['CLOUDFLARE_API_TOKEN']);
 assert.ok(job.includes('= D1_SCHEMA_ONLY'));assert.ok(!job.includes('wrangler'));
});
