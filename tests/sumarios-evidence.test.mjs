import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalMatrix,assessMatrix} from '../.test-build/memory-v2/sumarios-evidence.js';
const entry={fact_id:'TEST-FACT-0001',evidence_id:'TEST-EVID-0001',document_sha256:'a'.repeat(64),folio:1,direction:'SUPPORT',source:'SYNTHETIC_FIXTURE'};
const matrix=(entries)=>JSON.stringify({schema:'FABLE_FS_MATRIX_V1',entries});
test('FS evidence identifies contradiction without certifying truth',()=>{
 const result=assessMatrix(matrix([entry,{...entry,evidence_id:'TEST-EVID-0002',direction:'CONTRADICT'}]));
 assert.deepEqual(result,[{fact_id:entry.fact_id,support:1,contradict:1,status:'CONFLICT',verified:false}]);
 assert.equal(assessMatrix(matrix([])).length,0);
});
test('FS evidence rejects fabricated provenance, duplicate links and invalid folios',()=>{
 for(const bad of [[entry,entry],[{...entry,source:'VERIFIED'}],[{...entry,folio:0}],[{...entry,document_sha256:'bad'}],[{...entry,case_id:'TEST-FS-0002'}],[{...entry,evidence_id:'REAL-0001'}]])assert.throws(()=>canonicalMatrix(matrix(bad)));
});
