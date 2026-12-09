import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditPaicpEvidence} from '../src/memory-v2/paicp/paicp-evidence.mjs';
const caseId='TEST-CASE-0001', sha='a'.repeat(64);
const inventory={documents:[{documentId:'fixture',sha256:sha,pages:[{ordinal:1,sha256:sha}]}]};
const fixture=()=>({caseId,evidence:[{caseId,id:'E1',documentId:'fixture',locator:'foja 1',sourceSha256:sha,pageOrdinal:1,pageSha256:sha}],claims:[{caseId,id:'C1',kind:'FACT',material:true,legal:false,quantitative:false,proposition:'Afirmación estructurada de prueba',evidenceIds:['E1'],citationIds:[],calculationIds:[],basisClaimIds:[]}],citations:[],calculations:[],contradictions:[],exculpatory:[],reviews:[]});
for(const [name,edit,code] of [
 ['valid structural fixture',()=>{},null],
 ['foreign case evidence',p=>p.evidence[0].caseId='TEST-CASE-0002','SCOPE_OR_ID'],
 ['imagined page',p=>p.evidence[0].pageOrdinal=2,'TRACE'],
 ['page changed',p=>p.evidence[0].pageSha256='b'.repeat(64),'TRACE'],
 ['circular claim',p=>p.claims[0].basisClaimIds=['C1'],'CIRCULAR_OR_CYCLE_DEPENDENT'],
 ['material applicable norm missing',p=>p.claims[0].legal=true,'CITATION_LINK_REQUIRED'],
 ['material computation missing',p=>p.claims[0].quantitative=true,'CALCULATION_LINK_REQUIRED'],
 ['material statement mislabeled assumption',p=>p.claims[0].kind='ASSUMPTION','MATERIAL_ASSUMPTION_OPEN'],
 ['exculpatory lead not addressed',p=>p.exculpatory.push({caseId,id:'X1',state:'open',material:true,evidenceIds:['E1'],claimIds:['C1']}),'MATERIAL_ADVERSE_OPEN'],
 ['unsupported inference',p=>p.claims[0].kind='INFERENCE','INFERENTIAL_SUPPORT_REQUIRED'],
 ['empty evidence universe',p=>{p.evidence=[];p.claims=[];},'MATERIAL_UNIVERSE_EMPTY'],
 ['duplicate exhibit locator',p=>p.evidence.push({...p.evidence[0],id:'E2'}),'DUPLICATE_LOCATOR'],
 ['unfounded legal source',p=>p.citations.push({caseId,id:'L1',url:'http://invalid.test'}),'CANONICAL_CITATION_REQUIRED'],
 ['unreproduced DATA operation',p=>p.calculations.push({caseId,id:'D1',protocol:'FABLE-DATA/1'}),'CANONICAL_DATA_REQUIRED'],
])test(name,()=>{
 const p=fixture();edit(p);const r=auditPaicpEvidence(p,inventory);
 if(code)assert(r.gaps.some(x=>x.code===code));
 else assert.deepEqual(r.gaps,[]);
});
