// Centralized fail-closed signature policy for transformed PDF artifacts.
// No cryptographic PDF/CMS signature verification is implemented here.
export const UNVERIFIED_SIGNATURE = Object.freeze({
 status:"NOT_VERIFIED",requiresNewVerification:true,inheritedFromOriginal:false,
 verificationMethod:"NONE",verifiedArtifactSha256:null
});
export function derivedSignatureMetadata(original={},derivedSha256) {
 if(typeof derivedSha256!=="string" || !/^[0-9a-f]{64}$/.test(derivedSha256))
  throw new TypeError("DERIVED_HASH_REQUIRED");
 // Intentionally do not spread original: prevents signature inheritance and accidental status copying.
 return Object.freeze({...UNVERIFIED_SIGNATURE,verifiedArtifactSha256:null,derivedSha256});
}
export function canClaimSignatureValid(metadata,artifactSha256) {
 // A separate, independently audited cryptographic verifier must eventually issue
 // a bound attestation; until then there is no permitted success path.
 return false;
}
