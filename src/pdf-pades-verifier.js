// Fail-closed gateway for future PDF/PAdES verification.
// This module never asserts VALID without an independently configured and authenticated
// specialist verification provider, and currently returns NOT_VERIFIED for every input.
// A detached integrity attestation is NOT a PDF/PAdES signature validation.
import {derivedSignatureMetadata} from "./pdf-signature-policy.js";
const sha256=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
export async function verifyPdfPades(pdfBytes,provider=null) {
 const bytes=pdfBytes instanceof Uint8Array?pdfBytes:new Uint8Array(pdfBytes);
 const digest=await sha256(bytes);
 const signature=derivedSignatureMetadata({},digest);
 // No trusted, audited PDF/PAdES provider is configured in this version.
 // Explicitly fail closed; do not treat detached ECDSA attestation as PDF signature.
 return Object.freeze({signature,verified:false,reason:"PADES_VERIFIER_NOT_CONFIGURED",readyForCases:false});
}
