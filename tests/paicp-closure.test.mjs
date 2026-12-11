import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resumeStage,insufficiencyNotice,ACCREDITATION} from '../src/memory-v2/paicp/paicp-closure.mjs';
const ready = {caseId:'TEST-CASE-0001',manifestDigest:'a'.repeat(64),coverage:{inventoryComplete:true,complete:true},analysis:{gaps:[]},continuity:{complete:true}};
test('adverse conclusions are blocked without independently integrated PAICP review',()=>{
  const r=resumeStage({...ready,verification:{outcome:'PASS',independent:true},ready:true});
  assert.equal(r.state,'VALIDATION_PENDING');
  assert.equal(r.definitive,false);
  assert(Object.values(ACCREDITATION).every(x=>x===false));
});
test('blocks non-synthetic case identifier',()=>assert.equal(resumeStage({...ready,caseId:'RE-REAL-0001'}).state,'INGESTION_PENDING'));
test('distinguishes missing manifest from uncovered material',()=>{
  assert.equal(resumeStage({...ready,manifestDigest:'fake'}).state,'INGESTION_PENDING');
  assert.equal(resumeStage({...ready,coverage:{inventoryComplete:true,complete:false}}).state,'EVIDENCE_INCOMPLETE');
});
test('requires exhaustion of checkpoint plan before verification',()=>assert.equal(resumeStage({...ready,continuity:{complete:false}}).state,'ANALYSIS_IN_PROGRESS'));
test('a material structural gap does not turn into an allegation',()=>{
  const r=resumeStage({...ready,analysis:{gaps:[{code:'MISSING_SOURCE'}]}});
  assert.deepEqual(insufficiencyNotice(r),{kind:'INSUFFICIENCY_NOTICE',definitive:false,state:'EVIDENCE_INCOMPLETE',reason:'EVIDENCE_REVIEW_REQUIRED',note:'No se acreditan requisitos para una conclusión definitiva.'});
});
test('contradictory legacy readiness states never produce accepted insufficiency',()=>assert.throws(()=>insufficiencyNotice({state:'ANALYSIS_CLOSED'}),/INVALID_PAICP_STATE/));
test('material contradictions give their own blocking state',()=>{
  assert.equal(resumeStage({...ready,analysis:{gaps:[{code:'MATERIAL_ADVERSE_OPEN'}]}}).state,'CONTRADICTIONS_PENDING');
});
