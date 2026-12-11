import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {getPlatformProxy} from 'wrangler';
import {checkpointPaicp,resumePaicp,reviewPaicpStructure,save} from '../.test-build/memory-v2/service.js';
const p={sub:'paicp-test-owner'}, stranger={sub:'paicp-other-user'};
const scope={case_id:'TEST-CASE-PAICP',state_id:'TEST-PAICP-0001'};
const M='a'.repeat(64), B='b'.repeat(64), C='c'.repeat(64), R='d'.repeat(64);
const init={action:'init',manifest_sha256:M,block_sha256s:[B,C]};
const one={action:'advance',manifest_sha256:M,block_sha256:B,result_sha256:R};
const cmd=(n,r)=>({...scope,operation_id:'TEST-OP-PAICP-'+String(n).padStart(5,'0'),expected_revision:r});
const env=px=>({DB:px.env.DB,RECEIPT_SECRET:'LOCAL_TEST_ONLY_PAICP_0123456789012345',MEMORY_V2_TEST_ONLY:'true'});
const open=path=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path},remoteBindings:false});
async function seed(db){
 const src=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(s=>!s.trimStart().startsWith('--')).join('\n');
 for(const sql of src.split(/;\s*\n/).map(x=>x.trim()).filter(Boolean))
  await db.prepare(sql.replace(/;$/,'')).run();
 await db.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(scope.case_id).run();
 await db.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(scope.case_id,p.sub).run();
}
test('PAICP: canonical encryption, restart/resume and exact retry across processes',async()=>{
 const path=await mkdtemp(join(tmpdir(),'paicp-d1-'));let a,b;
 try{
  a=await open(path);await seed(a.env.DB);
  const start=await checkpointPaicp(env(a),p,cmd(1,0),init);
  assert.equal(start.receipt.revision,1);
  const first=await checkpointPaicp(env(a),p,cmd(2,1),one);
  assert.equal(first.receipt.revision,2);
  const stored=await a.env.DB.prepare('SELECT payload_json FROM heads WHERE case_id=?').bind(scope.case_id).first();
  assert.match(stored.payload_json,/^v1:/);
  assert(!stored.payload_json.includes('FABLE_PAICP'));
  await a.dispose();a=null;
  b=await open(path);
  const after=await resumePaicp(env(b),p,scope.case_id,scope.state_id,M);
  assert.deepEqual(after.receipt,first.receipt);
  assert.equal(after.progress.next_block_sha256,C);
  const blocked=await reviewPaicpStructure(env(b),p,scope.case_id,scope.state_id,M,{caseId:"TEST-OTHER-PAICP"});
  assert.equal(blocked.result.state,"INGESTION_PENDING");
  assert.equal(blocked.result.definitive,false);
  assert.deepEqual(await checkpointPaicp(env(b),p,cmd(2,1),one),{receipt:first.receipt,replayed:true});
  await checkpointPaicp(env(b),p,cmd(3,2),{...one,block_sha256:C});
  assert.equal((await resumePaicp(env(b),p,scope.case_id,scope.state_id,M)).progress.status,'BLOCKS_COMPLETE');
  assert.equal((await b.env.DB.prepare('SELECT COUNT(*) AS n FROM operations').first()).n,3);
 }finally{if(a)await a.dispose();if(b)await b.dispose();await rm(path,{recursive:true,force:true});}
});
test('PAICP: scope, restricted namespace, stale writes and altered content denied',async()=>{
 const path=await mkdtemp(join(tmpdir(),'paicp-d1-'));let x;
 try{
  x=await open(path);await seed(x.env.DB);
  const e=env(x);
  await assert.rejects(checkpointPaicp(e,stranger,cmd(4,0),init),/ACCESS_DENIED/);
  await assert.rejects(checkpointPaicp({...e,MEMORY_V2_TEST_ONLY:'false'},p,cmd(4,0),init),/MEMORY_DISABLED/);
  await assert.rejects(save(e,p,{...cmd(4,0),value:'synthetic:forged'}),/INVALID_COMMAND/);
  await checkpointPaicp(e,p,cmd(4,0),init);
  await assert.rejects(checkpointPaicp(e,p,cmd(5,1),{...one,manifest_sha256:R}),/PAICP_CHECKPOINT_BINDING_MISMATCH/);
  assert.equal((await Promise.allSettled([checkpointPaicp(e,p,cmd(5,1),one),checkpointPaicp(e,p,cmd(6,1),one)])).filter(x=>x.status==='fulfilled').length,1);
  await x.env.DB.prepare("UPDATE heads SET payload_json='forged' WHERE case_id=?").bind(scope.case_id).run();
  await assert.rejects(resumePaicp(e,p,scope.case_id,scope.state_id,M),/MEMORY_INTEGRITY_FAILED/);
 }finally{if(x)await x.dispose();await rm(path,{recursive:true,force:true});}
});
