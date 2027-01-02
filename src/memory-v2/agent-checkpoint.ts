import {planSynthetic,type Plan} from './agent-planning.js';
import {simulateSyntheticWorkflow,type Observation} from './agent-workflow.js';
// Existing MEMORY_WRITE/READ contract only. Checkpoints are untrusted simulations,
// not receipts, D06 decisions, authorizations or authentic observations.
const prefix='synthetic:agent-v1.';
const symbols:Readonly<Record<Observation,string>>=Object.freeze({PASS:'P',RETRY:'R',FAIL:'F'});
const decode:Readonly<Record<string,Observation>>=Object.freeze({P:'PASS',R:'RETRY',F:'FAIL'});
async function binding(plan:Plan):Promise<string>{
 const bytes=new TextEncoder().encode(JSON.stringify([plan.version,plan.case_id,plan.task_id,plan.domain,plan.max_attempts]));
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
}
export async function checkpointCommand(task:unknown,observations:unknown,operation_id:unknown,expected_revision:unknown){
 const result=simulateSyntheticWorkflow(task,observations);
 const plan=result.plan;
 if(typeof operation_id!=='string'||!/^TEST-OP-[A-Z0-9-]{5,60}$/.test(operation_id)||typeof expected_revision!=='number'||!Number.isSafeInteger(expected_revision)||expected_revision<0||expected_revision>1000000)throw Error('INVALID_CHECKPOINT_COMMAND');
 const codes=(observations as Observation[]).map(v=>symbols[v]).join('');
 return Object.freeze({case_id:plan.case_id,state_id:'TEST-AGENT-'+plan.task_id.slice(10),operation_id,expected_revision,value:prefix+await binding(plan)+'.'+codes});
}
export async function recoverCheckpoint(task:unknown,value:unknown){
 const plan=planSynthetic(task);
 if(typeof value!=='string'||!/^synthetic:agent-v1\.[a-f0-9]{64}\.[PRF]{0,12}$/.test(value))throw Error('INVALID_CHECKPOINT');
 const expected=prefix+await binding(plan)+'.';
 if(!value.startsWith(expected))throw Error('CHECKPOINT_SCOPE_MISMATCH');
 return simulateSyntheticWorkflow(task,Array.from(value.slice(expected.length),v=>decode[v]));
}
