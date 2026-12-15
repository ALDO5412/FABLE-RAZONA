import {assessDiscipline} from './sumarios-rules.js';
// Fail-closed draft transition policy. Synthetic checks never establish legal truth.
import {parseSumario} from './sumarios.js';
export type GateRef={state_id:string;revision:number;operation_id:string;payload_sha256:string};
export function requiredReviewKind(value:string):'CHARGES'|'DISMISSAL'|'REPORT'|null{
 switch(parseSumario(value).stage){
 case 'DRAFT_CHARGES':case 'DEFENSE_REVIEW':return 'CHARGES';
 case 'DRAFT_DISMISSAL':return 'DISMISSAL';
 case 'DRAFT_REPORT':case 'AWAITING_HUMAN':return 'REPORT';
 default:return null;
 }
}
export function assessDraftGate(kind:string,reviewRaw:string,rulesRaw:string,matrix:GateRef,phase:'CHARGES'|'DISMISSAL'|'DEFENSE'|'REPORT'=kind==='DISMISSAL'?'DISMISSAL':kind==='REPORT'?'REPORT':'CHARGES'){
 const review=JSON.parse(reviewRaw), rules=JSON.parse(rulesRaw);
 if(review?.schema!=='FABLE_FS_REVIEW_RESULT_V1'||review.request?.kind!==kind||
 review.request.matrix_revision!==matrix.revision||review.matrix_payload_sha256!==matrix.payload_sha256)throw Error('FS_STALE_OR_WRONG_REVIEW');
 if(review.status!=='STRUCTURALLY_LINKED'||!Array.isArray(review.findings)||!review.findings.length||
 review.findings.some((f:any)=>!Array.isArray(f.issues)||f.issues.length)||!Array.isArray(review.omitted_fact_ids)||review.omitted_fact_ids.length)throw Error('FS_EVIDENCE_GAPS');
 if(rules?.result?.schema!=='FABLE_FS_RULE_RESULT_V1'||!rules.input)throw Error('FS_LEGAL_ALERTS_UNRESOLVED');
 const current=assessDiscipline(JSON.stringify(rules.input),phase);
 if(current.alerts.length)throw Error('FS_LEGAL_ALERTS_UNRESOLVED');
 if(kind==='CHARGES'||kind==='REPORT'){
 const charged=rules.input?.charged_fact_ids;
 if(!Array.isArray(charged)||!charged.length||charged.some((f:string)=>!review.request.fact_ids.includes(f)))throw Error('FS_CHARGES_NOT_LINKED');
 }
 // Even a clear synthetic checklist does not authorize final human submission.
 if(review.legal_authorities_verified!==false||rules.result.legal_applicability_verified!==false)throw Error('FS_UNEXPECTED_ATTESTATION');
}
