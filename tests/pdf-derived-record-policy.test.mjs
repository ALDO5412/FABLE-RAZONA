import test from "node:test";
import assert from "node:assert/strict";
import {normalizeDerivedPdfRecord,assertSafeDerivedPdfState} from "../src/pdf-derived-record-policy.js";
const hash="a".repeat(64);
test("canonical derived PDF record never inherits original signature",()=>{
 const record=normalizeDerivedPdfRecord({artifactType:"DERIVED_PDF",derivedSha256:hash,originalSha256:"b".repeat(64)});
 assert.equal(record.signature.status,"NOT_VERIFIED");
 assert.equal(record.signature.inheritedFromOriginal,false);
 assert.equal(record.requiresNewVerification,true);
 assert.equal(record.verified,false);
 assert.equal(assertSafeDerivedPdfState({nested:[record]}),true);
});
test("rejects malformed hash",()=>{
 assert.throws(()=>normalizeDerivedPdfRecord({artifactType:"DERIVED_PDF",derivedSha256:"invalid"}));
});
test("rejects inherited and nested signature claims at storage boundary",()=>{
 assert.throws(()=>normalizeDerivedPdfRecord({artifactType:"DERIVED_PDF",derivedSha256:hash,signatureStatus:"VALID"}),/UNTRUSTED/);
 assert.throws(()=>assertSafeDerivedPdfState({data:{artifactType:"DERIVED_PDF",derivedSha256:hash,signature:{status:"VALID"}}}));
});
