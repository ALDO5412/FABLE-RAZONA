import {planSynthetic,type Phase,type Plan} from './agent-planning.js';
// Pure simulation: observations are fixtures, never authenticated evidence.
export type Observation = 'PASS'|'RETRY'|'FAIL';
export type WorkflowResult = Readonly<{plan:Plan;status:'AWAITING_HUMAN_GATE'|'BLOCKED'|'VALIDATION_PENDING';phase:Phase;attempts:number;consumed:number;execution_authorized:false;ready_for_cases:false}>;
export function simulateSyntheticWorkflow(task:unknown,observations:unknown):WorkflowResult {
 const plan=planSynthetic(task);
 if(!Array.isArray(observations)||observations.length>12||Array.from(observations).some(v=>v!=='PASS'&&v!=='RETRY'&&v!=='FAIL'))throw new Error('INVALID_FIXTURE');
 let index=0,attempts=0,consumed=0;
 const result=(status:WorkflowResult['status']):WorkflowResult=>Object.freeze({plan,status,phase:plan.phases[index],attempts,consumed,execution_authorized:false,ready_for_cases:false});
 for(const observation of observations){
  if(plan.phases[index]==='HUMAN_GATE')throw new Error('HUMAN_GATE_CANNOT_BE_SIMULATED');
  consumed++;attempts++;
  if(observation==='FAIL'||(observation==='RETRY'&&attempts>=plan.max_attempts)){
   if(consumed!==observations.length)throw new Error('OBSERVATIONS_AFTER_BLOCK');
   return result('BLOCKED');
  }
  if(observation==='PASS'){index++;attempts=0;}
 }
 return result(plan.phases[index]==='HUMAN_GATE'?'AWAITING_HUMAN_GATE':'VALIDATION_PENDING');
}
