import test from "node:test";
import assert from "node:assert/strict";
import {verifyPdfPades} from "../src/pdf-pades-verifier.js";
test("unconfigured PAdES verifier cannot assert signature validity",async()=>{
 const result=await verifyPdfPades(new TextEncoder().encode("%PDF-1.4\nsynthetic\n%%EOF"));
 assert.equal(result.verified,false);
 assert.equal(result.signature.status,"NOT_VERIFIED");
 assert.equal(result.signature.requiresNewVerification,true);
 assert.equal(result.reason,"PADES_VERIFIER_NOT_CONFIGURED");
 assert.equal(result.readyForCases,false);
});

test("even a caller-supplied provider cannot assert PAdES validity before integration",async()=>{
 const result=await verifyPdfPades(new TextEncoder().encode("%PDF-1.4\nsynthetic\n%%EOF"),async()=>({verified:true,status:"VALID"}));
 assert.equal(result.verified,false);
 assert.equal(result.signature.status,"NOT_VERIFIED");
 assert.equal(result.signature.requiresNewVerification,true);
});
