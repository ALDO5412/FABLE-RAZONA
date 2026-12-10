// Typed, synthetic-only original document index; this checks submitted relations, not source truth.
const CASE=/^TEST-[A-Z0-9_-]{4,60}$/u;
const DOC=/^TEST-DOC-[A-Z0-9_-]{3,56}$/u;
const FICHE=/^TEST-FICHE-[A-Z0-9_-]{3,54}$/u;
const SHA=/^[a-f0-9]{64}$/u;
const REL=new Set(["SUPPORTS","CONTRADICTS","EXCULPATORY","CONTEXT"]);
export const DOC_INDEX_LIMITS=Object.freeze({records:24,pages:160,fiches:48,value_bytes:30000});
export class DocumentIndexFault extends Error {
 constructor(code){super(code);this.name="DocumentIndexFault";this.code=code;}
}
const fail=code=>{ throw new DocumentIndexFault(code); };
const matches=(re,key)=>typeof key==="string"&&re.exec(key)?.[0]===key;
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function shape(o,keys,code){
 if(!o||typeof o!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(o)))fail(code);
 const actual=Reflect.ownKeys(o);
 if(actual.length!==keys.length||!keys.every(k=>{
  const d=Object.getOwnPropertyDescriptor(o,k);
  return d?.enumerable===true&&Object.hasOwn(d,"value");
 }))fail(code);
}
function array(a,max,code){
 if(!Array.isArray(a)||Object.getPrototypeOf(a)!==Array.prototype||a.length>max||Reflect.ownKeys(a).length!==a.length+1)fail(code);
 return Array.from({length:a.length},(_,i)=>{
  const d=Object.getOwnPropertyDescriptor(a,i);
  if(d?.enumerable!==true||!Object.hasOwn(d,"value"))fail(code);
  return d.value;
 });
}
function folio(value){
 if(typeof value!=="string"||value.length>20)return null;
 const parts=/^([0-9]{1,7}|[0-9]{1,3}(?:\.[0-9]{3}){1,2})(?: ([A-Z]|BIS|TER|VUELTA))?$/u.exec(value);
 if(parts?.[0]!==value)return null;
 const n=Number(parts[1].replaceAll(".",""));
 return n>0&&n<=9999999?[n,parts[2]??""].join(":"):null;
}
function sortKey(a,b,k){return a[k]<b[k]?-1:a[k]>b[k]?1:0;}
export function validateOriginalDocumentIndex(input,ctx){
 shape(ctx,["test_only","case_id"],"PAICP_DOC_SCOPE_INVALID");
 if(ctx.test_only!==true)fail("PAICP_DOC_MEMORY_DISABLED");
 if(!matches(CASE,ctx.case_id))fail("PAICP_DOC_SCOPE_INVALID");
 shape(input,["schema","case_id","originals","fiches"],"PAICP_DOC_INDEX_INVALID");
 if(input.schema!==1||input.case_id!==ctx.case_id)fail("PAICP_DOC_SCOPE_INVALID");
 const originals=array(input.originals,DOC_INDEX_LIMITS.records,"PAICP_DOC_INDEX_INVALID");
 if(!originals.length)fail("PAICP_DOC_EMPTY_ORIGINALS");
 const fiches=array(input.fiches,DOC_INDEX_LIMITS.fiches,"PAICP_DOC_INDEX_INVALID");
 const map=new Map(),hashes=new Set(),coverage=[];
 let pageRows=0;
 const normalizedOriginals=originals.map(o=>{
  shape(o,["document_id","sha256","original_ref","page_count","pages"],"PAICP_DOC_ORIGINAL_INVALID");
  if(!matches(DOC,o.document_id)||!matches(SHA,o.sha256)||
     o.original_ref!==`originals/${o.sha256}`||!int(o.page_count,1,1000000))fail("PAICP_DOC_ORIGINAL_INVALID");
  if(map.has(o.document_id))fail("PAICP_DOC_DUPLICATE_ID");
  if(hashes.has(o.sha256))fail("PAICP_DOC_DUPLICATE_ORIGINAL");
  hashes.add(o.sha256);
  const pages=array(o.pages,DOC_INDEX_LIMITS.pages,"PAICP_DOC_PAGES_INVALID");
  if(!pages.length||(pageRows+=pages.length)>DOC_INDEX_LIMITS.pages)fail("PAICP_DOC_PAGES_INVALID");
  const byOrdinal=new Map(),printed=new Set();
  let reviewed=0;
  const normalizedPages=pages.map(p=>{
   shape(p,["ordinal","page_sha256","printed_folio","folio_state"],"PAICP_DOC_PAGE_INVALID");
   if(!int(p.ordinal,1,o.page_count)||!matches(SHA,p.page_sha256)||
      !["VERIFIED","MISSING","UNREADABLE"].includes(p.folio_state))fail("PAICP_DOC_PAGE_INVALID");
   if(byOrdinal.has(p.ordinal))fail("PAICP_DOC_DUPLICATE_ORDINAL");
   if(p.folio_state==="VERIFIED"){
    const key=folio(p.printed_folio);
    if(key===null)fail("PAICP_DOC_FOLIO_INVALID");
    if(printed.has(key))fail("PAICP_DOC_AMBIGUOUS_FOLIO");
    printed.add(key);
    reviewed++;
   }else if(p.printed_folio!==null)fail("PAICP_DOC_FOLIO_NOT_VERIFIED");
   const copy={ordinal:p.ordinal,page_sha256:p.page_sha256,printed_folio:p.printed_folio,folio_state:p.folio_state};
   byOrdinal.set(p.ordinal,copy);
   return copy;
  }).sort((a,b)=>a.ordinal-b.ordinal);
  map.set(o.document_id,byOrdinal);
  coverage.push({document_id:o.document_id,declared_pages:o.page_count,indexed_pages:pages.length,
    unresolved_folios:pages.length-reviewed,unindexed_pages:o.page_count-pages.length});
  return {document_id:o.document_id,sha256:o.sha256,original_ref:o.original_ref,page_count:o.page_count,pages:normalizedPages};
 }).sort((a,b)=>sortKey(a,b,"document_id"));
 const ficheIds=new Set(),edges=new Set();
 const normalizedFiches=fiches.map(f=>{
  shape(f,["fiche_id","document_id","ordinal","printed_folio","relation","fragment_sha256"],"PAICP_DOC_FICHE_INVALID");
  if(!matches(FICHE,f.fiche_id)||!matches(DOC,f.document_id)||!int(f.ordinal,1,1000000)||
     !REL.has(f.relation)||!matches(SHA,f.fragment_sha256))fail("PAICP_DOC_FICHE_INVALID");
  if(ficheIds.has(f.fiche_id))fail("PAICP_DOC_DUPLICATE_FICHE");
  ficheIds.add(f.fiche_id);
  const page=map.get(f.document_id)?.get(f.ordinal);
  if(!page)fail("PAICP_DOC_FICHE_UNRESOLVED");
  if(page.folio_state!=="VERIFIED"||page.printed_folio!==f.printed_folio)fail("PAICP_DOC_FICHE_FOLIO_MISMATCH");
  const edge=JSON.stringify([f.document_id,f.ordinal,f.fragment_sha256,f.relation]);
  if(edges.has(edge))fail("PAICP_DOC_DUPLICATE_FICHE_RELATION");
  edges.add(edge);
  return {fiche_id:f.fiche_id,document_id:f.document_id,ordinal:f.ordinal,printed_folio:f.printed_folio,
    relation:f.relation,fragment_sha256:f.fragment_sha256};
 }).sort((a,b)=>sortKey(a,b,"fiche_id"));
 const value={schema:1,case_id:ctx.case_id,originals:normalizedOriginals,fiches:normalizedFiches};
 if(new TextEncoder().encode(JSON.stringify(value)).length>DOC_INDEX_LIMITS.value_bytes)fail("PAICP_DOC_INDEX_TOO_LARGE");
 return {value,coverage:coverage.sort((a,b)=>sortKey(a,b,"document_id")),document_coverage_verified:false,
   source_hashes_verified:false,kind:"PAICP_TYPED_DOCUMENT_INDEX"};
}

// Compare verified revisions structurally. A changed locator or relation never
// authorizes removing old proof; the old revision remains retrievable.
export function planDocumentReconciliation(prior,next,ctx){
 const a=validateOriginalDocumentIndex(prior,ctx).value;
 const b=validateOriginalDocumentIndex(next,ctx).value;
 const left=new Map(a.originals.map(x=>[x.document_id,x]));
 const right=new Map(b.originals.map(x=>[x.document_id,x]));
 const newIds=[], missingIds=[], changedIds=[], unchangedIds=[];
 const touchedPages=new Map();
 for(const id of [...new Set([...left.keys(),...right.keys()])].sort()){
  const x=left.get(id), y=right.get(id);
  if(!x){newIds.push(id); continue;}
  if(!y){missingIds.push(id);continue;}
  if(JSON.stringify(x)===JSON.stringify(y)){unchangedIds.push(id);continue;}
  changedIds.push(id);
  if(x.sha256!==y.sha256||x.page_count!==y.page_count){touchedPages.set(id,null);continue;}
  const pagesA=new Map(x.pages.map(p=>[p.ordinal,p])), pagesB=new Map(y.pages.map(p=>[p.ordinal,p]));
  touchedPages.set(id,new Set([...new Set([...pagesA.keys(),...pagesB.keys()])]
    .filter(n=>JSON.stringify(pagesA.get(n))!==JSON.stringify(pagesB.get(n)))));
 }
 const old=new Map(a.fiches.map(x=>[x.fiche_id,x]));
 const revised=new Map(b.fiches.map(x=>[x.fiche_id,x]));
 const recheck=new Set();
 // Compare each identity once; for an unchanged fiche both locations are equal.
 for(const id of new Set([...old.keys(),...revised.keys()])){
  const previous=old.get(id), current=revised.get(id);
  if(JSON.stringify(previous)!==JSON.stringify(current)){
   recheck.add(id);continue;
  }
  const {document_id,ordinal}=current;
  const touched=touchedPages.get(document_id);
  if(touched===null||touched?.has(ordinal))recheck.add(id);
 }
 return {new_document_ids:newIds,absent_in_new_revision_ids:missingIds,changed_document_ids:changedIds,
   unchanged_document_ids:unchangedIds,fiche_ids_to_review:[...recheck].sort(),
   reusable_without_reprocessing:unchangedIds.length,source_hashes_verified:false};
}
