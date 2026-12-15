// Draft readiness assessment, not a finding of liability or legal sufficiency.
import {assessMatrix} from './sumarios-evidence.js';
export const FS_REVIEW_STATE='TEST-FS-REVIEW';
export function parseReview(raw:string){
 const x=JSON.parse(raw);
 if(!x||Object.keys(x).sort().join(',')!=='fact_ids,kind,matrix_revision,schema'||x.schema!=='FABLE_FS_REVIEW_V1'||!['CHARGES','DISMISSAL','REPORT'].includes(x.kind)||!Number.isSafeInteger(x.matrix_revision)||x.matrix_revision<1||!Array.isArray(x.fact_ids)||x.fact_ids.length<1||x.fact_ids.length>100||x.fact_ids.some((f:unknown)=>typeof f!=='string'||!/^TEST-FACT-[A-Z0-9-]{4,40}$/.test(f))||new Set(x.fact_ids).size!==x.fact_ids.length)throw Error('INVALID_FS_REVIEW');
 return {schema:'FABLE_FS_REVIEW_V1',kind:x.kind as 'CHARGES'|'DISMISSAL'|'REPORT',matrix_revision:x.matrix_revision as number,fact_ids:[...x.fact_ids].sort() as string[]};
}
export function evaluateReview(raw:string,matrix:string,hash:string){
 const request=parseReview(raw);
 if(!/^[a-f0-9]{64}$/.test(hash))throw Error('INVALID_MATRIX_HASH');
 const byFact=new Map(assessMatrix(matrix).map(e=>[e.fact_id,e]));
 const findings=request.fact_ids.map(fact_id=>{
  const row=byFact.get(fact_id);
  const issues:string[]=[];
  if(request.kind!=='DISMISSAL'){
   if(!row)issues.push('MISSING_EVIDENCE');
   else {
    if(!row.support)issues.push('NO_SUPPORT');
    if(row.contradict)issues.push('CONTRARY_EVIDENCE_REQUIRES_REVIEW');
   }
  }
  // A dismissal draft can document absence of inculpatory evidence; it cannot
  // claim legal sufficiency. Preserve both directions and absence explicitly.
  return {fact_id,issues,...(request.kind==='DISMISSAL'?{support:row?.support??0,contradict:row?.contradict??0,assessment:!row?'NO_LINKED_EVIDENCE':row.support?'INCULPATORY_SUPPORT_REQUIRES_EXPLANATION':'NO_INCULPATORY_SUPPORT'}:{})};
 });
 const omitted=[...byFact.keys()].filter(id=>!request.fact_ids.includes(id)).sort();
 return {schema:'FABLE_FS_REVIEW_RESULT_V1',request,matrix_payload_sha256:hash,findings,omitted_fact_ids:omitted,
 status:findings.some(f=>f.issues.length)||omitted.length?'STRUCTURAL_GAPS':'STRUCTURALLY_LINKED',
 legal_authorities_verified:false,document_authenticity_verified:false,legal_sufficiency_verified:false,human_approval:false,ready_for_cases:false};
}
