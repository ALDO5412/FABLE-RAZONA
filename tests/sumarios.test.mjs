import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {getPlatformProxy} from 'wrangler';
import {FS_MODULES,SUMARIOS_STATE,canonicalSumario,validateTransition} from '../.test-build/memory-v2/sumarios.js';
import {save,load} from '../.test-build/memory-v2/service.js';
import {authorizedRequest} from '../.test-build/memory-v2/worker.js';
const record=(stage,designation='TEST-RE-0001')=>JSON.stringify({schema:'FABLE_SUMARIOS_V1',designation,stage});
test('FS taxonomy and both draft branches',()=>{
 assert.equal(FS_MODULES.length,15);assert.equal(new Set(FS_MODULES.map(x=>x.id)).size,15);
 for(const path of [['REGISTERED','INVESTIGATION','DRAFT_CHARGES','DEFENSE_REVIEW','DRAFT_REPORT','AWAITING_HUMAN'],['REGISTERED','INVESTIGATION','DRAFT_DISMISSAL','DRAFT_REPORT','AWAITING_HUMAN']]){
  let prev=null;for(const stage of path){const next=record(stage);validateTransition(prev,next);prev=next;}
 }
});
test('FS rejects skipped stages, designation changes, fabricated approval and extraneous data',()=>{
 assert.throws(()=>validateTransition(null,record('DRAFT_REPORT')));
 assert.throws(()=>validateTransition(record('REGISTERED'),record('INVESTIGATION','TEST-RE-0002')));
 assert.throws(()=>canonicalSumario(record('CLOSED')));
 assert.throws(()=>canonicalSumario(record('APPROVED')));
 assert.throws(()=>canonicalSumario(record('REGISTERED','RE-1234')));
 assert.throws(()=>canonicalSumario(JSON.stringify({...JSON.parse(record('REGISTERED')),evidence:'untrusted'})));
});
test('FS uses canonical D1, rejects other principals and stale revisions, preserves replay',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-fs-'));let proxy;
 try{
  proxy=await getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path},remoteBindings:false});
  const db=proxy.env.DB;
  const sql=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(x=>!x.trimStart().startsWith('--')).join('\n');
  for(const stmt of sql.split(/;\s*\n/).map(x=>x.trim()).filter(Boolean))await db.prepare(stmt.replace(/;$/,'')).run();
  await db.prepare("INSERT INTO cases(case_id,status) VALUES('TEST-FS-0001','synthetic'),('TEST-FS-0002','synthetic')").run();
  await db.prepare("INSERT INTO grants(case_id,principal_sub) VALUES('TEST-FS-0001','owner-a'),('TEST-FS-0002','owner-b')").run();
  const env={DB:db,RECEIPT_SECRET:'LOCAL_TEST_SECRET_NOT_FOR_PRODUCTION_0123456789',MEMORY_V2_TEST_ONLY:'true'};
  const a={sub:'owner-a'},b={sub:'owner-b'};
  const cmd={case_id:'TEST-FS-0001',state_id:SUMARIOS_STATE,operation_id:'TEST-OP-FS-0001',expected_revision:0,value:record('REGISTERED')};
  const req=new Request('https://test.invalid/v2/memory',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(cmd)});
  assert.equal((await authorizedRequest(req,env,a)).status,403);
  await assert.rejects(save(env,b,cmd),/ACCESS_DENIED/);
  await assert.rejects(save(env,a,{...cmd,value:'synthetic:fake'}),/INVALID_SUMARIOS_COMMAND/);
  const initial=await save(env,a,cmd);
  await assert.rejects(load(env,b,cmd.case_id,SUMARIOS_STATE),/ACCESS_DENIED/);
  await assert.rejects(save(env,a,{...cmd,case_id:'TEST-FS-0002'}),/ACCESS_DENIED/);
  const next={...cmd,operation_id:'TEST-OP-FS-0002',expected_revision:1,value:record('INVESTIGATION')};
  await save(env,a,next);
  assert.deepEqual((await save(env,a,cmd)).receipt,initial.receipt);
  assert.equal((await load(env,a,cmd.case_id,SUMARIOS_STATE)).value,record('INVESTIGATION'));
  await assert.rejects(save(env,a,{...next,operation_id:'TEST-OP-FS-0003'}),/REVISION_CONFLICT/);
  await assert.rejects(save(env,a,{...next,operation_id:'TEST-OP-FS-0004',expected_revision:2,value:record('DRAFT_REPORT')}),/INVALID_SUMARIOS_TRANSITION/);
 }finally{if(proxy)await proxy.dispose();await rm(path,{recursive:true,force:true});}
});
