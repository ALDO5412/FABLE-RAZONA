import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateReview,parseReview} from '../.test-build/memory-v2/sumarios-review.js';
const hash='a'.repeat(64);
const row={fact_id:'TEST-FACT-0001',evidence_id:'TEST-EVID-0001',document_sha256:hash,folio:1,direction:'SUPPORT',source:'SYNTHETIC_FIXTURE'};
const matrix=entries=>JSON.stringify({schema:'FABLE_FS_MATRIX_V1',entries});
const req=(fact_ids=['TEST-FACT-0001'])=>JSON.stringify({schema:'FABLE_FS_REVIEW_V1',kind:'CHARGES',matrix_revision:1,fact_ids});
test('FS review distinguishes structural links from verified legal conclusions',()=>{
 const result=evaluateReview(req(),matrix([row]),hash);
 assert.equal(result.status,'STRUCTURALLY_LINKED');
 for(const k of ['legal_authorities_verified','document_authenticity_verified','legal_sufficiency_verified','human_approval','ready_for_cases'])assert.equal(result[k],false);
 assert.equal(result.matrix_payload_sha256,hash);
});
test('FS review detects absent facts, contrary evidence and omissions',()=>{
 const result=evaluateReview(req(['TEST-FACT-0001','TEST-FACT-0003']),matrix([row,{...row,evidence_id:'TEST-EVID-0002',direction:'CONTRADICT'},{...row,fact_id:'TEST-FACT-0002'}]),hash);
 assert.equal(result.status,'STRUCTURAL_GAPS');
 assert.deepEqual(result.findings.map(x=>x.issues),[['CONTRARY_EVIDENCE_REQUIRES_REVIEW'],['MISSING_EVIDENCE']]);
 assert.deepEqual(result.omitted_fact_ids,['TEST-FACT-0002']);
});
test('FS review rejects caller-supplied approval, duplicate facts and invalid revision',()=>{
 const x=JSON.parse(req());
 for(const bad of [{...x,human_approval:true},{...x,matrix_revision:0},{...x,fact_ids:[x.fact_ids[0],x.fact_ids[0]]},{...x,kind:'APPROVED'},{...x,case_id:'TEST-FS-0002'}])assert.throws(()=>parseReview(JSON.stringify(bad)));
});

test('FS dismissal draft records absence or contradiction without inventing inculpatory support',()=>{const r=evaluateReview(JSON.stringify({schema:'FABLE_FS_REVIEW_V1',kind:'DISMISSAL',matrix_revision:1,fact_ids:['TEST-FACT-0001','TEST-FACT-0002']}),matrix([{...row,direction:'CONTRADICT'}]),hash);assert.equal(r.status,'STRUCTURALLY_LINKED');assert.equal(r.findings[0].assessment,'NO_INCULPATORY_SUPPORT');assert.equal(r.findings[1].assessment,'NO_LINKED_EVIDENCE');assert.equal(r.legal_sufficiency_verified,false);});
