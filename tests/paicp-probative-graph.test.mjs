import test from 'node:test';
import assert from 'node:assert/strict';
import {graphImpact,validateProbativeGraph} from '../src/memory-v2/paicp/paicp-probative-graph.mjs';

const C='TEST-CASE-GRAPH';
const id=x=>'TEST-PROB-'+x;
const hash=n=>n.toString(16).padStart(64,'0');
const e=(target,relation='SUPPORTED_BY')=>({target:id(target),relation});
const row=(name,kind,n,links=[])=>({id:id(name),kind,digest:hash(n),links});
const fixture=()=>({schema:1,caseId:C,nodes:[
 row('DOC-1','DOCUMENT',1),row('DOC-2','DOCUMENT',2),
 row('EVI-1','EVIDENCE',3,[e('DOC-1','SOURCE')]),
 row('EVI-2','EVIDENCE',4,[e('DOC-2','SOURCE')]),
 row('DEF-1','EXCULPATORY',5,[e('EVI-1')]),
 row('CAL-1','CALCULATION',6,[e('EVI-1','DERIVED_FROM')]),
 row('HYP-1','HYPOTHESIS',7,[e('EVI-2'),e('DEF-1','REFUTED_BY'),e('CAL-1','DERIVED_FROM')]),
 row('CON-1','CONCLUSION',8,[e('HYP-1','DERIVED_FROM')]),
 row('IND-2','INDICIO',9,[e('EVI-2')]),
]});
const node=(g,name)=>g.nodes.find(x=>x.id===id(name));
const delta=(old,next,stale=[],retired=[])=>graphImpact(old,next,stale,retired,C).delta;

test('changed document relays review through both supporting and exculpatory paths only',()=>{
 const a=fixture(),b=fixture();node(b,'DOC-1').digest=hash(11);
 const d=delta(a,b);
 assert.deepEqual(d.changed,[id('DOC-1')]);
 assert.deepEqual(d.affectedThisRevision,['CAL-1','CON-1','DEF-1','DOC-1','EVI-1','HYP-1'].map(id));
 assert.equal(d.affectedThisRevision.includes(id('IND-2')),false);
 assert.deepEqual(d.requiresReview,['CAL-1','CON-1','DEF-1','HYP-1'].map(id));
});
test('removing the former objection cannot erase its downstream effect',()=>{
 const a=fixture(),b=fixture();
 b.nodes=b.nodes.filter(n=>n.id!==id('DEF-1'));
 node(b,'HYP-1').links=node(b,'HYP-1').links.filter(x=>x.target!==id('DEF-1'));
 const d=delta(a,b);
 assert.deepEqual(d.absent,[id('DEF-1')]);
 assert.deepEqual(d.retired,[id('DEF-1')]);
 assert(d.affectedThisRevision.includes(id('CON-1')));
});
test('restoring a withdrawn ID is not treated as evidence with continuous custody',()=>{
 const g=fixture();
 assert.throws(()=>delta(g,g,[],[id('DEF-1')]),/PAICP_GRAPH_RETIRED_ID/);
});
test('a previous inference or hypothesis cannot be promoted to fact by editing its type',()=>{
 const a=fixture(),b=fixture();node(b,'HYP-1').kind='FACT';
 assert.throws(()=>delta(a,b),/PAICP_GRAPH_KIND_IMMUTABLE/);
});
test('unchanged graph does not erase unresolved review requirements',()=>{
 const g=fixture(),d=delta(g,g,[id('DEF-1')]);
 assert.deepEqual(d.affectedThisRevision,[]);
 assert.deepEqual(d.requiresReview,['CON-1','DEF-1','HYP-1'].map(id));
 assert.equal(d.independentlyValidated,false);
});
test('a cyclic hypothesis cannot give its own conclusion support',()=>{
 const g=fixture();node(g,'HYP-1').links.push(e('CON-1'));
 assert.throws(()=>validateProbativeGraph(g,C),/PAICP_GRAPH_CYCLE/);
});
test('pointer without same snapshot target fails instead of reading a different case',()=>{
 const g=fixture();node(g,'HYP-1').links.push(e('FOREIGN'));
 assert.throws(()=>validateProbativeGraph(g,C),/PAICP_GRAPH_LINK_UNRESOLVED/);
 assert.throws(()=>validateProbativeGraph(g,'TEST-CASE-OTHER'),/PAICP_GRAPH_SCOPE/);
});
test('exculpatory evidence cannot be represented as a bare conclusion target',()=>{
 const g=fixture();node(g,'HYP-1').links.push(e('IND-2','REFUTED_BY'));
 assert.throws(()=>validateProbativeGraph(g,C),/PAICP_GRAPH_LINK_KIND/);
});
test('citation requires a duty node rather than a merely asserted fact',()=>{
 const g=fixture();node(g,'HYP-1').links.push(e('EVI-1','LEGAL_BASIS'));
 assert.throws(()=>validateProbativeGraph(g,C),/PAICP_GRAPH_LINK_KIND/);
});
test('input ordering alone does not trigger reanalysis',()=>{
 const a=fixture(),b=fixture();
 b.nodes.reverse();node(b,'HYP-1').links.reverse();
 assert.deepEqual(delta(a,b).changed,[]);
});
test('plaintext and caller-discussed accreditation cannot be stored in this register',()=>{
 const g=fixture();node(g,'DOC-1').note='not an allowed field';
 assert.throws(()=>validateProbativeGraph(g,C),/PAICP_GRAPH_NODE/);
 delete node(g,'DOC-1').note;g.independentlyValidated=true;
 assert.throws(()=>validateProbativeGraph(g,C),/PAICP_GRAPH_SCOPE/);
});
test('a falsely carried dossier item outside the prior graph cannot become pending by assertion',()=>{
 const g=fixture();
 assert.throws(()=>delta(g,g,[id('UNKNOWN')]),/PAICP_GRAPH_STALE_INVALID/);
});
test('a new qualification can require review even with unchanged claim digest',()=>{
 const a=fixture(),b=fixture();
 node(b,'HYP-1').links.push(e('IND-2','QUALIFIED_BY'));
 const d=delta(a,b);
 assert.deepEqual(d.changed,[id('HYP-1')]);
 assert.deepEqual(d.requiresReview,[id('CON-1'),id('HYP-1')]);
});
export {fixture,id};
