import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paicpBlockBytes,paicpBlockCommitment,paicpCoverageCommitment,verifyPaicpBlockOutputs,
 snapshotPaicpPacket,snapshotPaicpBlockOutputs} from '../src/memory-v2/paicp/paicp-binding.mjs';

const h = x=>x.repeat(64);
const caseId='TEST-BINDING', stateId='TEST-PAICP-REVIEW', manifestDigest=h('a');
async function fixture(){
 const a={evidence:[{id:'A'}],claims:[{id:'CLAIM-A'}],citations:[],calculations:[],
  contradictions:[],exculpatory:[],reviews:[],actors:[{id:'ACTOR'}],obligations:[],events:[],causalHypotheses:[]};
 const b=Object.fromEntries(Object.keys(a).map(k=>[k,[]]));
 b.evidence.push({id:'B'});b.exculpatory.push({id:'LATE',state:'open'});
 b.calculations.push({id:'S1',resultDigest:h('3')});b.events.push({id:'EVENT-LATE'});
 const packet={caseId,manifestDigest,inventory:{sourceSha256:manifestDigest,authorityReceiptRef:'R1'},
   documentReviews:[{ordinal:2,printedFolio:'17 v'}],duplicateReview:{groups:[]},
   evidencePacket:{caseId},chronology:{caseId}};
 for(const k of Object.keys(a)){
  const target=['actors','obligations','events','causalHypotheses'].includes(k)?packet.chronology:packet.evidencePacket;
  target[k]=[...a[k],...b[k]];
 }
 const coverage=await paicpCoverageCommitment(packet);
 const block=(id,rows,cover)=>({schema:'FABLE_PAICP_BLOCK_OUTPUT_V1',caseId,stateId,manifestDigest,
  blockSha256:h(id),coverageSha256:cover,rows});
 const blocks=[block('b',a,null),block('c',b,coverage)];
 const outputs=blocks.map(paicpBlockBytes);
 const checkpoint={case_id:caseId,manifest_sha256:manifestDigest,completed:await Promise.all(
   outputs.map(async (raw,i)=>({block_sha256:blocks[i].blockSha256,result_sha256:await paicpBlockCommitment(raw)})))};
 return {packet,outputs,checkpoint,blocks};
}
const run=({packet,outputs,checkpoint})=>verifyPaicpBlockOutputs(packet,outputs,checkpoint,stateId);
async function rehash(f,n,raw){
 f.outputs[n]=raw??paicpBlockBytes(f.blocks[n]);
 f.checkpoint.completed[n].result_sha256=await paicpBlockCommitment(f.outputs[n]);
}
test('exact ordered parents reconstruct the consolidated review',async()=>assert.equal(await run(await fixture()),null));
test('loss of one committed parent cannot be replaced by declared checkpoint completion',async()=>{
 const f=await fixture();f.outputs.length=1;
 assert.equal(await run(f),'PAICP_BLOCK_OUTPUTS_REQUIRED');
});
test('blocks reordered do not match authenticated sequence',async()=>{
 const f=await fixture();f.outputs.reverse();
 assert.equal(await run(f),'PAICP_BLOCK_RESULT_MISMATCH');
});
test('byte mutation is rejected even when content remains valid JSON',async()=>{
 const f=await fixture();f.outputs[1]+=' ';
 assert.equal(await run(f),'PAICP_BLOCK_RESULT_MISMATCH');
});
test('replayed content with same digest in a different session is rejected',async()=>{
 const f=await fixture();
 assert.equal(await verifyPaicpBlockOutputs(f.packet,f.outputs,f.checkpoint,'TEST-PAICP-OTHER'),
              'PAICP_BLOCK_SCOPE_OR_SCHEMA_MISMATCH');
});
test('authenticated digest alone does not legitimize another block identity',async()=>{
 const f=await fixture();f.blocks[1].blockSha256=h('e');await rehash(f,1);
 assert.equal(await run(f),'PAICP_BLOCK_SCOPE_OR_SCHEMA_MISMATCH');
});
test('authenticated digest alone does not legitimize a different case',async()=>{
 const f=await fixture();f.blocks[0].caseId='TEST-OTHER-TENANT';await rehash(f,0);
 assert.equal(await run(f),'PAICP_BLOCK_SCOPE_OR_SCHEMA_MISMATCH');
});
test('authenticated digest alone does not legitimize noncanonical JSON encoding',async()=>{
 const f=await fixture();await rehash(f,0,f.outputs[0]+'\n');
 assert.equal(await run(f),'PAICP_BLOCK_SCOPE_OR_SCHEMA_MISMATCH');
});
test('omitting a late exculpatory lead is detected without relying on coverage claims',async()=>{
 const f=await fixture();f.packet.evidencePacket.exculpatory=[];
 assert.equal(await run(f),'PAICP_CONSOLIDATED_ROWS_MISMATCH');
});
test('injecting a material assertion not in either committed block is detected',async()=>{
 const f=await fixture();f.packet.evidencePacket.claims.push({id:'EXTRA'});
 assert.equal(await run(f),'PAICP_CONSOLIDATED_ROWS_MISMATCH');
});
test('changing an observed amount or DATA evidence digest requires fresh checkpoint',async()=>{
 const f=await fixture();f.packet.evidencePacket.calculations=structuredClone(f.packet.evidencePacket.calculations);
 f.packet.evidencePacket.calculations[0].resultDigest=h('4');
 assert.equal(await run(f),'PAICP_CONSOLIDATED_ROWS_MISMATCH');
});
test('changing a printed folio after checkpoint is not a valid document review',async()=>{
 const f=await fixture();f.packet.documentReviews[0].printedFolio='18';
 assert.equal(await run(f),'PAICP_COVERAGE_COMMITMENT_MISMATCH');
});
test('omitting a neutral chronological event is still an integrity failure',async()=>{
 const f=await fixture();f.packet.chronology.events=[];
 assert.equal(await run(f),'PAICP_CONSOLIDATED_ROWS_MISMATCH');
});
test('accessors are not executed while taking the packet snapshot',()=>{
 let calls=0;
 const packet={get evidencePacket(){calls++;return {};}};
 assert.equal(snapshotPaicpPacket(packet),null);
 const outputs=[];
 Object.defineProperty(outputs,0,{enumerable:true,get(){calls++;return '{}';}});
 assert.equal(snapshotPaicpBlockOutputs(outputs),null);
 assert.equal(calls,0);
});
test('a plan cannot claim review from an empty proof list',()=>{
 assert.equal(snapshotPaicpBlockOutputs([]),null);
});
test('snapshot copies coverage before asynchronous verification',async()=>{
 const f=await fixture(), snap=snapshotPaicpPacket(f.packet);
 f.packet.documentReviews[0].printedFolio='swapped';
 assert.equal(await verifyPaicpBlockOutputs(snap,f.outputs,f.checkpoint,stateId),null);
 assert.equal(await run(f),'PAICP_COVERAGE_COMMITMENT_MISMATCH');
});
