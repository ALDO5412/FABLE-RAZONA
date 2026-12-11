import assert from 'node:assert/strict';
import test from 'node:test';
import { auditPaicpEvidence } from '../src/memory-v2/paicp/paicp-evidence.mjs';

const caseId='CASE-X';const d='a'.repeat(64);const row=(id,fields)=>({id,caseId,...fields});
const manifest={documents:[{documentId:'d1',sha256:d,pages:[{ordinal:1,sha256:d}]},{documentId:'d2',sha256:d,pages:[{ordinal:1,sha256:d}]}]};
const audit=p=>auditPaicpEvidence(p,manifest);
const date1='2025-01-01T00:00:00Z',date2='2025-01-02T00:00:00Z',date3='2026-01-01T00:00:00Z';
const claim=(id,extra)=>row(id,{kind:'FACT',legal:false,quantitative:false,material:true,proposition:'An adequately identified factual proposition.',evidenceIds:['e1'],citationIds:[],calculationIds:[],basisClaimIds:[],...extra});
function fixture(){return {caseId,evidence:[row('e1',{documentId:'d1',locator:'foja 010',sourceSha256:d,pageOrdinal:1,pageSha256:d}),row('e2',{documentId:'d2',locator:'foja 020',sourceSha256:d,pageOrdinal:1,pageSha256:d})],claims:[claim('c1'),claim('c2',{kind:'CONCLUSION',legal:true,quantitative:true,basisClaimIds:['c1'],citationIds:['l1'],calculationIds:['n1']})],citations:[row('l1',{url:'https://www.bcn.cl/leychile',sourceSha256:d,proposition:'A narrowed legal proposition under review.',canonicalReviewRef:'r1',effectiveAt:date1,applicableAt:date2,effectiveUntil:date3})],calculations:[row('n1',{protocol:'FABLE-DATA/1',canonicalReproductionRef:'n-review',requestSha256:d,resultSha256:d,evidenceIds:['e1']})],contradictions:[row('a1',{material:true,evidenceIds:['e1','e2'],claimIds:['c1'],state:'addressed',disposition:'Narrowly addressed based on relevant evidence.',canonicalAdverseReviewRef:'a-review'})],exculpatory:[row('x1',{material:true,evidenceIds:['e2'],claimIds:['c2'],state:'addressed',disposition:'Considered when evaluating the inference.',canonicalAdverseReviewRef:'x-review'})],reviews:[row('r2',{claimId:'c2',evidenceIds:['e2'],alternative:'Alternative causal account explicitly addressed.',disposition:'Rejected with stated basis, pending independent review.',canonicalAdverseReviewRef:'independent-review'})]};}
test('complete linked structural packet',()=>assert.deepEqual(audit(fixture()).gaps,[]));
const scenarios=[
 ['bad case',x=>x.caseId='', 'CASE'],
 ['missing evidence universe',x=>delete x.evidence,'BOUNDED_UNIVERSE'],
 ['alien evidence',x=>x.evidence[0].caseId='CASE-OTHER','SCOPE_OR_ID'],
 ['duplicate evidence id',x=>x.evidence[1].id='e1','DUPLICATE_ID'],
 ['duplicate source locator',x=>Object.assign(x.evidence[1],x.evidence[0],{id:'e2'}),'DUPLICATE_LOCATOR'],
 ['no trace bounds',x=>x.evidence[0].locator='','TRACE'],
 ['bad document hash',x=>x.evidence[0].sourceSha256='garbage','TRACE'],
 ['missing material evidence reference',x=>x.claims[0].evidenceIds=[],'TRACE'],
 ['unknown material citation',x=>x.claims[1].citationIds=['missing'],'CITATION_LINK_REQUIRED'],
 ['ambiguous quantitative flag',x=>x.claims[1].quantitative=null,'TYPED_CLAIM_REQUIRED'],
 ['missing material computation',x=>x.claims[1].calculationIds=[],'CALCULATION_LINK_REQUIRED'],
 ['citation timestamp before effectiveness',x=>x.citations[0].effectiveAt=date3,'CANONICAL_CITATION_REQUIRED'],
 ['citation expiry boundary',x=>x.citations[0].effectiveUntil=date2,'CANONICAL_CITATION_REQUIRED'],
 ['citation invalid rolled date',x=>x.citations[0].applicableAt='2025-02-30T00:00:00Z','CANONICAL_CITATION_REQUIRED'],
 ['embedded credentials',x=>x.citations[0].url='https://user@bcn.cl/','CANONICAL_CITATION_REQUIRED'],
 ['insecure URL',x=>x.citations[0].url='http://bcn.cl/','CANONICAL_CITATION_REQUIRED'],
 ['missing review reference',x=>x.citations[0].canonicalReviewRef='','CANONICAL_CITATION_REQUIRED'],
 ['DATA wrong protocol',x=>x.calculations[0].protocol='PAICP/1','CANONICAL_DATA_REQUIRED'],
 ['DATA bad digest',x=>x.calculations[0].requestSha256='sha123','CANONICAL_DATA_REQUIRED'],
 ['DATA missing source',x=>x.calculations[0].evidenceIds=['missing'],'CANONICAL_DATA_REQUIRED'],
 ['adverse material unresolved',x=>x.contradictions[0].state='open','MATERIAL_ADVERSE_OPEN'],
 ['exculpatory material unresolved',x=>x.exculpatory[0].disposition='','MATERIAL_ADVERSE_OPEN'],
 ['contradiction same reference twice',x=>x.contradictions[0].evidenceIds=['e1','e1'],'ADVERSE_RECORD_REQUIRED'],
 ['review without real alternate proposition',x=>x.reviews[0].alternative='','ADVERSARIAL_REVIEW_REQUIRED'],
 ['review receipt reused',x=>x.reviews.push({...x.reviews[0],id:'r3'}),'REUSED_ADVERSE_REVIEW'],
 ['conclusion depends on unknown claim',x=>x.claims[1].basisClaimIds=['absent'],'BASIS_LINK_REQUIRED'],
 ['conclusion unreviewed',x=>x.reviews=[], 'INFERENTIAL_SUPPORT_REQUIRED'],
 ['conclusion no premises',x=>x.claims[1].basisClaimIds=[], 'INFERENTIAL_SUPPORT_REQUIRED'],
 ['self cycle',x=>x.claims[1].basisClaimIds=['c2'],'CIRCULAR_OR_CYCLE_DEPENDENT'],
 ['cross cycle',x=>x.claims[0].basisClaimIds=['c2'],'CIRCULAR_OR_CYCLE_DEPENDENT'],
 ['material dependency on an assumption',x=>x.claims[0].kind='ASSUMPTION','ASSUMED_BASIS']
];
for(const [description,change,expected] of scenarios)test(description,()=>{const p=fixture();change(p);assert(audit(p).gaps.some(g=>g.code===expected));});

