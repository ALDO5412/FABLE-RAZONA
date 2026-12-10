import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileBillingLedger} from '../.test-build/memory-v2/evidence-reconciliation.js';
const CASE='TEST-CASE-BILLING',INV='TEST-INVOICE-EXAMPLE';
const h=n=>n.toString(16).padStart(64,'0');
const sources={invoice:'invoice_original',service:'service_record',conformity:'conformity_record',
 credit:'credit_original',assignment:'assignment_record',payment:'bank_receipt'};
function record(kind,n,amount,patch={}){
 return {id:kind==='invoice'?INV:'TEST-EVIDENCE-'+String(n).padStart(5,'0'),caseId:CASE,
  kind,link:INV,state:'documented',amount,sourceClass:sources[kind],sourceSha256:h(n),
  pageSha256:h(n+100),foja:String(n+200),accountingRecordId:'TEST-ACCOUNTING-'+String(n).padStart(5,'0'),...patch};
}
const core=()=>[record('invoice',1,1000),record('service',2,1000),record('conformity',3,980)];
const run=(rows)=>reconcileBillingLedger(CASE,rows,INV);

test('identity and validated amount do not establish cash payment',()=>{
 const t=run(core());
 assert.equal(t.billedClp,'1000');assert.equal(t.validatedClp,'980');
 assert.equal(t.bankReceiptsClp,null);assert.equal(t.netDocumentedClp,null);
 assert.equal(t.paymentStatus,'NOT_VERIFIED');assert.equal(t.documentaryChain,'DOCUMENTARY_CHAIN_COMPLETE');
 assert.equal(t.paidVerified,false);
});
test('a worksheet claim is shown separately from cash receipt evidence',()=>{
 const t=run([...core(),record('payment',4,980,{sourceClass:'payment_worksheet'})]);
 assert.equal(t.worksheetPaymentClaimClp,'980');assert.equal(t.bankReceiptsClp,null);
 assert.equal(t.paymentStatus,'NOT_VERIFIED');
});
test('a credit cancellation may zero a bill but never prove disbursement',()=>{
 const t=run([...core(),record('credit',4,1000)]);
 assert.equal(t.netDocumentedClp,'0');assert.equal(t.validatedClp,'980');
 assert.equal(t.bankReceiptsClp,null);assert.equal(t.actualServiceVerified,false);
});
test('partial credit and actual receipt documents are reconciled in separate layers',()=>{
 const t=run([...core(),record('credit',4,200),record('payment',5,800)]);
 assert.equal(t.netDocumentedClp,'800');assert.equal(t.bankReceiptsClp,'800');
 assert.equal(t.paymentStatus,'DOCUMENTED_RECEIPTS_MATCH_NET');assert.equal(t.paidVerified,false);
});
test('different documented partial bank payments need not conflict',()=>{
 const t=run([...core(),record('credit',4,200),record('payment',5,300),record('payment',6,500)]);
 assert.equal(t.bankReceiptsClp,'800');assert.deepEqual(t.documentaryConflicts,[]);
});
test('two exact copies of one credit do not double count; both fojas remain visible',()=>{
 const a=record('credit',4,200);
 const b={...a,id:'TEST-COPY-CREDIT-006',foja:'900',pageSha256:h(255)};
 const t=run([...core(),a,b]);
 assert.equal(t.netDocumentedClp,'800');assert.equal(t.duplicateGroups.length,1);
 assert.deepEqual(t.locations.filter(x=>[a.id,b.id].includes(x.id)).map(x=>x.foja).sort(),['204','900']);
});
test('same accounting identifier with different original bytes requires review',()=>{
 const a=record('credit',4,200),b=record('credit',6,200,{accountingRecordId:a.accountingRecordId});
 const t=run([...core(),a,b]);
 assert(t.anomalies.includes('ACCOUNTING_ID_CONFLICT'));assert.equal(t.netDocumentedClp,null);
});
test('the same monetary source under two accounting IDs is not summed as cash',()=>{
 const a=record('payment',4,300),b=record('payment',6,300,{sourceSha256:a.sourceSha256});
 const t=run([...core(),a,b,record('credit',9,200)]);
 assert(t.anomalies.includes('REUSED_MONETARY_SOURCE_REVIEW'));assert.equal(t.bankReceiptsClp,null);
});
test('a disputed or pending credit prevents stating a reconciled net',()=>{
 const t=run([...core(),record('credit',4,200,{state:'pending'})]);
 assert.equal(t.creditStatus,'PENDING_OR_DISPUTED');assert.equal(t.netDocumentedClp,null);
});
test('over-credit and cash beyond documented net are routed to review',()=>{
 for(const [rows,flag] of [
  [[record('credit',4,1001)],'CREDIT_EXCEEDS_INVOICE'],
  [[record('credit',4,200),record('payment',5,801)],'RECEIPTS_EXCEED_DOCUMENTED_NET']]){
  const t=run([...core(),...rows]);assert(t.anomalies.includes(flag));
  assert.equal(t.status,'REVIEW_REQUIRED');assert.equal(t.liabilityEstablished,false);
 }
});
test('cross-case, missing folio and improperly classed payment are rejected',()=>{
 for(const patch of [{caseId:'TEST-OTHER-CASE'},{foja:'?'},{sourceClass:'conformity_record'}])
  assert.throws(()=>run([...core(),record('payment',5,800,patch)]),/INVALID_TEST_BILLING_EVIDENCE/);
});
test('conflicting conformity never becomes a validated total',()=>{
 const t=run([...core(),record('conformity',5,999)]);
 assert.equal(t.validatedClp,null);assert(t.anomalies.includes('CONFORMITY_AMOUNT_CONFLICT'));
});
export {CASE,INV,core,record};
