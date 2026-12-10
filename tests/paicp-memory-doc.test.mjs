import test from "node:test";
import assert from "node:assert/strict";
import { validateOriginalDocumentIndex as validate, DOC_INDEX_LIMITS } from "../src/memory-v2/paicp/paicp-memory-doc.mjs";
const context={case_id:"TEST-AUDIT01",test_only:true};
const sha=i=>i.toString(16).padStart(64,"0");
const page=(ordinal,printed_folio=String(ordinal))=>({ordinal,page_sha256:sha(ordinal),printed_folio,folio_state:"VERIFIED"});
const original=(id=1,pages=[page(1,"51"),page(2,"52")],page_count=3)=>({
 document_id:`TEST-DOC-AB${id}`,sha256:sha(100+id),original_ref:`originals/${sha(100+id)}`,page_count,pages});
const fiche=(override={})=>({fiche_id:"TEST-FICHE-C123",document_id:"TEST-DOC-AB1",ordinal:2,printed_folio:"52",
 relation:"SUPPORTS",fragment_sha256:sha(999),...override});
const make=(originals=[original()],fiches=[fiche()])=>({case_id:context.case_id,schema:1,originals,fiches});
const fault=(job,code)=>assert.throws(job,{code});
test("document indexed as pointers and unknown source/hash verification",()=>{
 const x=validate(make(),context);
 assert.equal(x.kind,"PAICP_TYPED_DOCUMENT_INDEX");
 assert.equal(x.document_coverage_verified,false);assert.equal(x.source_hashes_verified,false);
 assert.deepEqual(x.coverage,[{document_id:"TEST-DOC-AB1",declared_pages:3,indexed_pages:2,unresolved_folios:0,unindexed_pages:1}]);
 assert.deepEqual(x.value.fiches,[fiche()]);
});
test("index is normalized deterministically without modifying caller arrays",()=>{
 const x=make([original(2),original(1,[page(2,"52"),page(1,"51")])]);
 const normalized=validate(x,context).value;
 assert.deepEqual(normalized.originals.map(d=>d.document_id),["TEST-DOC-AB1","TEST-DOC-AB2"]);
 assert.deepEqual(normalized.originals[0].pages.map(d=>d.ordinal),[1,2]);
 assert.equal(x.originals[1].pages[0].ordinal,2);
});
test("synthetic gate requires host boolean",()=>fault(()=>validate(make(),{...context,test_only:"true"}),"PAICP_DOC_MEMORY_DISABLED"));
test("different case is denied even when structurally correct",()=>fault(()=>validate(make(),{...context,case_id:"TEST-OTHER1"}),"PAICP_DOC_SCOPE_INVALID"));
test("real case ID is outside the candidate boundary",()=>fault(()=>validate(make(),{...context,case_id:"RE-1625"}),"PAICP_DOC_SCOPE_INVALID"));
test("unknown schema is denied",()=>fault(()=>validate({...make(),schema:2},context),"PAICP_DOC_SCOPE_INVALID"));
test("an absent authoritative inventory is not a zero-gap acceptance",()=>fault(()=>validate(make([],[]),context),"PAICP_DOC_EMPTY_ORIGINALS"));
test("private locator is content-addressed exactly",()=>{
 for(const original_ref of ["https://other.invalid/restricted.pdf","../../test.pdf","originals/"+sha(999),"originals/"+sha(101)+"/x"])
  fault(()=>validate(make([{...original(),original_ref}]),context),"PAICP_DOC_ORIGINAL_INVALID");
});
test("raw/private lexical content cannot ride in the index",()=>{
 fault(()=>validate(make([{...original(),text:"arbitrary"}]),context),"PAICP_DOC_ORIGINAL_INVALID");
 fault(()=>validate(make([original()],[{...fiche(),text:"arbitrary"}]),context),"PAICP_DOC_FICHE_INVALID");
});
test("document IDs must be unique",()=>fault(()=>validate(make([original(),{...original(2),document_id:original().document_id}]),context),"PAICP_DOC_DUPLICATE_ID"));
test("exact duplicate originals cannot inflate the index under different IDs",()=>{
 fault(()=>validate(make([original(),{...original(),document_id:original(2).document_id}]),context),"PAICP_DOC_DUPLICATE_ORIGINAL");
});
test("empty page segments cannot report an original as indexed",()=>fault(()=>validate(make([original(1,[])],[]),context),"PAICP_DOC_PAGES_INVALID"));
test("ordinal cannot exceed manifest page count and is not the printed folio",()=>{
 fault(()=>validate(make([original(1,[page(4,"54")])],[]),context),"PAICP_DOC_PAGE_INVALID");
 assert.equal(validate(make(),context).value.fiches[0].printed_folio,"52");
});
test("duplicate ordinal is rejected even with different fojas",()=>{
 fault(()=>validate(make([original(1,[page(1,"10"),page(1,"11")])],[]),context),"PAICP_DOC_DUPLICATE_ORDINAL");
});
test("duplicate printed folio is rejected even with numeric punctuation",()=>{
 fault(()=>validate(make([original(1,[page(1,"1.130"),page(2,"01130")])],[]),context),"PAICP_DOC_AMBIGUOUS_FOLIO");
});
test("legitimate bis is not conflated with the base printed folio",()=>{
 assert.equal(validate(make([original(1,[page(1,"27"),page(2,"27 BIS")])],[]),context).coverage[0].unresolved_folios,0);
});
test("unreadable folio is preserved as unresolved, not inferred from ordinal",()=>{
 const unreadable={...page(2,null),folio_state:"UNREADABLE"};
 const x=validate(make([original(1,[page(1,"51"),unreadable])],[]),context);
 assert.equal(x.coverage[0].unresolved_folios,1);
 fault(()=>validate(make([original(1,[page(1,"51"),unreadable])]),context),"PAICP_DOC_FICHE_FOLIO_MISMATCH");
});
test("a guessed printed folio in unresolved state is denied",()=>{
 fault(()=>validate(make([original(1,[{...page(1),folio_state:"MISSING"}])],[]),context),"PAICP_DOC_FOLIO_NOT_VERIFIED");
});
test("numeric zero is not a valid printed foja",()=>fault(()=>validate(make([original(1,[page(1,"00")])],[]),context),"PAICP_DOC_FOLIO_INVALID"));
test("fiche must resolve both original and PDF ordinal",()=>{
 fault(()=>validate(make([original()],[fiche({document_id:"TEST-DOC-EXTRA"})]),context),"PAICP_DOC_FICHE_UNRESOLVED");
 fault(()=>validate(make([original()],[fiche({ordinal:3})]),context),"PAICP_DOC_FICHE_UNRESOLVED");
});
test("fiche printed foja must match exact recorded spelling",()=>{
 fault(()=>validate(make([original()],[fiche({printed_folio:"052"})]),context),"PAICP_DOC_FICHE_FOLIO_MISMATCH");
});
test("a corroborating and a contradictory relation are distinct; duplicates are not",()=>{
 const v=fiche({fiche_id:"TEST-FICHE-C124",relation:"CONTRADICTS"});
 assert.equal(validate(make([original()],[fiche(),v]),context).value.fiches.length,2);
 fault(()=>validate(make([original()],[fiche(),{...v,relation:"SUPPORTS"}]),context),"PAICP_DOC_DUPLICATE_FICHE_RELATION");
 fault(()=>validate(make([original()],[fiche(),{...v,fiche_id:fiche().fiche_id}]),context),"PAICP_DOC_DUPLICATE_FICHE");
});
test("page and fragment must be lowercase canonical digest shapes",()=>{
 fault(()=>validate(make([original(1,[{...page(1),page_sha256:"A".repeat(64)}])],[]),context),"PAICP_DOC_PAGE_INVALID");
 fault(()=>validate(make([original()],[fiche({fragment_sha256:"x"})]),context),"PAICP_DOC_FICHE_INVALID");
});
test("scope cannot be supplied through a getter",()=>{
 let calls=0;const ctx={case_id:context.case_id};Object.defineProperty(ctx,"test_only",{get(){calls++;return true;},enumerable:true});
 fault(()=>validate(make(),ctx),"PAICP_DOC_SCOPE_INVALID");assert.equal(calls,0);
});
test("page limit is enforced across separately valid originals",()=>{
 const many=Array.from({length:DOC_INDEX_LIMITS.pages},(_,i)=>page(i+1));
 fault(()=>validate(make([original(1,many,many.length),original(2)],[]),context),"PAICP_DOC_PAGES_INVALID");
});
test("canonical wire payload must fit configured persistence byte budget",()=>{
 const many=Array.from({length:DOC_INDEX_LIMITS.pages},(_,i)=>page(i+1));
 const wideFiches=Array.from({length:DOC_INDEX_LIMITS.fiches},(_,i)=>fiche({
   fiche_id:"TEST-FICHE-"+String(i).padStart(54,"0"),ordinal:i+1,printed_folio:String(i+1)}));
 fault(()=>validate(make([original(1,many,many.length)],wideFiches),context),"PAICP_DOC_INDEX_TOO_LARGE");
});
