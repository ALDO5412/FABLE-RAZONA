/** Structural references only. No source or review is authenticated by this module. */
const ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
const isId=x=>typeof x==='string'&&ID.test(x)&&!/[\r\n]/u.test(x);
const sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/u.test(x);
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const note=x=>typeof x==='string'&&x.trim().length>=12&&x.length<=4000;
const time=x=>{if(typeof x!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(x))return NaN;
 const t=Date.parse(x);return Number.isFinite(t)&&new Date(t).toISOString()===(x.length===20?x.slice(0,-1)+'.000Z':x)?t:NaN;};
const refs=(x,m,n=0)=>Array.isArray(x)&&x.length>=n&&x.length<=128&&new Set(x).size===x.length&&x.every(k=>isId(k)&&m.has(k));

export function auditPaicpEvidence(p, inventory) {
 const gaps=[],counts={};
 const bad=(code,field,ref)=>gaps.push(ref===undefined?{code,field}:{code,field,ref});
 if(!obj(p)||!isId(p.caseId)){bad('CASE','caseId');return {gaps,counts};}
 const index=f=>{
  const m=new Map(),rows=p[f];
  if(!Array.isArray(rows)||rows.length>4000){bad('BOUNDED_UNIVERSE',f);return m;}
  for(const r of rows){
   if(!obj(r)||!isId(r.id)||r.caseId!==p.caseId){bad('SCOPE_OR_ID',f);continue;}
   if(m.has(r.id)){bad('DUPLICATE_ID',f,r.id);continue;}
   m.set(r.id,r);
  }
  counts[f]={listed:rows.length,acceptedIdentity:m.size};
  return m;
 };
 const ev=index('evidence'),cl=index('claims'),cit=index('citations'),cal=index('calculations'),
   con=index('contradictions'),exc=index('exculpatory'),rev=index('reviews');
 if(!ev.size||![...cl.values()].some(c=>c.material===true))bad('MATERIAL_UNIVERSE_EMPTY','claims');
 const original=new Map(Array.isArray(inventory?.documents)?inventory.documents.map(d=>[d.documentId,d]):[]);
 const seen=new Set();
 for(const [k,e] of ev) {
  const doc=original.get(e.documentId);
  const page=Number.isSafeInteger(e.pageOrdinal)&&e.pageOrdinal>0&&doc?.pages?.[e.pageOrdinal-1];
  if(!isId(e.documentId)||!sha(e.sourceSha256)||typeof e.locator!=='string'||!e.locator.trim()||
     e.locator.length>500||!doc||doc.sha256!==e.sourceSha256||!page||page.ordinal!==e.pageOrdinal||
     page.sha256!==e.pageSha256)bad('TRACE','evidence',k);
  else {
   const q=JSON.stringify([e.documentId,e.pageOrdinal,e.locator]);
   if(seen.has(q))bad('DUPLICATE_LOCATOR','evidence',k);
   seen.add(q);
  }
 }
 for(const [k,c] of cit){
  let u;try{if(typeof c.url==='string'&&c.url.length<=2048)u=new URL(c.url);}catch{}
  const t=time(c.applicableAt),b=time(c.effectiveAt),z=c.effectiveUntil===null?Infinity:time(c.effectiveUntil);
  if(!u||u.protocol!=='https:'||u.username||u.password||!sha(c.sourceSha256)||
     !note(c.proposition)||!isId(c.canonicalReviewRef)||!(b<=t&&t<z))
   bad('CANONICAL_CITATION_REQUIRED','citations',k);
 }
 for(const [k,c] of cal)if(c.protocol!=='FABLE-DATA/1'||!isId(c.canonicalReproductionRef)||
    !sha(c.requestSha256)||!sha(c.resultSha256)||!refs(c.evidenceIds,ev,1))
   bad('CANONICAL_DATA_REQUIRED','calculations',k);
 const reviewed=new Set(),reviewIds=new Set();
 for(const [k,r] of rev){
  if(!refs([r.claimId],cl,1)||!note(r.alternative)||!note(r.disposition)||
     !refs(r.evidenceIds,ev,1)||!isId(r.canonicalAdverseReviewRef))bad('ADVERSARIAL_REVIEW_REQUIRED','reviews',k);
  else {
   if(reviewIds.has(r.canonicalAdverseReviewRef))bad('REUSED_ADVERSE_REVIEW','reviews',k);
   reviewIds.add(r.canonicalAdverseReviewRef);reviewed.add(r.claimId);
  }
 }
 for(const [f,m] of [['contradictions',con],['exculpatory',exc]])for(const [k,r] of m){
  if(typeof r.material!=='boolean'||!refs(r.evidenceIds,ev,f==='contradictions'?2:1)||
     !refs(r.claimIds,cl,1)||!['addressed','open'].includes(r.state))bad('ADVERSE_RECORD_REQUIRED',f,k);
  else if(r.material&&!(r.state==='addressed'&&note(r.disposition)&&isId(r.canonicalAdverseReviewRef)))
   bad('MATERIAL_ADVERSE_OPEN',f,k);
 }
 const out=new Map(),degree=new Map([...cl.keys()].map(k=>[k,0]));
 for(const [k,c] of cl){
  const m=c.material===true;
  if(typeof c.material!=='boolean'||!['FACT','INFERENCE','ASSUMPTION','CONCLUSION'].includes(c.kind)||
     typeof c.legal!=='boolean'||typeof c.quantitative!=='boolean'||!note(c.proposition))bad('TYPED_CLAIM_REQUIRED','claims',k);
  if(m&&c.kind==='ASSUMPTION')bad('MATERIAL_ASSUMPTION_OPEN','claims',k);
  if(!refs(c.evidenceIds,ev,m?1:0))bad('TRACE','claims',k);
  if(!refs(c.citationIds,cit,m&&c.legal?1:0))bad('CITATION_LINK_REQUIRED','claims',k);
  if(!refs(c.calculationIds,cal,m&&c.quantitative?1:0))bad('CALCULATION_LINK_REQUIRED','claims',k);
  if(!refs(c.basisClaimIds,cl))bad('BASIS_LINK_REQUIRED','claims',k);
  else for(const q of c.basisClaimIds){
   if(cl.get(q).kind==='ASSUMPTION'&&m)bad('ASSUMED_BASIS','claims',k);
   degree.set(k,degree.get(k)+1);const v=out.get(q)??[];v.push(k);out.set(q,v);
  }
  if(m&&['INFERENCE','CONCLUSION'].includes(c.kind)&&(!c.basisClaimIds?.length||!reviewed.has(k)))
   bad('INFERENTIAL_SUPPORT_REQUIRED','claims',k);
 }
 const queue=[...degree.keys()].filter(k=>degree.get(k)===0);
 for(let i=0;i<queue.length;i++)for(const k of out.get(queue[i])??[]){
  degree.set(k,degree.get(k)-1);if(!degree.get(k))queue.push(k);
 }
 if(queue.length!==cl.size)bad('CIRCULAR_OR_CYCLE_DEPENDENT','claims');
 return {gaps,counts};
}
