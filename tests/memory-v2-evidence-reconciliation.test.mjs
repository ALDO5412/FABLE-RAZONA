import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileInvoice} from '../.test-build/memory-v2/evidence-reconciliation.js';
const inv='TEST-INVOICE-0001';
const entry=(id,kind,state='documented',amount)=>({id,kind,state,link:inv,...(amount===undefined?{}:{amount})});
test('invoice alone cannot prove services, conformity or payment',()=>{
 const result=reconcileInvoice([entry(inv,'invoice','documented',1000)],inv);
 assert.equal(result.conclusion,'UNDETERMINED');
 assert.deepEqual(result.missing,['service','conformity']);
 assert.ok(result.pending.includes('payment'));
});
test('complete documentary chain does not assert actual service truth',()=>{
 const result=reconcileInvoice([
  entry(inv,'invoice','documented',1000),
  entry('TEST-SERVICE-0001','service','documented',1000),
  entry('TEST-CONFORM-0001','conformity','documented',1000)
 ],inv);
 assert.equal(result.conclusion,'DOCUMENTARY_CHAIN_COMPLETE');
 assert.equal(result.pending.includes('payment'),true);
 assert.deepEqual(result.missing,[]);
});
test('conflicting source amounts or disputed evidence flag issue without imputing liability',()=>{
 const result=reconcileInvoice([
  entry(inv,'invoice','documented',1000),
  entry('TEST-SERVICE-0001','service','documented',1000),
  entry('TEST-SERVICE-0002','service','documented',2000),
  entry('TEST-CONFORM-0001','conformity','disputed',1000)
 ],inv);
 assert.equal(result.conclusion,'DOCUMENTARY_CONFLICT');
 assert.ok(result.conflicts.includes('CONFLICTING_SERVICE_AMOUNTS'));
 assert.ok(result.conflicts.includes('DISPUTED_CONFORMITY'));
});
test('version duplicate / real identifiers / invalid amounts rejected',()=>{
 assert.throws(()=>reconcileInvoice([entry(inv,'invoice'),entry(inv,'invoice')],inv),/INVALID_TEST_EVIDENCE/);
 assert.throws(()=>reconcileInvoice([{...entry(inv,'invoice'),id:'RE-1625-2026'}],inv),/INVALID_TEST_EVIDENCE/);
 assert.throws(()=>reconcileInvoice([entry(inv,'invoice','documented',-1)],inv),/INVALID_TEST_EVIDENCE/);
});
test('all optional proofs remain pending instead of declaring absence',()=>{
 const result=reconcileInvoice([
  entry(inv,'invoice'),entry('TEST-SERVICE-0001','service'),entry('TEST-CONFORM-0001','conformity')
 ],inv);
 assert.deepEqual(result.pending,['credit','assignment','payment']);
 assert.equal(result.conclusion,'DOCUMENTARY_CHAIN_COMPLETE');
});
