/** Structural PAICP M01 coverage over a separately authenticated inventory.
 * Receipts are opaque references resolved by the authorized host; comparing
 * declarations here neither verifies source bytes nor judges OCR accuracy.
 */
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/;
const SHA = /^[a-f0-9]{64}$/;
const has = (x,k) => Object.prototype.hasOwnProperty.call(x,k);
const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
const id = x => typeof x === 'string' && ID.test(x);
const sha = x => typeof x === 'string' && SHA.test(x);
const count = (x,limit) => Number.isSafeInteger(x) && x > 0 && x <= limit;
const folio = x => x === null || (typeof x === 'string' && x === x.trim() && /^[0-9A-Za-zÁÉÍÓÚáéíóúÑñ /_.:-]{1,64}$/u.test(x));
const scope = (d,p) => JSON.stringify(p === undefined ? [d] : [d,p]);
const pair = (a,b) => JSON.stringify([a,b].sort());
const MAX_DOCS=10_000, MAX_PAGES=100_000, MAX_DUPLICATES=200_000;

export function assessDocumentCoverage(input = {}) {
  if (!object(input)) input={};
  const {inventory:i,reviews,duplicateReview:dr}=input;
  const gaps=[], counts={expectedDocuments:null, expectedPages:null, inventoryDocuments:0,
    inventoryPages:0, inventoriedDocuments:0, reviewedPages:0,
    exactDuplicateGroups:0, partialDuplicateCandidates:0};
  const gap = (code, documentId, ordinal) => gaps.push({code,...(documentId===undefined?{}:{documentId}),...(ordinal===undefined?{}:{ordinal})});
  const fail = () => ({complete:false,inventoryComplete:false,counts,gaps});
  if (!object(i) || !id(i.inventoryId) || !id(i.sourceVersion) || !sha(i.sourceSha256) ||
      !id(i.authorityReceiptRef) || !count(i.expectedDocumentCount,MAX_DOCS) ||
      !count(i.expectedPageCount,MAX_PAGES) || !Array.isArray(i.documents) ||
      i.documents.length > MAX_DOCS) {
    gap('INVENTORY_AUTHORITY_OR_UNIVERSE_MISSING'); return fail();
  }
  counts.expectedDocuments=i.expectedDocumentCount; counts.expectedPages=i.expectedPageCount;
  const docs=new Map(), pages=new Map(), groups=new Map();
  const addHash=(kind,hash,key)=>{const k=kind+':'+hash;
    if(!groups.has(k)) groups.set(k,[]);
    groups.get(k).push(key);
  };
  let declaredPhysicalPages=0;
  for (const d of i.documents) {
    if (!object(d) || !id(d.documentId) || !sha(d.sha256) || !Array.isArray(d.pages) ||
        d.pages.length===0 || d.pages.length > MAX_PAGES || docs.has(d.documentId)) {
      gap('INVENTORY_DOCUMENT_INVALID_OR_REPEATED'); continue;
    }
    declaredPhysicalPages+=d.pages.length;
    if (declaredPhysicalPages>MAX_PAGES) { gap('INVENTORY_RESOURCE_LIMIT'); return fail(); }
    docs.set(d.documentId,d);
    addHash('DOCUMENT',d.sha256,scope(d.documentId));
    const physicalOrdinals=new Set();
    for (const p of d.pages) {
      if (!object(p) || !count(p.ordinal,d.pages.length) || physicalOrdinals.has(p.ordinal) ||
          !sha(p.sha256) || !has(p,'printedFolio') || !folio(p.printedFolio)) {
        gap('INVENTORY_PAGE_INVALID_OR_REPEATED',d.documentId); continue;
      }
      physicalOrdinals.add(p.ordinal);
      const key=scope(d.documentId,p.ordinal);
      pages.set(key,p);
      addHash('PAGE',p.sha256,key);
    }
  }
  counts.inventoryDocuments=docs.size; counts.inventoryPages=pages.size;
  if (docs.size!==i.expectedDocumentCount || pages.size!==i.expectedPageCount) gap('INVENTORY_COUNT_MISMATCH');
  const inventoryComplete=gaps.length===0;

  const actual=new Map();
  if(!Array.isArray(reviews)||reviews.length>MAX_DOCS) gap('DOCUMENT_REVIEWS_MISSING');
  else for (const r of reviews) {
    if(!object(r)||!id(r.documentId)||!docs.has(r.documentId)||actual.has(r.documentId)) {
      gap('DOCUMENT_REVIEW_UNKNOWN_OR_REPEATED'); continue;
    }
    actual.set(r.documentId,r);
  }
  for(const [d,original] of docs) {
    const r=actual.get(d);
    if(!r) {gap('DOCUMENT_REVIEW_MISSING',d);continue;}
    if (r.sha256!==original.sha256 || r.sourceVersion!==i.sourceVersion ||
        !object(r.original) || r.original.sha256!==original.sha256 || !id(r.original.ref) ||
        !id(r.integrityReceiptRef) || !id(r.classificationRef) || !id(r.indexRef)) {
      gap('DOCUMENT_INTEGRITY_OR_INDEX_UNCONFIRMED',d);continue;
    }
    counts.inventoriedDocuments++;
    const reviewed=new Set();
    if(!Array.isArray(r.pages)||r.pages.length>original.pages.length) {
      gap('DOCUMENT_PAGE_REVIEWS_INVALID',d);continue;
    }
    for(const p of r.pages) {
      if(!object(p)||!count(p.ordinal,original.pages.length)||reviewed.has(p.ordinal)) {
        gap('PAGE_REVIEW_UNKNOWN_OR_REPEATED',d);continue;
      }
      reviewed.add(p.ordinal);
      const expected=pages.get(scope(d,p.ordinal));
      if(!expected||p.sha256!==expected.sha256||!has(p,'printedFolio')||p.printedFolio!==expected.printedFolio||
          !id(p.folioReviewRef)||!id(p.reviewRef)||p.reviewStatus!=='EXAMINED'||
          !['NATIVE_TEXT_VERIFIED','OCR_VERIFIED','OCR_CORRECTED_VERIFIED','NON_TEXT_VISUALLY_REVIEWED'].includes(p.textStatus)||
          !id(p.textReviewRef)||(p.textStatus==='OCR_CORRECTED_VERIFIED'&&!id(p.correctionRef))) {
        gap('PAGE_INTEGRITY_FOLIO_OR_REVIEW_PENDING',d,p.ordinal);continue;
      }
      counts.reviewedPages++;
    }
    for(const p of original.pages) if(object(p)&&count(p.ordinal,original.pages.length)&&!reviewed.has(p.ordinal))
      gap('PAGE_REVIEW_MISSING',d,p.ordinal);
  }

  const expectedExact = new Map();
  for(const [h,members] of groups) if(members.length>1) {
    counts.exactDuplicateGroups++;
    expectedExact.set(h,members.slice().sort());
  }
  if (!object(dr) || dr.inventorySourceSha256!==i.sourceSha256 || !object(dr.partialScan) ||
      !id(dr.partialScan.scanReceiptRef) || !id(dr.partialScan.scannerVersion) ||
      !sha(dr.partialScan.policySha256) || !Array.isArray(dr.exactGroups) || !Array.isArray(dr.partialCandidates) ||
      dr.exactGroups.length>MAX_DUPLICATES||dr.partialCandidates.length>MAX_DUPLICATES) {
    gap('DUPLICATE_SCAN_OR_INVENTORY_BINDING_MISSING');
  } else {
    const memberKey = (r,k) => object(r)&&id(r.documentId)&&docs.has(r.documentId) ?
      (k==='DOCUMENT'&& !has(r,'ordinal') ? scope(r.documentId) :
       k==='PAGE'&&count(r.ordinal,MAX_PAGES)&&pages.has(scope(r.documentId,r.ordinal)) ? scope(r.documentId,r.ordinal) : null) : null;
    const exactSeen=new Set();
    for(const g of dr.exactGroups) {
      if(!object(g)||!['DOCUMENT','PAGE'].includes(g.kind)||!sha(g.sha256)||!id(g.reviewReceiptRef)||!Array.isArray(g.members)) {
        gap('EXACT_DUPLICATE_REVIEW_INVALID');continue;
      }
      const k=g.kind+':'+g.sha256, want=expectedExact.get(k);
      if(!want||exactSeen.has(k)||g.members.length!==want.length||g.status!=='REVIEWED_SINGLE_EVIDENCE_FAMILY') {
        gap('EXACT_DUPLICATE_GROUP_WRONG_OR_REPEATED');continue;
      }
      const provided=g.members.map(m=>memberKey(m,g.kind));
      const keep=memberKey(g.canonical,g.kind);
      if(provided.some(x=>x===null)||!want.includes(keep)||
          provided.sort().some((x,j)=>x!==want[j])) {
        gap('EXACT_DUPLICATE_MEMBERS_INCOMPLETE');continue;
      }
      exactSeen.add(k);
    }
    if(exactSeen.size!==expectedExact.size) gap('EXACT_DUPLICATE_GROUPS_UNRESOLVED');
    const partialSeen=new Set();
    counts.partialDuplicateCandidates=dr.partialCandidates.length;
    for(const c of dr.partialCandidates) {
      if(!object(c)||!id(c.reviewReceiptRef)||
          !['REVIEWED_DISTINCT','REVIEWED_OVERLAP_LINKED'].includes(c.status)) {
        gap('PARTIAL_DUPLICATE_PENDING');continue;
      }
      const left=memberKey(c.left,'PAGE'), right=memberKey(c.right,'PAGE');
      if(!left||!right||left===right||partialSeen.has(pair(left,right))||
          pages.get(left).sha256===pages.get(right).sha256||
          (c.status==='REVIEWED_OVERLAP_LINKED'&&!id(c.overlapExclusionRef))) {
        gap('PARTIAL_DUPLICATE_MAPPING_INVALID');continue;
      }
      partialSeen.add(pair(left,right));
    }
  }
  const complete = inventoryComplete && gaps.length===0 &&
    counts.inventoriedDocuments===counts.expectedDocuments && counts.reviewedPages===counts.expectedPages;
  return {complete,inventoryComplete,counts,gaps};
}

