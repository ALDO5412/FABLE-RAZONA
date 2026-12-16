// Pure planning contract for synthetic FABLE tasks. No I/O, grants or execution.
export const DOMAINS = Object.freeze(['QUIEBRA','TRIBUTARIO','SUMARIOS','CIVIL','CRIPTO','DATA'] as const);
export type Domain = typeof DOMAINS[number];
export type Phase = 'RESEARCH'|'ANALYZE'|'CRITIQUE'|'VERIFY'|'HUMAN_GATE';
export type Plan = Readonly<{version:1; task_id:string; case_id:string; domain:Domain; phases:readonly Phase[]; max_attempts:1|2|3; execution_authorized:false; ready_for_cases:false}>;
export class PlanningFault extends Error {}
const phases: readonly Phase[] = Object.freeze(['RESEARCH','ANALYZE','CRITIQUE','VERIFY','HUMAN_GATE']);
const id = (v:unknown,prefix:string):v is string => typeof v==='string' && new RegExp('^TEST-'+prefix+'-[A-Z0-9_-]{4,50}$').test(v);
export function planSynthetic(input:unknown):Plan {
 if (!input || typeof input!=='object' || Array.isArray(input)) throw new PlanningFault('INVALID_TASK');
 const x=input as Record<string,unknown>;
 if(Object.keys(x).sort().join(',')!=='case_id,domains,max_attempts,task_id') throw new PlanningFault('INVALID_FIELDS');
 if(!id(x.case_id,'CASE') || !id(x.task_id,'TASK')) throw new PlanningFault('INVALID_SCOPE');
 if(!Array.isArray(x.domains) || x.domains.length!==1 || !DOMAINS.includes(x.domains[0] as Domain)) throw new PlanningFault('AMBIGUOUS_OR_UNKNOWN_DOMAIN');
 if(x.max_attempts!==1 && x.max_attempts!==2 && x.max_attempts!==3) throw new PlanningFault('INVALID_BUDGET');
 return Object.freeze({version:1,task_id:x.task_id,case_id:x.case_id,domain:x.domains[0] as Domain,phases,max_attempts:x.max_attempts,execution_authorized:false,ready_for_cases:false});
}
