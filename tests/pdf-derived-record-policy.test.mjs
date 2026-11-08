import test from "node:test";
import assert from "node:assert/strict";
import {normalizeDerivedPdfRecord} from "../src/pdf-derived-record-policy.js";
test("derived PDF record drops inherited signature claims",()=>{
 const r=normalizeDerivedPdfRecord({artifactType:"DERIVED_PDF",derivedSha256:"a".repeat(64),
  signatureStatus:"VALID",verified:true,signer:"original",originalSignature:{status:"VALID"},signature:{status:"VALID"}});
 assert.equal(r.signatureStatus,"NOT_VERIFIED");assert.equal(r.verified,false);
 assert.equal(r.signature.status,"NOT_VERIFIED");assert.equal(r.requiresNewVerification,true);
 assert.equal("signer" in r,false);assert.equal("originalSignature" in r,false);
});
test("derived PDF record rejects malformed hash",()=>{
 assert.throws(()=>normalizeDerivedPdfRecord({artifactType:"DERIVED_PDF",derivedSha256:"invalid"}),/DERIVED_HASH_REQUIRED/);
});
