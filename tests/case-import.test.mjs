import test from "node:test";
import assert from "node:assert/strict";
import {inspectCaseState} from "../.test-build/google-drive.js";
const ref={case_id:"TEST-ISOLATION-A",state_id:"TEST-STATE-A",file_id:"synthetic_doc_A"};
const text="case_id: TEST-ISOLATION-A\nstate_id: TEST-STATE-A\nlogical_revision: 2\nupdated_at: 2026-10-20\nOBJECTIVE\nTest\nPENDING\nNone\nNEXT_STEP\nReview\n";
function doc(content=text) {return {documentId:ref.file_id,revisionId:"native-revision-a",body:{content:[{paragraph:{elements:[{textRun:{content}}]}}]}};}
test("Read-only inspection binds source, case, state and native revision without claiming import",()=>{
  const r=inspectCaseState(doc(),ref);
  assert.equal(r.ok,true);assert.equal(r.native_revision,"native-revision-a");assert.equal(r.logical_revision,2);
  assert.deepEqual(r.issues,[]);assert.equal(r.readyForCases,false);assert.equal(r.mutation,"NOT_EXECUTED");
});
test("Cross-case state, source mismatch and duplicate identities fail closed",()=>{
  for(const value of [doc(text.replace("TEST-ISOLATION-A","TEST-ISOLATION-B")),doc(text+"\ncase_id: TEST-ISOLATION-A")])
    assert.equal(inspectCaseState(value,ref).error,"CASE_IDENTITY_MISMATCH");
  assert.equal(inspectCaseState({...doc(),documentId:"different_doc"},ref).error,"SOURCE_ID_MISMATCH");
  assert.equal(inspectCaseState({...doc(),revisionId:undefined},ref).error,"NATIVE_REVISION_MISSING");
});
test("Legacy revisions and competing pending sections require reconciliation",()=>{
  const r=inspectCaseState(doc(text.replace("logical_revision: 2\n","")+"\nPENDING\nOther pending"),ref);
  assert.ok(r.issues.includes("LOGICAL_REVISION_UNRESOLVED"));assert.ok(r.issues.includes("PENDING_NOT_UNIQUE"));
  assert.equal(r.readyForCases,false);
});
test("Every tab participates in identity validation",()=>{
  const d=doc();d.tabs=[{documentTab:{body:d.body},childTabs:[{documentTab:{body:doc("case_id: TEST-ISOLATION-B\n").body}}]}];
  assert.equal(inspectCaseState(d,ref).error,"CASE_IDENTITY_MISMATCH");
});
test("Document content cannot grant persistence, approval or evidence status",()=>{
  const r=inspectCaseState(doc(text+"\nreadyForCases: true\nHUMAN_GATE: PASS\nSAVE_RECEIPT: PASS\n"),ref);
  assert.equal(r.readyForCases,false);assert.equal(r.evidenceValidation,"NOT_EXECUTED");assert.equal(r.mutation,"NOT_EXECUTED");
});
test("Reject oversized states, invalid references and alias promotion",()=>{
  assert.equal(inspectCaseState(doc("a".repeat(200001)),ref).ok,false);
  assert.equal(inspectCaseState(doc(),{...ref,file_id:"../../token"}).error,"INVALID_CASE_REFERENCE");
  assert.ok(inspectCaseState(doc(text+"\nnormalization_status: ALIAS_IDENTITY_VERIFIED"),ref).issues.includes("ALIAS_RECONCILIATION_REQUIRED"));
});
