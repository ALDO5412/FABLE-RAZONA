import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assemblePdfObservations } from '../src/memory-v2/paicp/paicp-observations.mjs';

const h = n => n.toString(16).padStart(64,'0');
const auth = {sourceSha256:h(1),expectedPhysicalPages:4,language:'eng',renderDpi:200};
const doc = (firstOrdinal,pages, changes={}) => ({...auth,schema:'PAICP-PDF-OBSERVATIONS/1',accredited:false,firstOrdinal,pages,...changes});
const page = (ordinal,changes={}) => ({ordinal,status:'NATIVE_CANDIDATE',reviewRequired:true,
  renderSha256:h(ordinal+20),textSha256:h(ordinal+10),printedFolioCandidate:null,folioAmbiguous:false,nativeTextWarning:false,...changes});
const pending = (ordinal,changes={}) => ({ordinal,status:'EXTRACTION_PENDING',reviewRequired:true,
  errorCode:'TESSERACT_TIMEOUT',renderSha256:h(ordinal+20),...changes});
const chunk = doc(1,[page(1),page(2),page(3)]);
const run = (...r) => assemblePdfObservations(auth,r);
test('a completed prefix is never the physical denominator',()=>{
  const result=run(chunk);
  assert.equal(result.complete,false);
  assert.deepEqual(result.gaps,[{code:'OBSERVATION_PAGE_MISSING',ordinal:4}]);
});
test('late OCR timeout leaves its exact ordinal pending',()=>{
  const result=run(chunk,doc(4,[pending(4)]));
  assert.equal(result.complete,false);
  assert.deepEqual(result.gaps,[{code:'OBSERVATION_EXTRACTION_PENDING',ordinal:4}]);
});
test('matching retry advances the same ordinal and does not create a second page',()=>{
  const result=run(chunk,doc(4,[pending(4)]),doc(4,[page(4)]),doc(4,[page(4)]));
  assert.equal(result.complete,true);
  assert.equal(result.accredited,false);
  assert.deepEqual(result.pages.map(x=>x.ordinal),[1,2,3,4]);
});
test('retry with a different visual fingerprint conflicts',()=>{
  const result=run(chunk,doc(4,[pending(4)]),doc(4,[page(4,{renderSha256:h(555)})]));
  assert.ok(result.gaps.some(x=>x.code==='OBSERVATION_PAGE_CONFLICT'));
  assert.equal(result.complete,false);
});
test('changed OCR result cannot silently overwrite prior extraction',()=>{
  const result=run(chunk,doc(4,[page(4)]),doc(4,[page(4,{textSha256:h(555)})]));
  assert.equal(result.complete,false);
  assert.equal(result.pages[3].textSha256,page(4).textSha256);
});
test('different document hash cannot be combined',()=>{
  const result=run(chunk,doc(4,[page(4)],{sourceSha256:h(33)}));
  assert.equal(result.complete,false);
  assert.equal(result.gaps[0].code,'OBSERVATION_CHUNK_INVALID');
});
test('a sidecar cannot shrink the trusted physical page universe',()=>{
  const result=run(doc(1,[page(1),page(2),page(3)],{expectedPhysicalPages:3}));
  assert.equal(result.complete,false);
  assert.equal(result.pages.length,0);
});
test('alternative language configuration cannot overwrite a chunk',()=>{
  assert.equal(run(chunk,doc(4,[page(4)],{language:'spa'})).complete,false);
});
test('renumbered printed folio is not used to fill a physical page',()=>{
  const result=run(chunk,doc(4,[page(3,{printedFolioCandidate:'4'})]));
  assert.equal(result.complete,false);
  assert.equal(result.gaps[0].code,'OBSERVATION_PAGE_INVALID');
});
test('visual-only page is included as a candidate and requires human review',()=>{
  const result=run(chunk,doc(4,[page(4,{status:'VISUAL_REVIEW_REQUIRED',ocrRotation:0,
    ocrWordCount:0,ocrLowConfidenceWords:0})]));
  assert.equal(result.complete,true);
  assert.equal(result.pages[3].reviewRequired,true);
  assert.equal(result.pages[3].printedFolioCandidate,null);
  assert.equal(result.accredited,false);
});
test('forged review status is not an extractor observation',()=>{
  assert.equal(run(chunk,doc(4,[page(4,{status:'OCR_VERIFIED'})])).complete,false);
});
test('OCR claimed with zero words is invalid rather than reviewed',()=>{
  const result=run(chunk,doc(4,[page(4,{status:'OCR_CANDIDATE',ocrRotation:0,
    ocrWordCount:0,ocrLowConfidenceWords:0})]));
  assert.equal(result.complete,false);
});
