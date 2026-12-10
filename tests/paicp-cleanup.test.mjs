import test from 'node:test';
import assert from 'node:assert/strict';
import {graphImpact} from '../src/memory-v2/paicp/paicp-probative-graph.mjs';
import {planDocumentReconciliation} from '../src/memory-v2/paicp/paicp-memory-doc.mjs';
import {BLOCK_ROW_FIELDS,EVIDENCE_FIELDS,TIMELINE_FIELDS,boundedPaicpRefs,parsePaicpUtc} from '../src/memory-v2/paicp/paicp-schema.mjs';

test('the shared vocabulary preserves exact field order and cannot be extended',()=>{
 assert.deepEqual(BLOCK_ROW_FIELDS,['evidence','claims','citations','calculations','contradictions','exculpatory','reviews','actors','obligations','events','causalHypotheses']);
 assert.deepEqual(BLOCK_ROW_FIELDS,[...EVIDENCE_FIELDS,...TIMELINE_FIELDS]);
 assert.throws(()=>EVIDENCE_FIELDS.push('unreviewed'),TypeError);
 assert.throws(()=>{BLOCK_ROW_FIELDS[0]='other';},TypeError);
});

test('shared date parsing preserves valid UTC and rejects normalization and non-UTC input',()=>{
 assert.equal(parsePaicpUtc('2024-02-29T23:00:00Z'),parsePaicpUtc('2024-02-29T23:00:00.000Z'));
 for(const value of ['2025-02-29T23:00:00Z','2026-03-01T23:00:00-03:00','2026-01-01T00:00:00Z\n',null])
  assert(Number.isNaN(parsePaicpUtc(value)));
});

test('shared reference validation preserves optional minimum and rejects repeated or foreign references',()=>{
 const keys=new Set(['present','foreign\n',...Array.from({length:129},(_,i)=>String(i))]);
 assert(boundedPaicpRefs([],keys));assert(!boundedPaicpRefs([],keys,1));
 assert(boundedPaicpRefs(['present'],keys,1));
 for(const refs of [['present','present'],['absent'],['foreign\n'],Array.from({length:129},(_,i)=>String(i))])
  assert(!boundedPaicpRefs(refs,keys,1));
});

const caseId='TEST-CLEAN-ARCH';
const digest=n=>n.toString(16).padStart(64,'0');
const node=(id,kind,index,links=[])=>({id:'TEST-PROB-'+id,kind,digest:digest(index),
 links:links.map(([target,relation])=>({target:'TEST-PROB-'+target,relation}))});

test('overlapping change and carried stale paths preserve both closures without contaminating them',()=>{
 const before={schema:1,caseId,nodes:[node('DOC-1','DOCUMENT',1),node('DOC-2','DOCUMENT',2),
  node('EVI-1','EVIDENCE',3,[['DOC-1','SOURCE']]),node('EVI-2','EVIDENCE',4,[['DOC-2','SOURCE']]),
  node('DEF-2','EXCULPATORY',5,[['EVI-2','SUPPORTED_BY']]),
  node('HYP-1','HYPOTHESIS',6,[['EVI-1','SUPPORTED_BY'],['DEF-2','REFUTED_BY']]),
  node('CON-1','CONCLUSION',7,[['HYP-1','DERIVED_FROM']]),
  node('ACT-2','PENDING_ACTION',8,[['DEF-2','SUPPORTED_BY']])]};
 const after=structuredClone(before);after.nodes[0].digest=digest(100);
 const d=graphImpact(before,after,['TEST-PROB-HYP-1','TEST-PROB-DEF-2'],[],caseId).delta;
 const keys=names=>names.map(n=>'TEST-PROB-'+n);
 assert.deepEqual(d.affectedThisRevision,keys(['CON-1','DOC-1','EVI-1','HYP-1']));
 assert.deepEqual(d.impacted,keys(['ACT-2','CON-1','DEF-2','DOC-1','EVI-1','HYP-1']));
 assert.deepEqual(d.requiresReview,keys(['ACT-2','CON-1','DEF-2','HYP-1']));
 assert.equal(d.independentlyValidated,false);
});

const page=(ordinal,id=ordinal)=>({ordinal,page_sha256:digest(id),printed_folio:String(ordinal),folio_state:'VERIFIED'});
const original=(id,originalDigest=id,pages=[page(1),page(2)])=>({document_id:'TEST-DOC-KEY'+id,
 sha256:digest(originalDigest),original_ref:'originals/'+digest(originalDigest),pages,page_count:2});
const fiche=(id,doc,ordinal)=>({fiche_id:'TEST-FICHE-KEY'+id,document_id:'TEST-DOC-KEY'+doc,
 ordinal,printed_folio:String(ordinal),fragment_sha256:digest(id+100),relation:'SUPPORTS'});
const idx=(originals,fiches)=>({schema:1,case_id:caseId,originals,fiches});

test('each fiche identity yields exactly one recheck for edits, moves, removals and changed pages',()=>{
 const a=idx([original(1),original(2),original(3)],[fiche(1,1,1),fiche(2,1,2),fiche(3,2,1),fiche(4,3,1),fiche(5,3,2)]);
 const b=idx([original(1,1,[page(1,41),page(2)]),original(3),original(4)],
  [fiche(1,1,1),fiche(2,1,2),fiche(3,4,1),{...fiche(4,3,1),relation:'CONTRADICTS'},fiche(6,4,2)]);
 const d=planDocumentReconciliation(a,b,{case_id:caseId,test_only:true});
 assert.deepEqual(d.new_document_ids,['TEST-DOC-KEY4']);
 assert.deepEqual(d.absent_in_new_revision_ids,['TEST-DOC-KEY2']);
 assert.deepEqual(d.fiche_ids_to_review,[1,3,4,5,6].map(n=>'TEST-FICHE-KEY'+n));
 assert.equal(d.source_hashes_verified,false);
});
