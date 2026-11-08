// Strict, fail-closed policy for derived PDF records and nested JSON state.
// A derived PDF can carry only explicitly allowlisted metadata; signature claims
// are always regenerated from the DERIVED hash, never copied from the original.
import {derivedSignatureMetadata} from "./pdf-signature-policy.js";
const allowed=new Set(["artifactType","derivedSha256","originalSha256","artifactId","filename","mimeType"]);
const sha=/^[a-f0-9]{64}$/;
export function normalizeDerivedPdfRecord(record) {
 if(!record || typeof record!=="object" || Array.isArray(record) ||
    record.artifactType!=="DERIVED_PDF" || !sha.test(record.derivedSha256||""))
   throw new TypeError("INVALID_DERIVED_PDF_RECORD");
 if(Object.keys(record).some(key=>!allowed.has(key)))
   throw new TypeError("DERIVED_PDF_UNTRUSTED_METADATA");
 const signature=derivedSignatureMetadata({},record.derivedSha256);
 const safe={artifactType:"DERIVED_PDF",derivedSha256:record.derivedSha256};
 for(const key of ["originalSha256","artifactId","filename","mimeType"]) {
   if(Object.hasOwn(record,key)) {
     if(typeof record[key]!=="string" || record[key].length>256) throw new TypeError("INVALID_DERIVED_PDF_FIELD");
     safe[key]=record[key];
   }
 }
 return Object.freeze({...safe,signature,signatureStatus:"NOT_VERIFIED",requiresNewVerification:true,verified:false});
}
// Storage/API boundary: reject rather than silently rewrite signed ledger content.
// This guards recognized PDF derivative records even when deeply nested.
export function assertSafeDerivedPdfState(value,depth=0) {
 if(depth>32) throw new TypeError("PDF_METADATA_DEPTH_EXCEEDED");
 if(value===null || typeof value!=="object") return true;
 if(Array.isArray(value)){for(const item of value)assertSafeDerivedPdfState(item,depth+1);return true;}
 if(value.artifactType==="DERIVED_PDF" || value.artifactType==="DERIVED_UNVERIFIED") {
   const input={};
   for(const key of allowed) if(Object.hasOwn(value,key)) input[key]=value[key];
   const normalized=normalizeDerivedPdfRecord(input);
   // Require canonical record on ingress; normalizer is for creating new records.
   if(Object.keys(value).length!==Object.keys(normalized).length || Object.keys(value).some(k=>JSON.stringify(value[k])!==JSON.stringify(normalized[k])))
     throw new TypeError("NONCANONICAL_DERIVED_PDF_METADATA");
   return true;
 }
 for(const v of Object.values(value))assertSafeDerivedPdfState(v,depth+1);
 return true;
}
