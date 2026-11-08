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

test("RPC-style encoded envelope preserves only canonical PDF derivative metadata",()=>{
 const canonical=normalizeDerivedPdfRecord({artifactType:"DERIVED_PDF",derivedSha256:hash});
 const envelope={schema_version:1,content:{attachments:[canonical]}};
 const encoded=Buffer.from(JSON.stringify(envelope)).toString("base64");
 const decoded=JSON.parse(Buffer.from(encoded,"base64").toString("utf8"));
 assert.equal(assertSafeDerivedPdfState(decoded.content),true);
 decoded.content.attachments[0].signature.status="VALID";
 assert.throws(()=>assertSafeDerivedPdfState(decoded.content),/NONCANONICAL/);
});
test("rejects nested forged signature and excessive nesting",()=>{
 const canonical=normalizeDerivedPdfRecord({artifactType:"DERIVED_PDF",derivedSha256:hash});
 assert.throws(()=>assertSafeDerivedPdfState({nested:[{...canonical,originalSignature:{verified:true}}]}));
 let deep=canonical;for(let i=0;i<34;i++)deep={next:deep};
 assert.throws(()=>assertSafeDerivedPdfState(deep),/DEPTH_EXCEEDED/);
});
