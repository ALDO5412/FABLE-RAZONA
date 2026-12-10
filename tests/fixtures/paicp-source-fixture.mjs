export const caseId='TEST-CASE-SOURCE-SCAN';
export const render='b'.repeat(64);
export const source=(physicalPages=19)=>({provider:'GOOGLE_DRIVE',fileId:'TEST-DRIVE-FIXTURE',
 version:'9007199254740993',sha256:'a'.repeat(64),physicalPages,language:'spa+eng',renderDpi:200});
export const page=(ordinal,extra={})=>({ordinal,status:'NATIVE_CANDIDATE',reviewRequired:true,renderSha256:render,
 textSha256:'c'.repeat(64),printedFolioCandidate:String(ordinal),folioAmbiguous:false,nativeTextWarning:false,...extra});
export const pending=(ordinal)=>({ordinal,status:'EXTRACTION_PENDING',reviewRequired:true,renderSha256:render,errorCode:'TESSERACT_TIMEOUT'});
export const report=(s,first,pages)=>({schema:'PAICP-PDF-OBSERVATIONS/1',accredited:false,
 sourceSha256:s.sha256,expectedPhysicalPages:s.physicalPages,language:s.language,renderDpi:s.renderDpi,firstOrdinal:first,pages});
