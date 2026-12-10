import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paicpBlockBytes,paicpBlockCommitment,paicpCoverageCommitment} from '../src/memory-v2/paicp/paicp-binding.mjs';
import {assessPaicp, insufficiencyNotice} from '../src/memory-v2/paicp/paicp-closure.mjs';

const CASE='TEST-CASE-PAICP-LATE';
const H=x=>x.repeat(64);
const manifest=H('a');
const row=(id,attrs)=>({caseId:CASE,id,...attrs});
const originals=[
 {documentId:'FIRST',sha256:H('1'),pages:[{ordinal:1,sha256:H('2'),printedFolio:'101'}]},
 {documentId:'LATE',sha256:H('3'),pages:[{ordinal:1,sha256:H('4'),printedFolio:'902'}]},
];
const exhibit=(id,original)=>row(id,{documentId:original.documentId,sourceSha256:original.sha256,
 locator:'foja '+original.pages[0].printedFolio,pageOrdinal:1,pageSha256:original.pages[0].sha256});
const claim=(id,prop,...evidenceIds)=>row(id,{kind:'FACT',material:true,legal:false,quantitative:false,
 proposition:prop,evidenceIds,citationIds:[],calculationIds:[],basisClaimIds:[]});
const review=d=>({documentId:d.documentId,sha256:d.sha256,sourceVersion:'v1',
 original:{sha256:d.sha256,ref:'original-'+d.documentId},integrityReceiptRef:'integrity-'+d.documentId,
 classificationRef:'class-'+d.documentId,indexRef:'index-'+d.documentId,
 pages:d.pages.map(p=>({...p,reviewStatus:'EXAMINED',folioReviewRef:'folio-'+d.documentId,
  reviewRef:'page-'+d.documentId,textStatus:'NATIVE_TEXT_VERIFIED',textReviewRef:'text-'+d.documentId}))});
const binding=status=>({case_id:CASE,manifest_sha256:manifest,status});
const assess=(p,status)=>assessPaicp(p,binding(status));
const early=()=>({
 caseId:CASE,manifestDigest:manifest,
 inventory:{inventoryId:'late-test-inventory',sourceVersion:'v1',sourceSha256:manifest,
  authorityReceiptRef:'synthetic-inventory-receipt',expectedDocumentCount:2,expectedPageCount:2,documents:originals},
 documentReviews:[review(originals[0])],
 duplicateReview:{inventorySourceSha256:manifest,partialScan:{scannerVersion:'synthetic-test-v1',scanReceiptRef:'test-scan',policySha256:H('9')},exactGroups:[],partialCandidates:[]},
 evidencePacket:{caseId:CASE,evidence:[exhibit('E-FIRST',originals[0])],claims:[
  claim('C-FIRST','El primer registro de prueba atribuye la entrega a la fecha prevista.','E-FIRST')],
  citations:[],calculations:[],contradictions:[],exculpatory:[],reviews:[]},
 chronology:{caseId:CASE,actors:[row('ACTOR',{roleRef:'fixture-role',evidenceIds:['E-FIRST']})],
  obligations:[],events:[row('EVENT-FIRST',{actorId:'ACTOR',kind:'OBSERVATION',orientation:'SUPPORTING',
   startUTC:'2025-01-04T00:00:00Z',endUTC:'2025-01-04T00:00:00Z',evidenceIds:['E-FIRST']})],
  causalHypotheses:[]},
});
function appendLate(p) {
 p.documentReviews.push(review(originals[1]));
 const e=p.evidencePacket;
 e.evidence.push(exhibit('E-LATE',originals[1]));
 e.claims.push(claim('C-LATE','Un registro de recepción de prueba señala una fecha efectiva distinta.','E-LATE'));
 e.contradictions.push(row('CONFLICT',{material:true,state:'open',evidenceIds:['E-FIRST','E-LATE'],claimIds:['C-FIRST','C-LATE']}));
 e.exculpatory.push(row('EXCULPATORY',{material:true,state:'open',evidenceIds:['E-LATE'],claimIds:['C-FIRST']}));
 p.chronology.events.push(row('EVENT-LATE',{actorId:'ACTOR',kind:'OBSERVATION',orientation:'FAVORABLE',
  startUTC:'2025-01-03T00:00:00Z',endUTC:'2025-01-03T00:00:00Z',evidenceIds:['E-LATE']}));
 return p;
}
const handle=(entry,id)=>Object.assign(entry,{state:'addressed',
 disposition:'La fecha de recepción contradice la fecha preliminar y queda como alternativa material.',
 canonicalAdverseReviewRef:id});

test('el bloque tardío impide cierre prematuro y favorable, incluso tras completar todos los checkpoints',()=>{
 const first=early();
 // The early review is still incomplete if submitted when the host has finished processing both blocks.
 for(const status of ['ANALYSIS_IN_PROGRESS','BLOCKS_COMPLETE']){
  const r=assess(first,status);
  assert.equal(r.state,'EVIDENCE_INCOMPLETE');
  assert.equal(r.definitive,false);
  assert.equal(r.gaps.some(x=>x.code==='DOCUMENT_REVIEW_MISSING'),true);
 }
 const completePacket=appendLate(early());
 const pre=assess(completePacket,'ANALYSIS_IN_PROGRESS');
 assert.equal(pre.state,'ANALYSIS_IN_PROGRESS');
 assert.equal(pre.definitive,false);
 const after=assess(completePacket,'BLOCKS_COMPLETE');
 assert.equal(after.state,'CONTRADICTIONS_PENDING');
 assert.equal(after.definitive,false);
 assert.equal(after.gaps.filter(x=>x.code==='MATERIAL_ADVERSE_OPEN').length,2);
 assert.equal(after.timeline.find(x=>x.id==='EVENT-LATE').orientation,'FAVORABLE');
 assert.deepEqual(after.timeline.map(x=>x.id),['EVENT-LATE','EVENT-FIRST']);
 handle(completePacket.evidencePacket.contradictions[0],'synthetic-contradiction-review');
 const half=assess(completePacket,'BLOCKS_COMPLETE');
 assert.equal(half.state,'CONTRADICTIONS_PENDING');
 assert.equal(insufficiencyNotice(half).definitive,false);
 assert(half.gaps.some(x=>x.code==='MATERIAL_ADVERSE_OPEN'&&x.field==='exculpatory'));
 handle(completePacket.evidencePacket.exculpatory[0],'synthetic-exculpatory-review');
 const fullyAddressed=assess(completePacket,'BLOCKS_COMPLETE');
 assert.equal(fullyAddressed.gaps.length,0,JSON.stringify(fullyAddressed.gaps));
 assert.equal(fullyAddressed.state,'VALIDATION_PENDING');
 assert.equal(fullyAddressed.definitive,false);
 assert.equal(fullyAddressed.trust,'STRUCTURAL_ONLY');
 assert(Object.values(fullyAddressed.accreditation).every(v=>v===false));
});

test('un descargo de otro documento no puede sustituir una foja tardía autenticada',()=>{
 const packet=appendLate(early());
 handle(packet.evidencePacket.contradictions[0],'synthetic-contradiction-review');
 handle(packet.evidencePacket.exculpatory[0],'synthetic-exculpatory-review');
 packet.evidencePacket.evidence[1].pageSha256=H('2');
 const result=assess(packet,'BLOCKS_COMPLETE');
 assert.equal(result.state,'EVIDENCE_INCOMPLETE');
 assert.equal(result.definitive,false);
 assert(result.gaps.some(x=>x.code==='TRACE'&&x.ref==='E-LATE'));
});


test('la defensa presentada tras reinicio se evalúa sobre el checkpoint D1 restaurado',async()=>{
 const {mkdtemp,readFile,rm}=await import('node:fs/promises');
 const {join}=await import('node:path');
 const {tmpdir}=await import('node:os');
 const {getPlatformProxy}=await import('wrangler');
 const {checkpointPaicp,reviewPaicpStructure,resumePaicp}=await import('../.test-build/memory-v2/service.js');
 const path=await mkdtemp(join(tmpdir(),'paicp-late-d1-'));
 const open=()=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path},remoteBindings:false});
 let a,b;
 const principal={sub:'paicp-late-fixture-owner'};
 const scope={case_id:CASE,state_id:'TEST-PAICP-LATE-0001'};
 const packet=appendLate(early());
 const firstPacket=early();
 const chunk=(source,offset,blockSha256,coverageSha256)=>({
  schema:'FABLE_PAICP_BLOCK_OUTPUT_V1',caseId:CASE,stateId:scope.state_id,manifestDigest:manifest,blockSha256,coverageSha256,
  rows:Object.fromEntries([...Object.entries(source.evidencePacket),...Object.entries(source.chronology)]
   .filter(([k])=>k!=='caseId').map(([k,rows])=>[k,rows.slice(offset?(firstPacket.evidencePacket[k]||firstPacket.chronology[k]).length:0)]))
 });
 const outputs=[paicpBlockBytes(chunk(firstPacket,false,H('b'),null)),
   paicpBlockBytes(chunk(packet,true,H('c'),await paicpCoverageCommitment(packet)))];
 const [hashOne,hashTwo]=await Promise.all(outputs.map(paicpBlockCommitment));
 const command=(n)=>({...scope,operation_id:'TEST-OP-PAICP-LATE-'+String(n).padStart(5,'0'),expected_revision:n-1});
 const env=x=>({DB:x.env.DB,RECEIPT_SECRET:'LOCAL_TEST_ONLY_PAICP_LATE_0123456789',MEMORY_V2_TEST_ONLY:'true'});
 try {
  a=await open();
  const db=a.env.DB;
  const sql=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(s=>!s.trimStart().startsWith('--')).join('\n');
  for(const statement of sql.split(/;\s*\n/).map(x=>x.trim()).filter(Boolean))
   await db.prepare(statement.replace(/;$/,'')).run();
  await db.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(CASE).run();
  await db.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(CASE,principal.sub).run();
  await checkpointPaicp(env(a),principal,command(1),
   {action:'init',manifest_sha256:manifest,block_sha256s:[H('b'),H('c')]});
  const prior=await checkpointPaicp(env(a),principal,command(2),
   {action:'advance',manifest_sha256:manifest,block_sha256:H('b'),result_sha256:hashOne});
  const r1=await reviewPaicpStructure(env(a),principal,CASE,scope.state_id,manifest,early());
  assert.equal(r1.result.state,'EVIDENCE_INCOMPLETE');
  await a.dispose();a=null;
  b=await open();
  const recovered=await resumePaicp(env(b),principal,CASE,scope.state_id,manifest);
  assert.deepEqual(recovered.receipt,prior.receipt);
  assert.equal(recovered.progress.next_block_sha256,H('c'));
  await checkpointPaicp(env(b),principal,command(3),
   {action:'advance',manifest_sha256:manifest,block_sha256:H('c'),result_sha256:hashTwo});
  const r2=await reviewPaicpStructure(env(b),principal,CASE,scope.state_id,manifest,packet,outputs);
  assert.equal(r2.result.state,'CONTRADICTIONS_PENDING');
  assert.equal(r2.result.definitive,false);
  assert.equal(r2.receipt.revision,3);
  assert(r2.result.gaps.some(x=>x.code==='MATERIAL_ADVERSE_OPEN'&&x.field==='exculpatory'));
  const omitted=structuredClone(packet);
  omitted.evidencePacket.exculpatory=[];
  const rejected=await reviewPaicpStructure(env(b),principal,CASE,scope.state_id,manifest,omitted,outputs);
  assert.equal(rejected.result.state,'VALIDATION_FAILED');
  assert.equal(rejected.result.code,'PAICP_CONSOLIDATED_ROWS_MISMATCH');
  const unbound=await reviewPaicpStructure(env(b),principal,CASE,scope.state_id,manifest,packet);
  assert.equal(unbound.result.code,'PAICP_BLOCK_OUTPUTS_REQUIRED');
  handle(packet.evidencePacket.contradictions[0],'synthetic-contradiction-review');
  handle(packet.evidencePacket.exculpatory[0],'synthetic-exculpatory-review');
  const r3=await reviewPaicpStructure(env(b),principal,CASE,scope.state_id,manifest,packet,outputs);
  assert.equal(r3.result.code,'PAICP_CONSOLIDATED_ROWS_MISMATCH');
  assert.deepEqual(r3.receipt,r2.receipt); // review did not write a new checkpoint or accreditation
 }finally{if(a)await a.dispose();if(b)await b.dispose();await rm(path,{recursive:true,force:true});}
});

test('custody restores exact prior analysis after restart without resubmitting the output',async()=>{
 const {mkdtemp,readFile,rm}=await import('node:fs/promises');
 const {join}=await import('node:path');
 const {tmpdir}=await import('node:os');
 const {getPlatformProxy}=await import('wrangler');
 const {checkpointPaicp,persistPaicpInvestigationBlock,resumePaicpInvestigation,save}=await import('../.test-build/memory-v2/service.js');
 const path=await mkdtemp(join(tmpdir(),'paicp-investigation-'));
 const open=()=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path},remoteBindings:false});
 let a,b,c;
 const principal={sub:'paicp-investigation-owner'};
 const scope={case_id:CASE,state_id:'TEST-PAICP-INVESTIGATION-0001'};
 const cmd=(n,r)=>({...scope,operation_id:'TEST-OP-INVESTIGATION-'+String(n).padStart(5,'0'),expected_revision:r});
 const env=x=>({DB:x.env.DB,RECEIPT_SECRET:'LOCAL_TEST_ONLY_INVESTIGATION_1111111111',MEMORY_V2_TEST_ONLY:'true'});
 const original=early(),packet=appendLate(early());
 packet.evidencePacket.claims[1].kind='INFERENCE';
 const pick=source=>({inventory:source.inventory,documentReviews:source.documentReviews,duplicateReview:source.duplicateReview});
 const chunk=(p,delta,blockSha256,coverageSha256)=>paicpBlockBytes({
  schema:'FABLE_PAICP_BLOCK_OUTPUT_V1',caseId:CASE,stateId:scope.state_id,manifestDigest:manifest,blockSha256,coverageSha256,
  rows:Object.fromEntries([...Object.entries(p.evidencePacket),...Object.entries(p.chronology)]
    .filter(([k])=>k!=='caseId')
    .map(([k,x])=>[k,x.slice(delta?(original.evidencePacket[k]||original.chronology[k]).length:0)]))
 });
 try{
  a=await open();
  const sql=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(s=>!s.trimStart().startsWith('--')).join('\n');
  for(const statement of sql.split(/;\s*\n/).map(s=>s.trim()).filter(Boolean))
    await a.env.DB.prepare(statement.replace(/;$/,'')).run();
  await a.env.DB.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(CASE).run();
  await a.env.DB.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(CASE,principal.sub).run();
  await checkpointPaicp(env(a),principal,cmd(1,0),{action:'init',manifest_sha256:manifest,block_sha256s:[H('b'),H('c')]});
  const first={manifest_sha256:manifest,block_sha256:H('b'),output:chunk(original,false,H('b'),null),coverage:null};
  const write=await persistPaicpInvestigationBlock(env(a),principal,cmd(2,1),first);
  const raw=await a.env.DB.prepare('SELECT payload_json FROM heads WHERE case_id=?').bind(CASE).first();
  assert.match(raw.payload_json,/^v1:/);
  assert(!raw.payload_json.includes('E-FIRST'));
  await a.dispose();a=null;
  b=await open();
  const partial=await resumePaicpInvestigation(env(b),principal,CASE,scope.state_id,manifest);
  assert.deepEqual(partial.receipt,write.receipt);
  assert.equal(partial.complete,false);
  assert.equal(partial.review,null);
  assert.deepEqual(partial.packet.evidencePacket.evidence,original.evidencePacket.evidence);
  assert.deepEqual(await persistPaicpInvestigationBlock(env(b),principal,cmd(2,1),first),{receipt:write.receipt,replayed:true});
  await assert.rejects(save(env(b),principal,{...cmd(20,2),value:'synthetic:overwrite'}),/INVALID_COMMAND/);
  await assert.rejects(checkpointPaicp(env(b),principal,cmd(3,2),{action:'advance',manifest_sha256:manifest,
   block_sha256:H('c'),result_sha256:H('e')}),/PAICP_CUSTODY_DOWNGRADE_DENIED/);
  const second={manifest_sha256:manifest,block_sha256:H('c'),output:chunk(packet,true,H('c'),await paicpCoverageCommitment(packet)),
   coverage:pick(packet)};
  const forged=structuredClone(second);forged.coverage.inventory.documents[1].pages[0].printedFolio='903';
  await assert.rejects(persistPaicpInvestigationBlock(env(b),principal,cmd(3,2),forged),/PAICP_CUSTODY_COVERAGE_UNBOUND/);
  const finish=await persistPaicpInvestigationBlock(env(b),principal,cmd(3,2),second);
  await b.dispose();b=null;
  c=await open();
  const recovered=await resumePaicpInvestigation(env(c),principal,CASE,scope.state_id,manifest);
  assert.deepEqual(recovered.receipt,finish.receipt);
  assert.equal(recovered.complete,true);
  assert.deepEqual(recovered.packet,packet);
  assert.equal(recovered.packet.evidencePacket.claims[1].kind,'INFERENCE');
  assert.equal(recovered.packet.inventory.documents[1].pages[0].printedFolio,'902');
  assert.equal(recovered.review.state,'CONTRADICTIONS_PENDING');
  assert.equal(recovered.review.definitive,false);
  await assert.rejects(resumePaicpInvestigation(env(c),{sub:'not-permitted'},CASE,scope.state_id,manifest),/ACCESS_DENIED/);
  // A prior hash-only checkpoint must be reported as missing, not a recovered analysis.
  const old={...scope,state_id:'TEST-PAICP-LEGACY-DIGESTS'};
  await checkpointPaicp(env(c),principal,{...cmd(4,0),...old},{action:'init',manifest_sha256:manifest,block_sha256s:[H('b')]});
  await checkpointPaicp(env(c),principal,{...cmd(5,1),...old},{action:'advance',manifest_sha256:manifest,block_sha256:H('b'),result_sha256:H('e')});
  await assert.rejects(resumePaicpInvestigation(env(c),principal,CASE,old.state_id,manifest),/PAICP_CUSTODY_RECORD_MISSING/);
 }finally{if(a)await a.dispose();if(b)await b.dispose();if(c)await c.dispose();await rm(path,{recursive:true,force:true});}
});

test('a separate session binds only the exact independently returned D06 receipt; no accreditation by association',async()=>{
 const {mkdtemp,readFile,rm}=await import('node:fs/promises');
 const {join}=await import('node:path');
 const {tmpdir}=await import('node:os');
 const {getPlatformProxy}=await import('wrangler');
 const {checkpointPaicp,persistPaicpInvestigationBlock,recoverPaicpSession,preparePaicpContentForVerifier}=await import('../.test-build/memory-v2/service.js');
 const {authorizedRequest}=await import('../.test-build/memory-v2/worker.js');
 const path=await mkdtemp(join(tmpdir(),'paicp-d06-linked-'));
 const open=()=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path},remoteBindings:false});
 let a;
 const principal={sub:'paicp-session-owner'};
 const env=()=>({DB:a.env.DB,RECEIPT_SECRET:'LOCAL_TEST_ONLY_PAICP_D06_SESSION1111111',MEMORY_V2_TEST_ONLY:'true'});
 const base={caseId:CASE,stateId:'TEST-PAICP-D06-SESSION',manifestSha256:manifest,revision:2};
 const sequence=n=>'TEST-OP-SESSION-'+String(n).padStart(5,'0');
 const cmd=(n,rev)=>({case_id:CASE,state_id:base.stateId,operation_id:sequence(n),expected_revision:rev});
 const p=appendLate(early());
 handle(p.evidencePacket.contradictions[0],'test-contradiction-review');
 handle(p.evidencePacket.exculpatory[0],'test-exculpatory-review');
 const coverage={inventory:p.inventory,documentReviews:p.documentReviews,duplicateReview:p.duplicateReview};
 const output=paicpBlockBytes({schema:'FABLE_PAICP_BLOCK_OUTPUT_V1',caseId:CASE,stateId:base.stateId,
  manifestDigest:manifest,blockSha256:H('b'),coverageSha256:await paicpCoverageCommitment(p),
  rows:Object.fromEntries([...Object.entries(p.evidencePacket),...Object.entries(p.chronology)].filter(([k])=>k!=='caseId'))});
 try{
  a=await open();
  const sql=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(s=>!s.trimStart().startsWith('--')).join('\n');
  for(const statement of sql.split(/;\s*\n/).map(s=>s.trim()).filter(Boolean))await a.env.DB.prepare(statement.replace(/;$/,'')).run();
  await a.env.DB.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(CASE).run();
  await a.env.DB.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(CASE,principal.sub).run();
  await checkpointPaicp(env(),principal,cmd(1,0),{action:'init',manifest_sha256:manifest,block_sha256s:[H('b')]});
  const incomplete=await recoverPaicpSession(env(),principal,{...base,revision:1});
  assert.equal(incomplete.decisionStatus,'NOT_ELIGIBLE');
  assert.equal(incomplete.target,undefined);
  await persistPaicpInvestigationBlock(env(),principal,cmd(2,1),{manifest_sha256:manifest,block_sha256:H('b'),output,coverage});
  await assert.rejects(recoverPaicpSession(env(),principal,{...base,revision:1}),/PAICP_SESSION_REVISION_CHANGED/);
  const pending=await recoverPaicpSession(env(),principal,base);
  assert.equal(pending.decisionStatus,'D06_RECEIPT_PENDING');
  const {spawnSync}=await import('node:child_process');
  const full=await preparePaicpContentForVerifier(env(),principal,base);
  const witness={
   caseId:CASE,manifestSha256:manifest,
   duplicateReview:{inventorySourceSha256:manifest,partialScan:{scannerVersion:'synthetic-test-v1',scanReceiptRef:'test-scan',policySha256:H('9')},exactGroups:[],partialCandidates:[]},
   documents:originals.map(d=>({...d,sourceVersion:'v1',pages:d.pages.map(p=>({...p,textStatus:'NATIVE_TEXT_VERIFIED'}))})),
   evidence:[exhibit('E-FIRST',originals[0]),exhibit('E-LATE',originals[1])],
   claims:[claim('C-FIRST','El primer registro de prueba atribuye la entrega a la fecha prevista.','E-FIRST'),
    claim('C-LATE','Un registro de recepción de prueba señala una fecha efectiva distinta.','E-LATE')],
   citations:[],calculations:[],
   contradictions:[handle(row('CONFLICT',{material:true,state:'open',evidenceIds:['E-FIRST','E-LATE'],claimIds:['C-FIRST','C-LATE']}),'test-contradiction-review')],
   exculpatory:[handle(row('EXCULPATORY',{material:true,state:'open',evidenceIds:['E-LATE'],claimIds:['C-FIRST']}),'test-exculpatory-review')],
   reviews:[],actors:[row('ACTOR',{roleRef:'fixture-role',evidenceIds:['E-FIRST']})],obligations:[],causalHypotheses:[],
   events:[row('EVENT-FIRST',{actorId:'ACTOR',kind:'OBSERVATION',orientation:'SUPPORTING',
    startUTC:'2025-01-04T00:00:00Z',endUTC:'2025-01-04T00:00:00Z',evidenceIds:['E-FIRST']}),
    row('EVENT-LATE',{actorId:'ACTOR',kind:'OBSERVATION',orientation:'FAVORABLE',
    startUTC:'2025-01-03T00:00:00Z',endUTC:'2025-01-03T00:00:00Z',evidenceIds:['E-LATE']})],
  };
  const verify=body=>{
   const runner='import json,sys; from fable_runtime.paicp_content import verify_content; r,a=json.load(sys.stdin); print(json.dumps(verify_content(r,a)))';
   const result=spawnSync('python3',['-c',runner],{cwd:'plugin-candidate/runtime',input:JSON.stringify([body,witness]),encoding:'utf8',timeout:5000});
   assert.equal(result.status,0,result.stderr);
   return JSON.parse(result.stdout);
  };
  const checked=verify(full.request);assert.equal(checked.status,'CONTENT_CHECKED_TEST_ONLY',checked.reason);
  const missing=structuredClone(full.request);
  missing.packet.evidencePacket.exculpatory=[];
  assert.equal(verify(missing).reason,'ADVERSE_OR_REVIEW_MISSING_OR_CHANGED');

  const req=(n)=>new Request('https://local.test/v2/memory',{method:'POST',headers:{'content-type':'application/json','x-fable-verification':'LOCAL_TEST_D06_TRANSPORT_ONLY'},body:JSON.stringify({
   action:'legal_validate',case_id:CASE,state_id:pending.target.decisionStateId,operation_id:sequence(n),expected_revision:0})});
  // Simulate only the independent network boundary; exercise real Worker mediation, persistence and readback.
  const config=hash=>({...env(),D06_BRIDGE_TOKEN:'ONLY_LOCAL_D06_FIXTURE_12345678901234',D06_VERIFIER:{async fetch(request){
   const x=await request.json(),now=Date.now()/1000;
   return Response.json({...x,status:'PASS',memory_authorization:{case_id:CASE,permissions:['LEGAL_VALIDATE'],issued_at:now-1,expires_at:now+10},
    legal_decision:{outcome:'PASS',envelope_sha256:H('1'),output_sha256:hash,sources_sha256:H('2')}});
  }}});
  assert.equal((await authorizedRequest(req(3),env(),principal)).status,403);
  assert.equal((await authorizedRequest(req(4),config(H('e')),principal)).status,400);
  assert.equal((await authorizedRequest(req(5),config(pending.target.outputSha256),principal)).status,200);
  await a.dispose();a=null;a=await open();
  const restored=await recoverPaicpSession(env(),principal,base);
  assert.equal(restored.decisionStatus,'D06_LEGAL_RECEIPT_LINKED');
  assert.equal(restored.decision.outcome,'PASS');
  assert.deepEqual(restored.target,pending.target);
  assert.deepEqual(restored.packet,p);
  assert.equal(restored.paicpIndependentlyVerified,false);
  assert.equal(restored.readyForCases,false);
  await a.env.DB.prepare('DELETE FROM grants WHERE case_id=? AND principal_sub=?').bind(CASE,principal.sub).run();
  await assert.rejects(recoverPaicpSession(env(),principal,base),/ACCESS_DENIED/);
 }finally{if(a)await a.dispose();await rm(path,{recursive:true,force:true});}
});
