// Cryptographic integrity attestation for a DERIVED PDF, NOT a PDF/PAdES signature verifier.
// Trust must be established independently by the caller. Never converts a PDF signature to VALID.
import {derivedSignatureMetadata} from "./pdf-signature-policy.js";
const hex = bytes => Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
export async function verifyDerivedAttestation(pdfBytes,attestation,publicKey) {
  const bytes=pdfBytes instanceof Uint8Array?pdfBytes:new Uint8Array(pdfBytes);
  const digest=hex(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)));
  const unverified=derivedSignatureMetadata({},digest);
  if(!attestation || attestation.purpose!=="FABLE_DERIVED_PDF_ATTESTATION_V1" ||
     attestation.sha256!==digest || attestation.algorithm!=="ECDSA_P256_SHA256" ||
     typeof attestation.signatureBase64!=="string" || !publicKey)
    return {pdfSignature:unverified,attestationVerified:false};
  try {
    const binary=atob(attestation.signatureBase64);
    const signature=Uint8Array.from(binary,c=>c.charCodeAt(0));
    const payload=new TextEncoder().encode("FABLE_DERIVED_PDF_ATTESTATION_V1\n"+digest);
    const valid=await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},publicKey,signature,payload);
    return {pdfSignature:unverified,attestationVerified:valid};
  }catch{return {pdfSignature:unverified,attestationVerified:false};}
}
