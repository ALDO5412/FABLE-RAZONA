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
 for(const path of [['REGISTERED','INVESTIGATION','DRAFT_CHARGES','DEFENSE_REVIEW','DRAFT_REPORT','AWAITING_HUMAN'],['REGISTERED','INVESTIGATION','DRAFT_DISMISSAL','INVESTIGATION']]){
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
  const write=(state_id,operation_id,value,expected_revision=0)=>save(env,a,{case_id:cmd.case_id,state_id,operation_id,expected_revision,value:JSON.stringify(value)});
  const charge={...next,operation_id:'TEST-OP-FS-0005',expected_revision:2,value:record('DRAFT_CHARGES')};
  await assert.rejects(save(env,a,charge),/NOT_FOUND/);
  const entry={fact_id:'TEST-FACT-0001',evidence_id:'TEST-EVID-0001',document_sha256:'a'.repeat(64),folio:1,direction:'SUPPORT',source:'SYNTHETIC_FIXTURE'};
  await write('TEST-FS-EVIDENCE','TEST-OP-FS-0006',{schema:'FABLE_FS_MATRIX_V1',entries:[entry]});
  await write('TEST-FS-REVIEW','TEST-OP-FS-0007',{schema:'FABLE_FS_REVIEW_V1',kind:'CHARGES',matrix_revision:1,fact_ids:[entry.fact_id]});
  const rules={schema:'FABLE_FS_RULE_INPUT_V1',same_or_higher_at_designation:true,higher_discovered_later:false,karin:false,trained_fiscal:null,actuario_designated:true,recusal_pending:false,urgent_nondeferrable:false,investigation_days:20,extension_authorized:false,extension_conditions:false,defense_days_granted:5,defense_extension:false,proof_days_granted:20,proof_requested:true,charged_fact_ids:[entry.fact_id],proposed_sanction_fact_ids:[entry.fact_id],prescription_exception_reviewed:true};
  await write('TEST-FS-RULES','TEST-OP-FS-0008',{...rules,actuario_designated:false});
  await assert.rejects(save(env,a,charge),/FS_LEGAL_ALERTS_UNRESOLVED/);
  await write('TEST-FS-RULES','TEST-OP-FS-0009',{...rules,defense_days_granted:null,proof_requested:null,proof_days_granted:null},1);
  await write('TEST-FS-EVIDENCE','TEST-OP-FS-0010',{schema:'FABLE_FS_MATRIX_V1',entries:[entry]},1);
  await assert.rejects(save(env,a,charge),/FS_STALE_OR_WRONG_REVIEW/);
  await write('TEST-FS-REVIEW','TEST-OP-FS-0011',{schema:'FABLE_FS_REVIEW_V1',kind:'CHARGES',matrix_revision:2,fact_ids:[entry.fact_id]},1);
  await save(env,a,charge);
  const audit=await db.prepare("SELECT metadata_json FROM audit WHERE operation_id=? AND action='WRITE'").bind(charge.operation_id).first();
  assert.equal(JSON.parse(audit.metadata_json).gate_refs.length,3);
  await write(SUMARIOS_STATE,'TEST-OP-FS-0012',JSON.parse(record('DEFENSE_REVIEW')),3);
  await write('TEST-FS-RULES','TEST-OP-FS-0016',rules,2);
  await write('TEST-FS-REVIEW','TEST-OP-FS-0013',{schema:'FABLE_FS_REVIEW_V1',kind:'REPORT',matrix_revision:2,fact_ids:[entry.fact_id]},2);
  await write(SUMARIOS_STATE,'TEST-OP-FS-0014',JSON.parse(record('DRAFT_REPORT')),4);
  await assert.rejects(write(SUMARIOS_STATE,'TEST-OP-FS-0015',JSON.parse(record('AWAITING_HUMAN')),5),/FS_HUMAN_GATE_UNCERTIFIED/);

 }finally{if(proxy)await proxy.dispose();await rm(path,{recursive:true,force:true});}
});
