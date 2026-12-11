import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessDocumentCoverage} from '../src/memory-v2/paicp/paicp-coverage.mjs';

const h=x=>x.repeat(64);
const member=(documentId,ordinal)=>({documentId,...(ordinal===undefined?{}:{ordinal})});
const original=(documentId,sha256,pages)=>({documentId,sha256,pages});
const page=(ordinal,sha256,printedFolio)=>({ordinal,sha256,printedFolio});
const fixture=()=>{
 const documents=[original('a',h('1'),[page(1,h('2'),'101'),page(2,h('3'),null)]),
                  original('b',h('4'),[page(1,h('5'),'400 v')])];
 return {inventory:{inventoryId:'inv',sourceVersion:'v1',sourceSha256:h('a'),authorityReceiptRef:'inv-proof',
                     expectedDocumentCount:2,expectedPageCount:3,documents},
         reviews:documents.map(d=>({documentId:d.documentId,sha256:d.sha256,sourceVersion:'v1',
            original:{sha256:d.sha256,ref:'original-'+d.documentId}, integrityReceiptRef:'integrity-'+d.documentId,
            classificationRef:'class-'+d.documentId,indexRef:'index-'+d.documentId,
            pages:d.pages.map((p,j)=>({...p,reviewStatus:'EXAMINED',folioReviewRef:'folio-'+j,
                    reviewRef:'page-'+j,textStatus:'NATIVE_TEXT_VERIFIED',textReviewRef:'text-'+j}))})),
         duplicateReview:{inventorySourceSha256:h('a'),partialScan:{scannerVersion:'v1',scanReceiptRef:'scan',
           policySha256:h('8')},exactGroups:[],partialCandidates:[]}};
};
const tests=[
 ['zero documents is not a valid declared universe', x=>x.inventory.expectedDocumentCount=0,'INVENTORY_AUTHORITY_OR_UNIVERSE_MISSING'],
 ['zero pages is not a valid declared universe', x=>x.inventory.expectedPageCount=0,'INVENTORY_AUTHORITY_OR_UNIVERSE_MISSING'],
 ['noninteger page universe', x=>x.inventory.expectedPageCount=3.5,'INVENTORY_AUTHORITY_OR_UNIVERSE_MISSING'],
 ['missing authority receipt', x=>delete x.inventory.authorityReceiptRef,'INVENTORY_AUTHORITY_OR_UNIVERSE_MISSING'],
 ['unbound source inventory hash', x=>x.inventory.sourceSha256='a','INVENTORY_AUTHORITY_OR_UNIVERSE_MISSING'],
 ['no source version', x=>delete x.inventory.sourceVersion,'INVENTORY_AUTHORITY_OR_UNIVERSE_MISSING'],
 ['inventory id invalid', x=>x.inventory.inventoryId='../broken','INVENTORY_AUTHORITY_OR_UNIVERSE_MISSING'],
 ['nonarray document inventory', x=>x.inventory.documents={},'INVENTORY_AUTHORITY_OR_UNIVERSE_MISSING'],
 ['missing inventoried document', x=>x.inventory.documents.pop(),'INVENTORY_COUNT_MISMATCH'],
 ['declared expected page count larger than inventory', x=>x.inventory.expectedPageCount=4,'INVENTORY_COUNT_MISMATCH'],
 ['document without pages', x=>x.inventory.documents[0].pages=[],'INVENTORY_DOCUMENT_INVALID_OR_REPEATED'],
 ['duplicate document identity', x=>x.inventory.documents[1].documentId='a','INVENTORY_DOCUMENT_INVALID_OR_REPEATED'],
 ['document hash absence', x=>delete x.inventory.documents[0].sha256,'INVENTORY_DOCUMENT_INVALID_OR_REPEATED'],
 ['nonexistent physical ordinal', x=>x.inventory.documents[0].pages[1].ordinal=3,'INVENTORY_PAGE_INVALID_OR_REPEATED'],
 ['duplicate physical ordinal', x=>x.inventory.documents[0].pages[1].ordinal=1,'INVENTORY_PAGE_INVALID_OR_REPEATED'],
 ['missing per-page source hash', x=>delete x.inventory.documents[0].pages[0].sha256,'INVENTORY_PAGE_INVALID_OR_REPEATED'],
 ['unrecorded printed folio', x=>delete x.inventory.documents[0].pages[0].printedFolio,'INVENTORY_PAGE_INVALID_OR_REPEATED'],
 ['numeric printed folio ambiguity', x=>x.inventory.documents[0].pages[0].printedFolio=101,'INVENTORY_PAGE_INVALID_OR_REPEATED'],
 ['review list absent', x=>delete x.reviews,'DOCUMENT_REVIEWS_MISSING'],
 ['missing document review', x=>x.reviews.pop(),'DOCUMENT_REVIEW_MISSING'],
 ['document review from another universe', x=>x.reviews[0].documentId='unknown','DOCUMENT_REVIEW_UNKNOWN_OR_REPEATED'],
 ['duplicate document review must not double count', x=>x.reviews.push(x.reviews[0]),'DOCUMENT_REVIEW_UNKNOWN_OR_REPEATED'],
 ['review for wrong document byte hash', x=>x.reviews[0].sha256=h('b'),'DOCUMENT_INTEGRITY_OR_INDEX_UNCONFIRMED'],
 ['document review on old source version', x=>x.reviews[0].sourceVersion='old','DOCUMENT_INTEGRITY_OR_INDEX_UNCONFIRMED'],
 ['unpreserved original reference', x=>delete x.reviews[0].original,'DOCUMENT_INTEGRITY_OR_INDEX_UNCONFIRMED'],
 ['retained original ref points to wrong digest', x=>x.reviews[0].original.sha256=h('b'),'DOCUMENT_INTEGRITY_OR_INDEX_UNCONFIRMED'],
 ['unverified document integrity', x=>delete x.reviews[0].integrityReceiptRef,'DOCUMENT_INTEGRITY_OR_INDEX_UNCONFIRMED'],
 ['missing index', x=>delete x.reviews[0].indexRef,'DOCUMENT_INTEGRITY_OR_INDEX_UNCONFIRMED'],
 ['missing classification', x=>delete x.reviews[0].classificationRef,'DOCUMENT_INTEGRITY_OR_INDEX_UNCONFIRMED'],
 ['page review not array', x=>x.reviews[0].pages={},'DOCUMENT_PAGE_REVIEWS_INVALID'],
 ['missing reviewed page', x=>x.reviews[0].pages.pop(),'PAGE_REVIEW_MISSING'],
 ['duplicate reviewed physical ordinal', x=>x.reviews[0].pages[1].ordinal=1,'PAGE_REVIEW_UNKNOWN_OR_REPEATED'],
 ['wrong page byte hash', x=>x.reviews[0].pages[0].sha256=h('b'),'PAGE_INTEGRITY_FOLIO_OR_REVIEW_PENDING'],
 ['copy physical ordinal into printed folio rejected', x=>x.reviews[0].pages[0].printedFolio='1','PAGE_INTEGRITY_FOLIO_OR_REVIEW_PENDING'],
 ['no verified folio mapping receipt', x=>delete x.reviews[0].pages[0].folioReviewRef,'PAGE_INTEGRITY_FOLIO_OR_REVIEW_PENDING'],
 ['page read claimed pending', x=>x.reviews[0].pages[0].reviewStatus='PENDING','PAGE_INTEGRITY_FOLIO_OR_REVIEW_PENDING'],
 ['no page review evidence', x=>delete x.reviews[0].pages[0].reviewRef,'PAGE_INTEGRITY_FOLIO_OR_REVIEW_PENDING'],
 ['OCR raw output is not a verified review', x=>x.reviews[0].pages[0].textStatus='OCR_RAW','PAGE_INTEGRITY_FOLIO_OR_REVIEW_PENDING'],
 ['OCR correction needs a correction receipt', x=>x.reviews[0].pages[0].textStatus='OCR_CORRECTED_VERIFIED','PAGE_INTEGRITY_FOLIO_OR_REVIEW_PENDING'],
 ['text review ref absent', x=>delete x.reviews[0].pages[0].textReviewRef,'PAGE_INTEGRITY_FOLIO_OR_REVIEW_PENDING'],
 ['duplicates omitted entirely', x=>delete x.duplicateReview,'DUPLICATE_SCAN_OR_INVENTORY_BINDING_MISSING'],
 ['duplicate scanner certified wrong inventory', x=>x.duplicateReview.inventorySourceSha256=h('b'),'DUPLICATE_SCAN_OR_INVENTORY_BINDING_MISSING'],
 ['partial scanner no policy digest', x=>delete x.duplicateReview.partialScan.policySha256,'DUPLICATE_SCAN_OR_INVENTORY_BINDING_MISSING'],
 ['partial scanner no trace', x=>delete x.duplicateReview.partialScan.scanReceiptRef,'DUPLICATE_SCAN_OR_INVENTORY_BINDING_MISSING'],
 ['exact page duplicates mathematically detected', x=>{x.inventory.documents[1].pages[0].sha256=h('2');x.reviews[1].pages[0].sha256=h('2')},'EXACT_DUPLICATE_GROUPS_UNRESOLVED'],
 ['exact document duplicates mathematically detected', x=>{x.inventory.documents[1].sha256=h('1');x.reviews[1].sha256=h('1');x.reviews[1].original.sha256=h('1')},'EXACT_DUPLICATE_GROUPS_UNRESOLVED'],
 ['injected exact group for unrelated pages', x=>x.duplicateReview.exactGroups.push({kind:'PAGE',sha256:h('2'),status:'REVIEWED_SINGLE_EVIDENCE_FAMILY',canonical:member('a',1),members:[member('a',1),member('b',1)],reviewReceiptRef:'exact'}),'EXACT_DUPLICATE_GROUP_WRONG_OR_REPEATED'],
 ['unreviewed partial overlap', x=>x.duplicateReview.partialCandidates.push({left:member('a',1),right:member('b',1),status:'PENDING',reviewReceiptRef:'review'}),'PARTIAL_DUPLICATE_PENDING'],
 ['self partial overlap', x=>x.duplicateReview.partialCandidates.push({left:member('a',1),right:member('a',1),status:'REVIEWED_DISTINCT',reviewReceiptRef:'review'}),'PARTIAL_DUPLICATE_MAPPING_INVALID'],
 ['partial overlap to nonexistent page', x=>x.duplicateReview.partialCandidates.push({left:member('a',1),right:member('b',2),status:'REVIEWED_DISTINCT',reviewReceiptRef:'review'}),'PARTIAL_DUPLICATE_MAPPING_INVALID'],
 ['no exclusion link for reviewed overlap', x=>x.duplicateReview.partialCandidates.push({left:member('a',1),right:member('b',1),status:'REVIEWED_OVERLAP_LINKED',reviewReceiptRef:'review'}),'PARTIAL_DUPLICATE_MAPPING_INVALID'],
 ['mirrored overlap pair cannot count twice', x=>{const p={left:member('a',1),right:member('b',1),status:'REVIEWED_DISTINCT',reviewReceiptRef:'review'};x.duplicateReview.partialCandidates.push(p,{...p,left:p.right,right:p.left})},'PARTIAL_DUPLICATE_MAPPING_INVALID'],
];
for (const [name,alter,code] of tests) test(name,()=>{
 const x=fixture();alter(x);
 const r=assessDocumentCoverage(x);
 assert.equal(r.complete,false);
 assert.ok(r.gaps.some(g=>g.code===code),JSON.stringify(r.gaps));
});
test('non-object input fail closed without fabricating percentages',()=>{
 const r=assessDocumentCoverage(null);
 assert.equal(r.complete,false);
 assert.equal(r.counts.expectedPages,null);
 assert.equal(r.counts.reviewedPages,0);
});
test('valid native and explicitly unfoliated pages cover the declared universe',()=>{
 const r=assessDocumentCoverage(fixture());
 assert.equal(r.complete,true);
 assert.equal(r.inventoryComplete,true);
 assert.equal(r.counts.reviewedPages,3);
 assert.equal(r.counts.inventoriedDocuments,2);
});
test('valid visual-only review accounts for a non-text page',()=>{
 const x=fixture();x.reviews[0].pages[1].textStatus='NON_TEXT_VISUALLY_REVIEWED';
 assert.equal(assessDocumentCoverage(x).complete,true);
});
test('verified OCR and correction receipts both permitted',()=>{
 const x=fixture();x.reviews[0].pages[0].textStatus='OCR_VERIFIED';
 Object.assign(x.reviews[0].pages[1],{textStatus:'OCR_CORRECTED_VERIFIED',correctionRef:'correction'});
 assert.equal(assessDocumentCoverage(x).complete,true);
});
test('exact duplicate members have been physically reviewed and linked to one evidence family',()=>{
 const x=fixture();x.inventory.documents[1].pages[0].sha256=h('2');x.reviews[1].pages[0].sha256=h('2');
 x.duplicateReview.exactGroups.push({kind:'PAGE',sha256:h('2'),status:'REVIEWED_SINGLE_EVIDENCE_FAMILY',
   canonical:member('a',1),members:[member('b',1),member('a',1)],reviewReceiptRef:'exact'});
 const r=assessDocumentCoverage(x);
 assert.equal(r.complete,true);
 assert.equal(r.counts.exactDuplicateGroups,1);
 assert.equal(r.counts.reviewedPages,3);
});
test('accepted overlap decision needs an exclusion reference and preserves both physical pages',()=>{
 const x=fixture();
 x.duplicateReview.partialCandidates=[{left:member('a',1),right:member('b',1),status:'REVIEWED_OVERLAP_LINKED',
                                  reviewReceiptRef:'review',overlapExclusionRef:'excluded-overlap'}];
 const r=assessDocumentCoverage(x);
 assert.equal(r.complete,true);
 assert.equal(r.counts.partialDuplicateCandidates,1);
 assert.equal(r.counts.reviewedPages,3);
});
test('complete inventory alone is never enough to assert complete coverage',()=>{
 const x=fixture();x.reviews[0].pages.pop();
 const r=assessDocumentCoverage(x);
 assert.equal(r.inventoryComplete,true);
 assert.equal(r.complete,false);
 assert.equal(r.counts.reviewedPages,2);
});
test('same printed folio in two documents does not collapse different physical ordinals',()=>{
 const x=fixture();x.inventory.documents[1].pages[0].printedFolio='101';x.reviews[1].pages[0].printedFolio='101';
 assert.equal(assessDocumentCoverage(x).counts.reviewedPages,3);
});

