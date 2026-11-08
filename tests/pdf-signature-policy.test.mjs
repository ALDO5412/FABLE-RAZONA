import test from "node:test";
import assert from "node:assert/strict";
import {derivedSignatureMetadata,canClaimSignatureValid} from "../src/pdf-signature-policy.js";
test("derived artifact never inherits original valid signature",()=>{
 const result=derivedSignatureMetadata({status:"VALID",verified:true,signer:"synthetic"}, "a".repeat(64));
 assert.equal(result.status,"NOT_VERIFIED");
 assert.equal(result.requiresNewVerification,true);
 assert.equal(result.inheritedFromOriginal,false);
 assert.equal(result.verifiedArtifactSha256,null);
 assert.equal("signer" in result,false);
 assert.equal(canClaimSignatureValid(result,"a".repeat(64)),false);
});
test("signature metadata requires valid derived SHA-256",()=>{
 assert.throws(()=>derivedSignatureMetadata({status:"VALID"},"bad"),/DERIVED_HASH_REQUIRED/);
});
