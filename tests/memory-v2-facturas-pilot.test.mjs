import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {getPlatformProxy} from 'wrangler';
import {save,load} from '../.test-build/memory-v2/service.js';

// Synthetic invoice/credit/cession/receipt/payment scenario; no real case identifiers,
// patient records, invoice numbers, supplier identifiers, or actual monetary figures.
const testCase='TEST-PILOT-F-01';
const principal={sub:'test-principal-fiscal'};
const unauthorized={sub:'test-principal-other'};
const suite=[
 ['TEST-INVOICE-001','synthetic:invoice received'],
 ['TEST-CREDIT-001','synthetic:credit note received'],
 ['TEST-CESSION-001','synthetic:assignment evidence pending'],
 ['TEST-RECEIPT-001','synthetic:service confirmation pending'],
 ['TEST-PAYMENT-001','synthetic:payment evidence pending']
];
const key='ONLY-SYNTHETIC-INTEGRATION-TEST-KEY-0001';
const open=path=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path},remoteBindings:false});
const env=p=>({DB:p.env.DB,RECEIPT_SECRET:key,MEMORY_V2_TEST_ONLY:'true'});
async function initialize(db){
 const sql=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n');
 for(const statement of sql.split(/;\s*\n/).map(x=>x.trim()).filter(Boolean))await db.prepare(statement.replace(/;$/,'')).run();
 await db.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(testCase).run();
 await db.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(testCase,principal.sub).run();
}
test('facturas pilot: independent session restores all five evidence states and denies unauthorized read',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-billing-pilot-'));let sessionA,sessionB;
 try{
  sessionA=await open(path);await initialize(sessionA.env.DB);
  const receipts=[];
  for(let i=0;i<suite.length;i++){
   const [stateId,value]=suite[i];
   const result=await save(env(sessionA),principal,{case_id:testCase,state_id:stateId,operation_id:'TEST-OP-FACTURAS-'+String(i+1).padStart(4,'0'),expected_revision:0,value});
   receipts.push(result.receipt);
  }
  await sessionA.dispose();sessionA=null;
  sessionB=await open(path);
  for(let i=0;i<suite.length;i++){
   const [stateId,value]=suite[i];
   const result=await load(env(sessionB),principal,testCase,stateId);
   assert.equal(result.value,value);
   assert.deepEqual(result.receipt,receipts[i]);
   await assert.rejects(load(env(sessionB),unauthorized,testCase,stateId),/ACCESS_DENIED/);
  }
  const writes=await sessionB.env.DB.prepare("SELECT count(*) AS n FROM audit WHERE action='WRITE'").first();
  const reads=await sessionB.env.DB.prepare("SELECT count(*) AS n FROM audit WHERE action='READ'").first();
  assert.equal(writes.n,5);assert.equal(reads.n,5);
  console.log('FABLE_FACTURAS_SYNTHETIC_EVIDENCE',JSON.stringify({states:5,after_restart:true,hashes_verified:true,unauthorized_denied:true,real_case_data:false}));
 }finally{
  if(sessionA)await sessionA.dispose();
  if(sessionB)await sessionB.dispose();
  await rm(path,{recursive:true,force:true});
 }
});

test('FACTURAS candidate restores exact accounting layers and fojas after restart',async()=>{
 const {persistFacturasReconciliation,recoverFacturasReconciliation}=await import('../.test-build/memory-v2/service.js');
 const path=await mkdtemp(join(tmpdir(),'fable-billing-ledger-'));let a,b;
 const scope={case_id:testCase,state_id:'TEST-FACTURAS-CONTROL-001'};
 const invoice='TEST-INVOICE-PILOT-200';
 const h=n=>n.toString(16).padStart(64,'0');
 const entry=(n,kind,sourceClass,amount)=>({id:kind==='invoice'?invoice:'TEST-PIECE-PILOT-'+n,
  link:invoice,caseId:testCase,kind,state:'documented',sourceClass,amount,foja:String(400+n),
  sourceSha256:h(n),pageSha256:h(n+100),accountingRecordId:'TEST-ACCOUNTING-PILOT-'+n});
 const one={...scope,operation_id:'TEST-OP-FACTURAS-LEDGER-0001',expected_revision:0};
 const two={...scope,operation_id:'TEST-OP-FACTURAS-LEDGER-0002',expected_revision:1};
 const before=[entry(1,'invoice','invoice_original',5000),entry(2,'service','service_record',5000),
  entry(3,'conformity','conformity_record',4900),entry(4,'payment','payment_worksheet',5000)];
 const after=[...before,entry(5,'credit','credit_original',1000),entry(6,'payment','bank_receipt',4000)];
 try{
  a=await open(path);await initialize(a.env.DB);
  const f1=await persistFacturasReconciliation(env(a),principal,one,invoice,before);
  const f2=await persistFacturasReconciliation(env(a),principal,two,invoice,after);
  await a.dispose();a=null;b=await open(path);
  const prior=await recoverFacturasReconciliation(env(b),principal,testCase,scope.state_id,1);
  const latest=await recoverFacturasReconciliation(env(b),principal,testCase,scope.state_id);
  assert.deepEqual(prior.receipt,f1.receipt);assert.deepEqual(latest.receipt,f2.receipt);
  assert.equal(prior.report.bankReceiptsClp,null);
  assert.equal(prior.report.worksheetPaymentClaimClp,'5000');
  assert.equal(latest.report.validatedClp,'4900');
  assert.equal(latest.report.bankReceiptsClp,'4000');
  assert.equal(latest.report.netDocumentedClp,'4000');
  assert.equal(latest.report.locations.find(r=>r.id==='TEST-PIECE-PILOT-5').foja,'405');
  assert.equal(latest.report.paidVerified,false);
  assert.deepEqual(await persistFacturasReconciliation(env(b),principal,two,invoice,after),{receipt:f2.receipt,replayed:true});
  await assert.rejects(recoverFacturasReconciliation(env(b),unauthorized,testCase,scope.state_id),/ACCESS_DENIED/);
  await assert.rejects(save(env(b),principal,{...two,value:'synthetic:paid'}),/INVALID_COMMAND/);
 }finally{await a?.dispose();await b?.dispose();await rm(path,{recursive:true,force:true});}
});
