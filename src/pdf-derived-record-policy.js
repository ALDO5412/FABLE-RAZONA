// Fail-closed boundary for metadata of PDF derivatives in storage/API/UI.
// Must be called by each storage or presentation route; not yet wired globally.
import {derivedSignatureMetadata} from "./pdf-signature-policy.js";
export function normalizeDerivedPdfRecord(record) {
 if(!record || typeof record!=="object" || Array.isArray(record) ||
    record.artifactType!=="DERIVED_PDF" || typeof record.derivedSha256!=="string")
   throw new TypeError("INVALID_DERIVED_PDF_RECORD");
 const signature=derivedSignatureMetadata({},record.derivedSha256);
 const {signature:ignored,signatureStatus:ignoredStatus,verified:ignoredVerified,
        signer:ignoredSigner,originalSignature:ignoredOriginal,...safe}=record;
 return Object.freeze({...safe,signature,signatureStatus:"NOT_VERIFIED",
   requiresNewVerification:true,verified:false});
}
