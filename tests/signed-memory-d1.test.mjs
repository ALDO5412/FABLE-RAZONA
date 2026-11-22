import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {getPlatformProxy} from 'wrangler';
import {writeWithReceipt,readWithReceipt} from '../.test-build/synthetic-signed-memory.js';
const a={sub:'principal-synthetic-a',caseId:'TEST-INF-A001'};
const b={sub:'principal-synthetic-b',caseId:'TEST-INF-B001'};
const key='TEST-STATE-001',op='TEST-OP-00001',caseA='TEST-INF-A001';
const secret='THIS-IS-ONLY-A-SYNTHETIC-TEST-KEY-NOT-FOR-PRODUCTION';
const env=p=>({FABLE_DB:p.env.FABLE_DB,ENABLE_SYNTHETIC_TESTS:'true',MEMORY_RECEIPT_HMAC_KEY:secret});
async function init(db){
 for(const file of ['migrations/0001_initial.sql','tests/fixtures/0002_synthetic_receipts.sql']){
  const sql=(await readFile(file,'utf8')).split('\n').filter(l=>!l.trimStart().startsWith('--')).join('\n');
  for(const cmd of sql.split(';').map(s=>s.trim()).filter(s=>s&&!s.startsWith('PRAGMA')))await db.prepare(cmd).run();
 }
 await db.prepare("INSERT INTO cases(case_id,status) VALUES('TEST-INF-A001','synthetic'),('TEST-INF-B001','synthetic')").run();
}
const open=dir=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-test.toml',persist:{path:dir},remoteBindings:false});
test('signed durable receipt: independent runtime, replay idempotence, content and audit',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fable-signed-'));let first,second;
 try{
  first=await open(dir);await init(first.env.FABLE_DB);
  const receipt=await writeWithReceipt(env(first),a,caseA,key,op,'synthetic:durable ledger',0);
  assert.match(receipt.signature,/^[a-f0-9]{64}$/);
  await first.dispose();first=null;
  second=await open(dir);
  const recovered=await readWithReceipt(env(second),a,caseA,key,op);
  assert.equal(recovered.content,'synthetic:durable ledger');
  assert.deepEqual(recovered.receipt,receipt);
  assert.deepEqual(await writeWithReceipt(env(second),a,caseA,key,op,'synthetic:durable ledger',0),receipt);
  const count=await second.env.FABLE_DB.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE case_id=? AND action='SIGNED_MEMORY_WRITE'").bind(caseA).first();
  assert.equal(count.n,1);
  await assert.rejects(writeWithReceipt(env(second),a,caseA,key,op,'synthetic:altered body',0),/OPERATION_ID_CONFLICT/);
  await assert.rejects(readWithReceipt(env(second),b,caseA,key,op),/CROSS_CASE_ACCESS_DENIED/);
  console.log('SIGNED_RECEIPT_EVIDENCE',JSON.stringify({mode:'LOCAL_WORKERD',restarted:true,replayed_without_duplicate:true,case_id:receipt.case_id,revision:receipt.revision,sha256:receipt.payload_sha256}));
 }finally{if(first)await first.dispose();if(second)await second.dispose();await rm(dir,{recursive:true,force:true})}
});
test('signed receipt cannot be forged and fail-closed without secret',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fable-tamper-'));let p;
 try{
  p=await open(dir);await init(p.env.FABLE_DB);
  await writeWithReceipt(env(p),a,caseA,key,op,'synthetic:sealed',0);
  await p.env.FABLE_DB.prepare("UPDATE memory_receipts SET receipt_json=replace(receipt_json,'principal-synthetic-a','attacker-principal') WHERE operation_id=?").bind(op).run();
  await assert.rejects(readWithReceipt(env(p),a,caseA,key,op),/RECEIPT_SIGNATURE_INVALID/);
  await assert.rejects(readWithReceipt({...env(p),MEMORY_RECEIPT_HMAC_KEY:undefined},a,caseA,key,op),/RECEIPT_SECRET_MISSING/);
 }finally{if(p)await p.dispose();await rm(dir,{recursive:true,force:true})}
});
test('audit failure prevents durable receipt and state write',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fable-atomic-'));let p;
 try{
  p=await open(dir);await init(p.env.FABLE_DB);
  await p.env.FABLE_DB.prepare("CREATE TRIGGER block_signed_audit BEFORE INSERT ON audit_events WHEN NEW.action='SIGNED_MEMORY_WRITE' BEGIN SELECT RAISE(ABORT,'synthetic blocked'); END").run();
  await assert.rejects(writeWithReceipt(env(p),a,caseA,key,op,'synthetic:uncommitted',0));
  const c=await p.env.FABLE_DB.prepare('SELECT COUNT(*) AS n FROM case_states').first();
  const d=await p.env.FABLE_DB.prepare('SELECT COUNT(*) AS n FROM memory_receipts').first();
  assert.equal(c.n,0);assert.equal(d.n,0);
 }finally{if(p)await p.dispose();await rm(dir,{recursive:true,force:true})}
});
test('concurrent duplicate op may never acknowledge two independent commits',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fable-concurrent-'));let p;
 try{
  p=await open(dir);await init(p.env.FABLE_DB);
  const attempt=await Promise.allSettled([
   writeWithReceipt(env(p),a,caseA,key,op,'synthetic:one',0),
   writeWithReceipt(env(p),a,caseA,key,op,'synthetic:two',0)
  ]);
  assert.equal(attempt.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(attempt.filter(x=>x.status==='rejected').length,1);
  const c=await p.env.FABLE_DB.prepare('SELECT COUNT(*) AS n FROM memory_receipts').first();
  assert.equal(c.n,1);
 }finally{if(p)await p.dispose();await rm(dir,{recursive:true,force:true})}
});
