// Exact commitment protocol for the synthetic MEMORY_V2 host. No verifier receipt.
import {EVIDENCE_FIELDS as EV,BLOCK_ROW_FIELDS as KEYS} from './paicp-schema.mjs';
const HASH = /^[0-9a-f]{64}$/;
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_BLOCK_BYTES = 256 * 1024;
const encoder = new TextEncoder();

function canonical(value) {
 let remaining = 220000, budget = MAX_BYTES;
 function visit(v, depth) {
  if (--remaining < 0 || depth>24 || (budget-=2)<0) throw Error('JSON_LIMIT');
  if(v===null || typeof v==='boolean') return JSON.stringify(v);
  if(typeof v==='string') {
   if((budget-=v.length)<0) throw Error('JSON_LIMIT');
   return JSON.stringify(v);
  }
  if(typeof v==='number' && Number.isFinite(v) && !Object.is(v,-0)) return JSON.stringify(v);
  if(!v||typeof v!=='object') throw Error('JSON_TYPE');
  const descriptor = k => {
   const d=Object.getOwnPropertyDescriptor(v,k);
   if(!d?.enumerable||!Object.hasOwn(d,'value')) throw Error('JSON_FIELD');
   return d.value;
  };
  if(Array.isArray(v)) {
   if(v.length>remaining || Object.keys(v).length!==v.length) throw Error('JSON_ARRAY');
   return '['+Array.from({length:v.length},(_,i)=>visit(descriptor(i),depth+1)).join(',')+']';
  }
  const proto=Object.getPrototypeOf(v);
  if(proto!==Object.prototype&&proto!==null) throw Error('JSON_OBJECT');
  const keys=Object.keys(v).sort();
  return '{'+keys.map(k=>visit(k,depth+1)+':'+visit(descriptor(k),depth+1)).join(',')+'}';
 }
 const raw=visit(value,0);
 if(encoder.encode(raw).length>MAX_BYTES) throw Error('JSON_LIMIT');
 return raw;
}
async function hash(raw) {
 const bytes=await crypto.subtle.digest('SHA-256',encoder.encode(raw));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
const source = packet=>({inventory:packet.inventory,documentReviews:packet.documentReviews,duplicateReview:packet.duplicateReview});
export const paicpCoverageCommitment = packet => hash('PAICP-COVERAGE-V1\0'+canonical(source(packet)));
export function paicpBlockBytes(block) {
 const raw=canonical(block);
 if(encoder.encode(raw).length>MAX_BLOCK_BYTES) throw Error('BLOCK_LIMIT');
 return raw;
}
export const paicpBlockCommitment = raw => hash('PAICP-BLOCK-V1\0'+raw);

// Exact bytes of a restored packet: same vocabulary and encoding as the existing commitments.
export const paicpPacketBytes = value => canonical(value);

export function snapshotPaicpPacket(value) {
 try {return JSON.parse(canonical(value));} catch {return null;}
}
export function snapshotPaicpBlockOutputs(value) {
 if(!Array.isArray(value)||value.length<1||value.length>96) return null;
 let total=0;
 const copy=[];
 for(let i=0;i<value.length;i++) {
  const d=Object.getOwnPropertyDescriptor(value,i);
  if(!d?.enumerable||typeof d.value!=='string'||d.value.length>MAX_BLOCK_BYTES) return null;
  const bytes=encoder.encode(d.value).length;
  if(bytes>MAX_BLOCK_BYTES||(total+=bytes)>MAX_BYTES) return null;
  copy.push(d.value);
 }
 return copy;
}

export async function verifyPaicpBlockOutputs(packet,outputs,checkpoint,stateId) {
 if(!Array.isArray(outputs)||outputs.length<1||outputs.length!==checkpoint.completed.length)
  return 'PAICP_BLOCK_OUTPUTS_REQUIRED';
 try {
  const consolidated=Object.fromEntries(KEYS.map(k=>[k,[]]));
  const shape=['schema','caseId','manifestDigest','blockSha256','stateId','coverageSha256','rows'].sort().join(',');
  for(let i=0;i<outputs.length;i++){
   const raw=outputs[i], entry=checkpoint.completed[i], last=i===outputs.length-1;
   if(await paicpBlockCommitment(raw)!==entry.result_sha256) return 'PAICP_BLOCK_RESULT_MISMATCH';
   const block=JSON.parse(raw);
   if(!block||Object.keys(block).sort().join(',')!==shape||canonical(block)!==raw||
      block.schema!=='FABLE_PAICP_BLOCK_OUTPUT_V1'||block.caseId!==checkpoint.case_id||
      block.stateId!==stateId||block.manifestDigest!==checkpoint.manifest_sha256||block.blockSha256!==entry.block_sha256||
      !block.rows||Object.keys(block.rows).sort().join(',')!==[...KEYS].sort().join(',')||
      (last?typeof block.coverageSha256!=='string'||!HASH.test(block.coverageSha256):block.coverageSha256!==null))
    return 'PAICP_BLOCK_SCOPE_OR_SCHEMA_MISMATCH';
   if(last&&block.coverageSha256!==await paicpCoverageCommitment(packet))
    return 'PAICP_COVERAGE_COMMITMENT_MISMATCH';
   for(const k of KEYS) {
    if(!Array.isArray(block.rows[k])||consolidated[k].length+block.rows[k].length>10000)
     return 'PAICP_BLOCK_SCOPE_OR_SCHEMA_MISMATCH';
    for(const row of block.rows[k]) consolidated[k].push(row);
   }
  }
  for(const k of KEYS) {
   const expected=EV.includes(k)?packet?.evidencePacket?.[k]:packet?.chronology?.[k];
   if(!Array.isArray(expected)||canonical(expected)!==canonical(consolidated[k]))
    return 'PAICP_CONSOLIDATED_ROWS_MISMATCH';
  }
  return null;
 }catch{return 'PAICP_INVALID_COMMITTED_BLOCK_OUTPUT';}
}
