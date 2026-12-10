import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {getPlatformProxy} from 'wrangler';
import {save,load,loadRevision,recoverContext,checkpointPaicp,resumePaicp} from '../.test-build/memory-v2/service.js';

const owner={sub:'fixture-paicp-owner'};
const coworker={sub:'fixture-paicp-coworker'};
const BASE={RECEIPT_SECRET:'LOCAL_TEST_CONTEXT_CUSTODY_ONLY_022222222',MEMORY_V2_TEST_ONLY:'true'};
const manifest='a'.repeat(64),firstBlock='b'.repeat(64),secondBlock='c'.repeat(64),result='d'.repeat(64);
const pstate='TEST-PAICP-CUSTODY';
const open=path=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path},remoteBindings:false});
let path,px,seq=0,op=0;
before(async()=>{
 path=await mkdtemp(join(tmpdir(),'paicp-custody-'));
 px=await open(path);
 const sql=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(l=>!l.trimStart().startsWith('--')).join('\n');
 for(const q of sql.split(/;\s*\n/).map(s=>s.trim()).filter(Boolean))
  await px.env.DB.prepare(q.replace(/;$/,'')).run();
});
after(async()=>{await px?.dispose();if(path)await rm(path,{recursive:true,force:true});});
async function make(actor=owner){
 const e={...BASE,DB:px.env.DB}, id='TEST-CASE-CUSTODY-'+String(++seq).padStart(4,'0');
 await e.DB.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(id).run();
 await e.DB.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(id,actor.sub).run();
 const command=(state_id,expected_revision)=>({case_id:id,state_id,expected_revision,
  operation_id:'TEST-OP-CUSTODY-'+String(++op).padStart(6,'0')});
 const put=(state, revision, value, p=actor)=>save(e,p,{...command(state,revision),value});
 return {e,id,command,put,actor};
}
const state='TEST-OPERATIONAL-CUSTODY';
const init={action:'init',manifest_sha256:manifest,block_sha256s:[firstBlock,secondBlock]};
const advance={action:'advance',manifest_sha256:manifest,block_sha256:firstBlock,result_sha256:result};

test('historical version and latest head are independently recoverable and return different immutable receipts',async()=>{
 const f=await make();
 const r1=await f.put(state,0,'synthetic:Initial facts');
 const r2=await f.put(state,1,'synthetic:Revised facts');
 const old=await loadRevision(f.e,owner,f.id,state,1);
 const current=await load(f.e,owner,f.id,state);
 assert.equal(old.value,'synthetic:Initial facts');assert.deepEqual(old.receipt,r1.receipt);
 assert.equal(current.value,'synthetic:Revised facts');assert.deepEqual(current.receipt,r2.receipt);
 assert.notEqual(old.receipt.payload_sha256,current.receipt.payload_sha256);
});

test('old operation remains idempotent after a newer head and does not create an audit write',async()=>{
 const f=await make(), original={...f.command(state,0),value:'synthetic:Initial facts'};
 const first=await save(f.e,owner,original);
 await f.put(state,1,'synthetic:Updated facts');
 assert.deepEqual(await save(f.e,owner,original),{receipt:first.receipt,replayed:true});
 const n=await f.e.DB.prepare("SELECT COUNT(*) AS n FROM audit WHERE case_id=? AND action='WRITE'").bind(f.id).first();
 assert.equal(n.n,2);
 assert.equal((await load(f.e,owner,f.id,state)).receipt.revision,2);
});

test('an operation ID cannot be reused for revised contents in the same case',async()=>{
 const f=await make(), original={...f.command(state,0),value:'synthetic:Initial facts'};
 await save(f.e,owner,original);
 await assert.rejects(save(f.e,owner,{...original,value:'synthetic:Changed facts'}),/OPERATION_CONFLICT/);
 assert.equal((await load(f.e,owner,f.id,state)).value,original.value);
});

test('identifier reused by a second authorized case cannot replay first case data',async()=>{
 const a=await make(),b=await make(),cmd={...a.command(state,0),value:'synthetic:Only case A'};
 await save(a.e,owner,cmd);
 await assert.rejects(save(b.e,owner,{...cmd,case_id:b.id}),/OPERATION_CONFLICT/);
 await assert.rejects(load(b.e,owner,b.id,state),/NOT_FOUND/);
});

test('context excludes a different case even when one principal has both grants',async()=>{
 const a=await make(),b=await make();
 await a.put(state,0,'synthetic:Facts A');await b.put(state,0,'synthetic:Facts B');
 const context=await recoverContext(a.e,owner,a.id);
 assert.deepEqual(context.map(r=>[r.receipt.case_id,r.value]),[[a.id,'synthetic:Facts A']]);
});

test('historical read and checkpoint resume both require current grant after revocation',async()=>{
 const f=await make();
 await checkpointPaicp(f.e,owner,f.command(pstate,0),init);
 await f.e.DB.prepare('DELETE FROM grants WHERE case_id=? AND principal_sub=?').bind(f.id,owner.sub).run();
 await assert.rejects(loadRevision(f.e,owner,f.id,pstate,1),/ACCESS_DENIED/);
 await assert.rejects(resumePaicp(f.e,owner,f.id,pstate,manifest),/ACCESS_DENIED/);
});

test('a separately granted auditor sees who authored each revision',async()=>{
 const f=await make();
 await f.e.DB.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(f.id,coworker.sub).run();
 await f.put(state,0,'synthetic:Original entry');
 await f.put(state,1,'synthetic:Coauthor entry',coworker);
 assert.equal((await loadRevision(f.e,coworker,f.id,state,1)).receipt.actor_sub,owner.sub);
 assert.equal((await load(f.e,owner,f.id,state)).receipt.actor_sub,coworker.sub);
});

test('retained historical checkpoint exposes only the old prefix after newer completion',async()=>{
 const f=await make();
 await checkpointPaicp(f.e,owner,f.command(pstate,0),init);
 await checkpointPaicp(f.e,owner,f.command(pstate,1),advance);
 await checkpointPaicp(f.e,owner,f.command(pstate,2),{...advance,block_sha256:secondBlock});
 const before=JSON.parse((await loadRevision(f.e,owner,f.id,pstate,2)).value).progress;
 assert.equal(before.completed.length,1);
 assert.equal(before.completed[0].block_sha256,firstBlock);
 assert.equal((await resumePaicp(f.e,owner,f.id,pstate,manifest)).progress.completed_count,2);
});

test('a competing checkpoint writer cannot leave an orphan operation or audit row',async()=>{
 const f=await make();
 await checkpointPaicp(f.e,owner,f.command(pstate,0),init);
 const writes=await Promise.allSettled([
  checkpointPaicp(f.e,owner,f.command(pstate,1),advance),
  checkpointPaicp(f.e,owner,f.command(pstate,1),{...advance,result_sha256:'e'.repeat(64)})
 ]);
 assert.equal(writes.filter(x=>x.status==='fulfilled').length,1);
 const ops=await f.e.DB.prepare('SELECT COUNT(*) AS n FROM operations WHERE case_id=?').bind(f.id).first();
 const audit=await f.e.DB.prepare("SELECT COUNT(*) AS n FROM audit WHERE case_id=? AND action='WRITE'").bind(f.id).first();
 assert.equal(ops.n,2);assert.equal(audit.n,2);
});

test('host with a different attestation key cannot accept old revisions',async()=>{
 const f=await make();
 await checkpointPaicp(f.e,owner,f.command(pstate,0),init);
 const other={...f.e,RECEIPT_SECRET:'LOCAL_TEST_CONTEXT_WRONG_KEY_3333333333'};
 await assert.rejects(resumePaicp(other,owner,f.id,pstate,manifest),/RECEIPT_INVALID/);
 assert.equal((await resumePaicp(f.e,owner,f.id,pstate,manifest)).receipt.revision,1);
});

test('resume after a host process restart rechecks the persisted case grant',async()=>{
 const f=await make();
 await checkpointPaicp(f.e,owner,f.command(pstate,0),init);
 const prior=await checkpointPaicp(f.e,owner,f.command(pstate,1),advance);
 await px.dispose();
 px=await open(path);
 const e={...BASE,DB:px.env.DB};
 await assert.rejects(resumePaicp(e,coworker,f.id,pstate,manifest),/ACCESS_DENIED/);
 const resumed=await resumePaicp(e,owner,f.id,pstate,manifest);
 assert.deepEqual(resumed.receipt,prior.receipt);
 assert.equal(resumed.progress.next_block_sha256,secondBlock);
});

test('a missing historical version is not replaced by the current head',async()=>{
 const f=await make();
 await f.put(state,0,'synthetic:Old state');
 await assert.rejects(loadRevision(f.e,owner,f.id,state,2),/NOT_FOUND/);
 await assert.rejects(loadRevision(f.e,owner,f.id,state,0),/INVALID_REVISION/);
 assert.equal((await load(f.e,owner,f.id,state)).receipt.revision,1);
});

test('D1 denies deletion of accepted PAICP revisions and preserves their replay receipts',async()=>{
 const f=await make();
 const command=f.command(pstate,0);
 const original=await checkpointPaicp(f.e,owner,command,init);
 await checkpointPaicp(f.e,owner,f.command(pstate,1),advance);
 await assert.rejects(f.e.DB.prepare('DELETE FROM operations WHERE operation_id=?').bind(command.operation_id).run(),/IMMUTABLE_OPERATIONS/);
 assert.deepEqual(await checkpointPaicp(f.e,owner,command,init),{receipt:original.receipt,replayed:true});
});

test('D1 denies rewriting the audit for an authorized checkpoint read',async()=>{
 const f=await make();
 const one=await checkpointPaicp(f.e,owner,f.command(pstate,0),init);
 await resumePaicp(f.e,owner,f.id,pstate,manifest);
 const q="SELECT audit_id,principal_sub,outcome FROM audit WHERE case_id=? AND operation_id=? AND action='READ'";
 const binds=[f.id,one.receipt.operation_id];
 const prior=await f.e.DB.prepare(q).bind(...binds).first();
 assert.equal(prior.principal_sub,owner.sub);
 await assert.rejects(f.e.DB.prepare("UPDATE audit SET outcome='ALTERED' WHERE audit_id=?").bind(prior.audit_id).run(),/IMMUTABLE_AUDIT/);
 assert.deepEqual(await f.e.DB.prepare(q).bind(...binds).first(),prior);
});

test('reviewing the wrong manifest does not relabel the persisted checkpoint',async()=>{
 const f=await make();
 const original=await checkpointPaicp(f.e,owner,f.command(pstate,0),init);
 await assert.rejects(resumePaicp(f.e,owner,f.id,pstate,'9'.repeat(64)),/PAICP_CHECKPOINT_BINDING_MISMATCH/);
 assert.deepEqual((await resumePaicp(f.e,owner,f.id,pstate,manifest)).receipt,original.receipt);
});

test('document index revisions preserve exact folios and identify only impacted fiches',async()=>{
 const {persistPaicpDocumentIndex,recoverPaicpDocumentIndex,comparePaicpDocumentIndexRevisions}=await import('../.test-build/memory-v2/service.js');
 const f=await make(), h=n=>n.toString(16).padStart(64,'0'), docState='TEST-PAICP-DOC-VERSIONED';
 const mkDoc=(id,n,folio)=>({document_id:'TEST-DOC-INV-'+id,sha256:h(n),original_ref:'originals/'+h(n),
  page_count:1,pages:[{ordinal:1,page_sha256:h(n+100),printed_folio:folio,folio_state:'VERIFIED'}]});
 const mkFiche=(id,folio)=>({fiche_id:'TEST-FICHE-INV-'+id,document_id:'TEST-DOC-INV-'+id,ordinal:1,
  printed_folio:folio,relation:id==='AAA'?'EXCULPATORY':'CONTEXT',fragment_sha256:h(id==='AAA'?231:232)});
 const original={schema:1,case_id:f.id,originals:[mkDoc('AAA',1,'100'),mkDoc('BBB',2,'902')],
  fiches:[mkFiche('AAA','100'),mkFiche('BBB','902')]};
 const updated={schema:1,case_id:f.id,originals:[mkDoc('AAA',3,'101'),mkDoc('BBB',2,'902')],
  fiches:[mkFiche('AAA','101'),mkFiche('BBB','902')]};
 const start=await persistPaicpDocumentIndex(f.e,owner,f.command(docState,0),original);
 const later=await persistPaicpDocumentIndex(f.e,owner,f.command(docState,1),updated);
 const old=await recoverPaicpDocumentIndex(f.e,owner,f.id,docState,1);
 const current=await recoverPaicpDocumentIndex(f.e,owner,f.id,docState);
 assert.deepEqual(old.receipt,start.receipt);
 assert.deepEqual(current.receipt,later.receipt);
 assert.equal(old.index.value.fiches[0].printed_folio,'100');
 assert.equal(current.index.value.fiches[0].printed_folio,'101');
 assert.equal(old.index.value.fiches[0].relation,'EXCULPATORY');
 assert.equal(current.index.document_coverage_verified,false);
 const delta=await comparePaicpDocumentIndexRevisions(f.e,owner,f.id,docState,1,2);
 assert.deepEqual(delta.reconciliation.changed_document_ids,['TEST-DOC-INV-AAA']);
 assert.deepEqual(delta.reconciliation.unchanged_document_ids,['TEST-DOC-INV-BBB']);
 assert.deepEqual(delta.reconciliation.fiche_ids_to_review,['TEST-FICHE-INV-AAA']);
 await assert.rejects(recoverPaicpDocumentIndex(f.e,coworker,f.id,docState),/ACCESS_DENIED/);
 await assert.rejects(checkpointPaicp(f.e,owner,f.command(docState,0),init),/INVALID_PAICP_SCOPE/);
});

test('probative review dependencies survive restart and historical revisions never reclassify an assertion',async()=>{
 const {persistPaicpProbativeGraph,recoverPaicpProbativeGraph}=await import('../.test-build/memory-v2/service.js');
 const f=await make();const state='TEST-PAICP-GRAPH-CUSTODY';
 const id=x=>'TEST-PROB-CUSTODY-'+x;
 const h=n=>n.toString(16).padStart(64,'0');
 const link=(x,relation)=>({target:id(x),relation});
 const r=(x,kind,d,links)=>({id:id(x),kind,digest:h(d),links});
 const original={schema:1,caseId:f.id,nodes:[
  r('DOC','DOCUMENT',1,[]),r('OTHER','DOCUMENT',9,[]),
  r('SRC','EVIDENCE',2,[link('DOC','SOURCE')]),
  r('DEF','EXCULPATORY',3,[link('SRC','SUPPORTED_BY')]),
  r('HYP','HYPOTHESIS',4,[link('DEF','REFUTED_BY')]),
  r('CON','CONCLUSION',5,[link('HYP','DERIVED_FROM')])
 ]};
 const c1=f.command(state,0);
 const initial=await persistPaicpProbativeGraph(f.e,owner,c1,original);
 const amended=structuredClone(original);amended.nodes.find(n=>n.id===id('DOC')).digest=h(6);
 const c2=f.command(state,1);
 const next=await persistPaicpProbativeGraph(f.e,owner,c2,amended);
 const bad=structuredClone(amended);bad.nodes.find(n=>n.id===id('HYP')).kind='FACT';
 await assert.rejects(persistPaicpProbativeGraph(f.e,owner,f.command(state,2),bad),/PAICP_GRAPH_KIND_IMMUTABLE/);
 await px.dispose();px=await open(path);const e={...BASE,DB:px.env.DB};
 const prior=await recoverPaicpProbativeGraph(e,owner,f.id,state,1);
 const current=await recoverPaicpProbativeGraph(e,owner,f.id,state);
 assert.deepEqual(prior.receipt,initial.receipt);assert.deepEqual(current.receipt,next.receipt);
 assert.equal(prior.graph.nodes.find(n=>n.id===id('DOC')).digest,h(1));
 assert.equal(current.graph.nodes.find(n=>n.id===id('DOC')).digest,h(6));
 assert.deepEqual(current.delta.affectedThisRevision,['CON','DEF','DOC','HYP','SRC'].map(id));
 assert.equal(current.delta.independentlyValidated,false);
 assert.deepEqual(await persistPaicpProbativeGraph(e,owner,c2,amended),{receipt:next.receipt,replayed:true});
 await assert.rejects(recoverPaicpProbativeGraph(e,coworker,f.id,state),/ACCESS_DENIED/);
 await assert.rejects(save(e,owner,{...f.command(state,2),value:'synthetic:verified'}),/INVALID_COMMAND/);
});
