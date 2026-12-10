/** Join offline extraction observations; these are not authenticated reviews. */
const HASH = /^[0-9a-f]{64}$/;
const LANGUAGE = /^[a-z]{3}(?:\+[a-z]{3}){0,2}$/;
const FOLIO = /^[0-9]{1,8}(?: ?[vr])?$/;
const ERR = /^(?:PDFTOTEXT|PDFTOPPM|TESSERACT)_(?:TIMEOUT|UNAVAILABLE|FAILED|OUTPUT_LIMIT)$|^(?:OCR_OUTPUT_INVALID|PAGE_OUTPUT_INVALID)$/;
const kind = new Set(['NATIVE_CANDIDATE','OCR_CANDIDATE','VISUAL_REVIEW_REQUIRED','EXTRACTION_PENDING']);
const obj = v => v && typeof v === 'object' && !Array.isArray(v);
const test = (r,v) => typeof v==='string' && r.test(v);
const num = (x,l,h) => Number.isSafeInteger(x)&&x>=l&&x<=h;

function normalize(page,ordinal) {
  if (!obj(page) || page.ordinal!==ordinal || !kind.has(page.status) || page.reviewRequired!==true) return null;
  const core = { ordinal, status:page.status, reviewRequired:true };
  if (page.status==='EXTRACTION_PENDING') {
    if (!test(ERR,page.errorCode) || (page.renderSha256!==undefined&&!test(HASH,page.renderSha256))) return null;
    return {...core,errorCode:page.errorCode,renderSha256:page.renderSha256??null};
  }
  if (!test(HASH,page.renderSha256)||!test(HASH,page.textSha256)||
      (page.printedFolioCandidate!==null&&!test(FOLIO,page.printedFolioCandidate))||
      typeof page.folioAmbiguous!=='boolean'||(page.folioAmbiguous&&page.printedFolioCandidate!==null)) return null;
  const observed={...core,renderSha256:page.renderSha256,textSha256:page.textSha256,
    printedFolioCandidate:page.printedFolioCandidate,folioAmbiguous:page.folioAmbiguous};
  if (page.status==='NATIVE_CANDIDATE') {
    return typeof page.nativeTextWarning==='boolean'?{...observed,nativeTextWarning:page.nativeTextWarning}:null;
  }
  const {ocrRotation,ocrWordCount,ocrLowConfidenceWords}=page;
  if (![0,90,180,270].includes(ocrRotation)||
      !num(ocrWordCount,page.status==='OCR_CANDIDATE'?1:0,page.status==='OCR_CANDIDATE'?100000:0)||
      !num(ocrLowConfidenceWords,0,ocrWordCount)) return null;
  return {...observed,ocrRotation,ocrWordCount,ocrLowConfidenceWords};
}

export const PDF_OBSERVATION_CHUNK_PAGES=16;
const validAuthority=a=>obj(a)&&test(HASH,a.sourceSha256)&&num(a.expectedPhysicalPages,1,100000)&&
 test(LANGUAGE,a.language)&&a.renderDpi===200;
function validChunk(b,{sourceSha256,expectedPhysicalPages,language,renderDpi}) {
  return obj(b)&&b.schema==='PAICP-PDF-OBSERVATIONS/1'&&b.accredited===false&&
    b.sourceSha256===sourceSha256&&b.expectedPhysicalPages===expectedPhysicalPages&&
    b.language===language&&b.renderDpi===renderDpi&&
    num(b.firstOrdinal,1,expectedPhysicalPages)&&Array.isArray(b.pages)&&
    num(b.pages.length,1,PDF_OBSERVATION_CHUNK_PAGES)&&b.firstOrdinal+b.pages.length-1<=expectedPhysicalPages;
}
/** Validate only this batch; no scan of the unsubmitted physical page universe. */
export function normalizePdfObservationChunk(authority,report) {
 if(!validAuthority(authority)||!validChunk(report,authority))return null;
 const pages=[];
 for(let j=0;j<report.pages.length;j++){
  const p=normalize(report.pages[j],report.firstOrdinal+j);
  if(!p)return null;
  pages.push(p);
 }
 return pages;
}

export function assemblePdfObservations(authority, reports) {
  if (!validAuthority(authority)||
      !Array.isArray(reports)||reports.length>100000) {
    return {accredited:false,complete:false,pages:[],gaps:[{code:'OBSERVATION_UNIVERSE_INVALID'}]};
  }
  const {expectedPhysicalPages}=authority;
  const byOrdinal = new Map(), gaps=[];
  let submitted=0;
  for (const b of reports) {
    if (!validChunk(b,authority)) {
      gaps.push({code:'OBSERVATION_CHUNK_INVALID'}); continue;
    }
    submitted+=b.pages.length;
    if (submitted>expectedPhysicalPages*4)
      return {accredited:false,complete:false,pages:[],gaps:[{code:'OBSERVATION_ATTEMPT_LIMIT'}]};
    for (let j=0;j<b.pages.length;j++) {
      const ordinal=b.firstOrdinal+j, p=normalize(b.pages[j],ordinal);
      if (!p) {gaps.push({code:'OBSERVATION_PAGE_INVALID',ordinal}); continue;}
      const old=byOrdinal.get(ordinal);
      if (!old) {byOrdinal.set(ordinal,p);continue;}
      if (JSON.stringify(old)===JSON.stringify(p)) continue;
      if (old.status==='EXTRACTION_PENDING' &&
          (!old.renderSha256||old.renderSha256===p.renderSha256)) {
        byOrdinal.set(ordinal,p);continue;
      }
      gaps.push({code:'OBSERVATION_PAGE_CONFLICT',ordinal});
    }
  }
  for (let ordinal=1;ordinal<=expectedPhysicalPages;ordinal++) {
    const p=byOrdinal.get(ordinal);
    if (!p||p.status==='EXTRACTION_PENDING')
      gaps.push({code:p?'OBSERVATION_EXTRACTION_PENDING':'OBSERVATION_PAGE_MISSING',ordinal});
  }
  return {accredited:false,complete:gaps.length===0,pages:[...byOrdinal.values()].sort((a,b)=>a.ordinal-b.ordinal),gaps};
}
