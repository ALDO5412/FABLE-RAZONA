import test from "node:test";
import assert from "node:assert/strict";
import {verifyDerivedAttestation} from "../src/pdf-derived-attestation.js";
const pdf=new TextEncoder().encode("%PDF-1.4\nsynthetic fixture\n%%EOF");
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
test("valid detached attestation verifies derived bytes, but NEVER validates PDF signature",async()=>{
 const keys=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
 const digest=await hash(pdf), payload=new TextEncoder().encode("FABLE_DERIVED_PDF_ATTESTATION_V1\n"+digest);
 const sig=new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},keys.privateKey,payload));
 const att={purpose:"FABLE_DERIVED_PDF_ATTESTATION_V1",sha256:digest,algorithm:"ECDSA_P256_SHA256",signatureBase64:Buffer.from(sig).toString("base64")};
 const result=await verifyDerivedAttestation(pdf,att,keys.publicKey);
 assert.equal(result.attestationVerified,true);
 assert.equal(result.pdfSignature.status,"NOT_VERIFIED");
 assert.equal(result.pdfSignature.requiresNewVerification,true);
 const changed=await verifyDerivedAttestation(new TextEncoder().encode("%PDF-1.4\ntampered\n%%EOF"),att,keys.publicKey);
 assert.equal(changed.attestationVerified,false);
 assert.equal(changed.pdfSignature.status,"NOT_VERIFIED");
});
test("missing attestation remains unverified",async()=>{
 const result=await verifyDerivedAttestation(pdf,null,null);
 assert.equal(result.attestationVerified,false);
 assert.equal(result.pdfSignature.status,"NOT_VERIFIED");
});
