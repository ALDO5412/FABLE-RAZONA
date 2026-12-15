// FABLE SUMARIOS — conservative, synthetic-only legal checklist.
 // Source: BCN DFL 29, articles 129–145, 157–160, consulted 2026-12-14.
 // These are advisory checks, not legal decisions. No historical applicability is asserted.
export const EA_SOURCE='https://www.bcn.cl/leychile/navegar?idNorma=236392';
export const FS_RULE_STATE='TEST-FS-RULES';
const tri=(v:unknown)=>v===true||v===false||v===null;
const count=(v:unknown)=>v===null||(typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=100000);
export function assessDiscipline(raw:string,phase:'CHARGES'|'DISMISSAL'|'DEFENSE'|'REPORT'='REPORT') {
 const x=JSON.parse(raw);
 const fields=['schema','same_or_higher_at_designation','higher_discovered_later','karin','trained_fiscal','actuario_designated','recusal_pending','urgent_nondeferrable','investigation_days','extension_authorized','extension_conditions','defense_days_granted','defense_extension','proof_days_granted','charged_fact_ids','proposed_sanction_fact_ids','prescription_exception_reviewed'];
 const extra=['defense_extension_requested_before_expiry','defense_extension_qualified','proof_requested'];
 if(!x||typeof x!=='object'||Array.isArray(x)||fields.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!fields.includes(k)&&!extra.includes(k))||x.schema!=='FABLE_FS_RULE_INPUT_V1')throw Error('INVALID_FS_RULE_INPUT');
 for(const k of ['same_or_higher_at_designation','higher_discovered_later','karin','trained_fiscal','actuario_designated','recusal_pending','urgent_nondeferrable','extension_authorized','extension_conditions','defense_extension','prescription_exception_reviewed'])if(!tri(x[k]))throw Error('INVALID_FS_RULE_INPUT');
 for(const k of extra)if(Object.hasOwn(x,k)&&!tri(x[k]))throw Error('INVALID_FS_RULE_INPUT');
 for(const k of ['investigation_days','defense_days_granted','proof_days_granted'])if(!count(x[k]))throw Error('INVALID_FS_RULE_INPUT');
 for(const k of ['charged_fact_ids','proposed_sanction_fact_ids'])if(!Array.isArray(x[k])||x[k].length>100||x[k].some((v:unknown)=>typeof v!=='string'||!/^TEST-FACT-[A-Z0-9-]{4,40}$/.test(v))||new Set(x[k]).size!==x[k].length)throw Error('INVALID_FS_RULE_INPUT');
 const alerts:{article:number;code:string;severity:'REVIEW'|'BLOCK_DRAFT'|'UNKNOWN'}[]=[];
 const add=(article:number,code:string,severity:'REVIEW'|'BLOCK_DRAFT'|'UNKNOWN'='REVIEW')=>alerts.push({article,code,severity});
 if(x.same_or_higher_at_designation===false)add(129,'DESIGNATION_RANK_REQUIRES_REVIEW','BLOCK_DRAFT');
 if(x.same_or_higher_at_designation===null)add(129,'INITIAL_HIERARCHY_UNKNOWN','UNKNOWN');
 if(x.higher_discovered_later===true)add(129,'LATER_HIGHER_RANK_REVIEW_AT_INVESTIGATION_CLOSE');
 if(x.higher_discovered_later===null)add(129,'LATER_INVOLVEMENT_UNKNOWN','UNKNOWN');
 if(x.karin===null)add(129,'SPECIAL_PROCEDURE_UNKNOWN','UNKNOWN');
 if(x.karin===true){
  if(x.trained_fiscal!==true)add(129,'PREFERENTIAL_TRAINING_REVIEW');
  add(129,'VICTIM_PARTICIPATION_AND_NOTICE_REVIEW');
  add(136,'PROTECTIVE_MEASURES_REVIEW');
  add(137,'SPECIAL_DISMISSAL_NOTICE_REVIEW');
  add(140,'SPECIAL_FINAL_NOTICE_AND_CONTROL_REVIEW');
 }
 if(x.actuario_designated!==true)add(130,'ACTUARIO_DESIGNATION_UNCONFIRMED','BLOCK_DRAFT');
 if(x.recusal_pending===true&&x.urgent_nondeferrable!==true)add(134,'RECUSAL_PENDING_RESTRICT_INTERVENTION','BLOCK_DRAFT');
 if(x.recusal_pending===true&&x.urgent_nondeferrable===true)add(134,'URGENT_EXCEPTION_REQUIRES_HUMAN_REVIEW');
 if(x.recusal_pending===null)add(134,'RECUSAL_STATUS_UNKNOWN','UNKNOWN');
 if(x.investigation_days===null)add(135,'INVESTIGATION_DURATION_UNKNOWN','UNKNOWN');
 else if(x.investigation_days>60)add(135,'INVESTIGATION_OVER_MAX_REVIEW_ART143');
 else if(x.investigation_days>20&&(x.extension_authorized!==true||x.extension_conditions!==true))add(135,'EXTENSION_NOT_ESTABLISHED');
 if(phase==='REPORT'){
  if(x.defense_days_granted===null)add(138,'DEFENSE_PERIOD_UNKNOWN','UNKNOWN');
  else if(x.defense_days_granted<5)add(138,'DEFENSE_PERIOD_SHORT','BLOCK_DRAFT');
  else if(x.defense_days_granted>5&&(x.defense_extension!==true||x.defense_days_granted!==10||x.defense_extension_requested_before_expiry!==true||x.defense_extension_qualified!==true))add(138,'DEFENSE_EXTENSION_REVIEW','BLOCK_DRAFT');
  if(x.proof_requested===true){
   if(x.proof_days_granted===null||x.proof_days_granted===0)add(138,'PROOF_PERIOD_UNKNOWN','UNKNOWN');
   else if(x.proof_days_granted>20)add(138,'PROOF_PERIOD_OVER_LIMIT','BLOCK_DRAFT');
  }else if(x.proof_requested===false){
   if(x.proof_days_granted!==null&&x.proof_days_granted!==0)add(138,'PROOF_PERIOD_INCONSISTENT');
  }else if(x.proof_days_granted!==null&&x.proof_days_granted>20)add(138,'PROOF_PERIOD_OVER_LIMIT','BLOCK_DRAFT');
  else add(138,'PROOF_REQUEST_STATUS_UNKNOWN','UNKNOWN');
 }
 const newFacts=phase==='REPORT'?x.proposed_sanction_fact_ids.filter((v:string)=>!x.charged_fact_ids.includes(v)):[];
 if(newFacts.length)add(140,'SANCTION_FACTS_OUTSIDE_CHARGES','BLOCK_DRAFT');
 if(x.prescription_exception_reviewed!==true)add(158,'PRESCRIPTION_AND_ART159_EVENTS_UNRESOLVED','UNKNOWN');
 return {schema:'FABLE_FS_RULE_RESULT_V1',source:EA_SOURCE,source_checked_on:'2026-12-14',phase,alerts,uncharged_fact_ids:newFacts,
 status:alerts.length?'REVIEW_REQUIRED':'NO_LISTED_ALERTS',legal_applicability_verified:false,calendar_verified:false,legal_sufficiency_verified:false,human_approval:false,ready_for_cases:false};
}
