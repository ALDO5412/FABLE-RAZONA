import {spawnSync} from 'node:child_process';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectInvoiceForTax} from '../.test-build/memory-v2/tributario-projection.js';

const scope={case_id:'TEST-TRIBUTARIO',state_id:'TEST-STATE',taxpayer_id:'TEST-TAX-ALPHA',period:'2026-01'};
const invoice='TEST-INVOICE-ONE';
const rows=()=>['invoice','service','conformity'].map((kind,i)=>({
  scope:{...scope},evidence:{id:i===0?invoice:'TEST-EVIDENCE-'+i,link:invoice,kind,state:'documented',amount:1000}
}));
test('canonical Facturas projection is stable across order and bound to values',async()=>{
  const records=rows();
  const result=await projectInvoiceForTax(scope,records,invoice);
  assert.equal(result.link.conclusion,'DOCUMENTARY_CHAIN_COMPLETE');
  assert.match(result.link.artifact_sha256,/^[a-f0-9]{64}$/);
  assert.equal(result.link.artifact_sha256,(await projectInvoiceForTax(scope,records.toReversed(),invoice)).link.artifact_sha256);
  records[1].evidence.amount=1001;
  assert.notEqual(result.link.artifact_sha256,(await projectInvoiceForTax(scope,records,invoice)).link.artifact_sha256);
  assert.equal(result.link.taxpayer_id,scope.taxpayer_id);
});
test('reject evidence from a different taxpayer, state, case or month',async()=>{
  for (const [key,value] of Object.entries({taxpayer_id:'TEST-TAX-OTHER',state_id:'TEST-STATE2',case_id:'TEST-OTHER-CASE',period:'2026-02'})) {
    const r=rows();r[1].scope[key]=value;
    await assert.rejects(projectInvoiceForTax(scope,r,invoice),/TAX_SCOPE_MISMATCH/);
  }
});
test('unresolved documentary evidence is not promoted to a completed chain',async()=>{
  const r=rows();r[2].evidence.state='disputed';
  assert.equal((await projectInvoiceForTax(scope,r,invoice)).link.conclusion,'DOCUMENTARY_CONFLICT');
});
test('actual Facturas projection enters the canonical Python test guard',async()=>{
  const now=new Date(Date.now()-2*86400000).toISOString();
  const asOf={...scope,period:now.slice(0,7)};
  const records=rows().map(r=>({...r,scope:asOf}));
  const p=await projectInvoiceForTax(asOf,records,invoice);
  const code = [
    'import sys,json,re',
    'from test_tributario import fixture,seal,host_source,host_review,KEY',
    'from fable_runtime.core import FableGuard,canonical,sha256_bytes',
    'input=json.load(sys.stdin)',
    'e=fixture("FACTURAS_RCV")',
    'e["output"]["tributario_review"]["linked_reviews"]=[input["link"]]',
    'def review(q):',
    ' if q.get("review_scope")=="FABLE_STRATEGY_V1": return host_review(q)',
    ' return (host_review(q) and sha256_bytes(canonical(input["artifact"]))==q["review"]["linked_reviews"][0]["artifact_sha256"]) if "review_scope" in q else host_source(q)',
    'assert FableGuard(legal_source_verifier=host_source,legal_semantic_verifier=review).validate_output(seal(e),KEY)["gates"]["TRIBUTARIO_TEST_REVIEW"]=="PASS"'
  ].join('\n');
  const x=spawnSync('python3',['-c',code],{cwd:'plugin-candidate/runtime',input:JSON.stringify(p),encoding:'utf8'});
  assert.equal(x.status,0,x.stderr);
});
