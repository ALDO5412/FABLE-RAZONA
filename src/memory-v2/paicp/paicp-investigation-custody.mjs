// Internal custody of the exact block bytes, not an alternate memory or analysis engine.
import {paicpBlockBytes,paicpBlockCommitment,paicpCoverageCommitment,verifyPaicpBlockOutputs} from './paicp-binding.mjs';

export const MAX_CUSTODY_BLOCKS=10;
const LIMIT=20*1024;
const bytes=new TextEncoder();
const sha=/^[a-f0-9]{64}$/;
const evidence=['evidence','claims','citations','calculations','contradictions','exculpatory','reviews'];
const chronology=['actors','obligations','events','causalHypotheses'];
const all=[...evidence,...chronology];
const keys=(o,want)=>o&&typeof o==='object'&&!Array.isArray(o)&&
 Object.keys(o).sort().join(',')===[...want].sort().join(',');
export class CustodyFault extends Error {}

export async function examineStoredPaicpBlock(record,ctx){
 if(!keys(record,['output','coverage'])||typeof record.output!=='string'||
    record.output.length>LIMIT||bytes.encode(record.output).length>LIMIT)
  throw new CustodyFault('PAICP_CUSTODY_RECORD_INVALID');
 try{
  const block=JSON.parse(record.output);
  if(!keys(block,['schema','caseId','stateId','manifestDigest','blockSha256','coverageSha256','rows'])||
     paicpBlockBytes(block)!==record.output||block.schema!=='FABLE_PAICP_BLOCK_OUTPUT_V1'||
     block.caseId!==ctx.caseId||block.stateId!==ctx.stateId||
     block.manifestDigest!==ctx.manifestSha256||block.blockSha256!==ctx.blockSha256||
     !keys(block.rows,all)||all.some(k=>!Array.isArray(block.rows[k])||
        block.rows[k].some(row=>!row||typeof row!=='object'||Array.isArray(row)||row.caseId!==ctx.caseId)))
   throw new CustodyFault('PAICP_CUSTODY_BLOCK_SCOPE');
  if(ctx.last){
   if(!keys(record.coverage,['inventory','documentReviews','duplicateReview'])||
      record.coverage.inventory?.sourceSha256!==ctx.manifestSha256||
      typeof block.coverageSha256!=='string'||!sha.test(block.coverageSha256)||
      await paicpCoverageCommitment(record.coverage)!==block.coverageSha256)
    throw new CustodyFault('PAICP_CUSTODY_COVERAGE_UNBOUND');
  }else if(record.coverage!==null||block.coverageSha256!==null)
   throw new CustodyFault('PAICP_CUSTODY_COVERAGE_UNBOUND');
  return {block,resultSha256:await paicpBlockCommitment(record.output)};
 }catch(e){
  if(e instanceof CustodyFault)throw e;
  throw new CustodyFault('PAICP_CUSTODY_RECORD_INVALID');
 }
}

export async function restoreStoredPaicpBlocks(records,checkpoint,stateId){
 const {case_id:caseId,manifest_sha256:manifestDigest,completed,block_sha256s:plan}=checkpoint;
 if(plan.length>MAX_CUSTODY_BLOCKS)throw new CustodyFault('PAICP_CUSTODY_PLAN_LIMIT');
 if(records.length!==completed.length)throw new CustodyFault('PAICP_CUSTODY_RECORD_MISSING');
 const last=records.length===plan.length;
 const evidencePacket={caseId,...Object.fromEntries(evidence.map(k=>[k,[]]))};
 const timeline={caseId,...Object.fromEntries(chronology.map(k=>[k,[]]))};
 const claimIds=new Set();
 for(let i=0;i<records.length;i++){
  const ctx={caseId,stateId,manifestSha256:manifestDigest,blockSha256:plan[i],last:i===plan.length-1};
  const {block,resultSha256}=await examineStoredPaicpBlock(records[i],ctx);
  if(resultSha256!==completed[i].result_sha256)throw new CustodyFault('PAICP_CUSTODY_RESULT_MISMATCH');
  for(const row of block.rows.claims){
   // Never replace a prior assertion by another type under the same ID when joining.
   if(typeof row.id!=='string'||claimIds.has(row.id))throw new CustodyFault('PAICP_CUSTODY_CLAIM_ID_CONFLICT');
   claimIds.add(row.id);
  }
  for(const k of evidence)evidencePacket[k].push(...block.rows[k]);
  for(const k of chronology)timeline[k].push(...block.rows[k]);
 }
 const packet={caseId,manifestDigest,evidencePacket,chronology:timeline,...(last?records.at(-1).coverage:{})};
 if(last){
  const code=await verifyPaicpBlockOutputs(packet,records.map(x=>x.output),checkpoint,stateId);
  if(code)throw new CustodyFault(code);
 }
 return {packet,complete:last};
}
