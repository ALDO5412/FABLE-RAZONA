// Deterministic bounded PAICP checkpoint reducer; not a persistence or transport layer.
// The caller must load verified MEMORY_V2 state and persist by canonical CAS and receipt.
const CASE=/^TEST-[A-Z0-9_-]{4,60}$/u;
const OP=/^TEST-OP-[A-Z0-9-]{5,60}$/u;
const SHA=/^[a-f0-9]{64}$/u;
export const MAX_CONTINUITY_BLOCKS=96;
export class ContinuityFault extends Error {
  constructor(code){super(code);this.name="ContinuityFault";this.code=code;}
}
const fail=code=>{throw new ContinuityFault(code);};
function shape(value, fields, code){
  if(value===null||typeof value!=="object"||Array.isArray(value))fail(code);
  const proto=Object.getPrototypeOf(value);
  if(proto!==Object.prototype&&proto!==null)fail(code);
  const keys=Object.keys(value);
  if(keys.length!==fields.length||!fields.every(key=>{
    const d=Object.getOwnPropertyDescriptor(value,key);
    return d?.enumerable===true&&Object.hasOwn(d,"value");
  }))fail(code);
}
const matches=(pattern,s)=>typeof s==="string"&&pattern.test(s)&&!s.includes("\n")&&!s.includes("\r");
function scope(ctx){
  if(ctx.test_only!==true)fail("PAICP_CONTINUITY_DISABLED");
  if(!matches(CASE,ctx.case_id)||!matches(SHA,ctx.manifest_sha256))fail("PAICP_INVALID_SCOPE");
}
function blocks(list){
  if(!Array.isArray(list)||list.length<1||list.length>MAX_CONTINUITY_BLOCKS)fail("PAICP_INVALID_BLOCK_PLAN");
  const seen=new Set();
  for(let i=0;i<list.length;i++){
    const d=Object.getOwnPropertyDescriptor(list,i);
    if(!d||!Object.hasOwn(d,"value")||!matches(SHA,d.value)||seen.has(d.value))fail("PAICP_INVALID_BLOCK_PLAN");
    seen.add(d.value);
  }
}
const revision=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const status=s=>s.completed.length===s.block_sha256s.length?"BLOCKS_COMPLETE":"ANALYSIS_IN_PROGRESS";
const incomplete=s=>s.block_sha256s.slice(s.completed.length);
function validateState(s){
  shape(s,["schema","case_id","manifest_sha256","block_sha256s","revision","completed"],"PAICP_INVALID_CHECKPOINT");
  if(s.schema!==1||!matches(CASE,s.case_id)||!matches(SHA,s.manifest_sha256))fail("PAICP_INVALID_CHECKPOINT");
  blocks(s.block_sha256s);
  if(!revision(s.revision,s.block_sha256s.length)||!Array.isArray(s.completed)||s.completed.length!==s.revision)
    fail("PAICP_INVALID_CHECKPOINT");
  const operations=new Set();
  for(let i=0;i<s.completed.length;i++){
    const d=Object.getOwnPropertyDescriptor(s.completed,i);
    if(!d||!Object.hasOwn(d,"value"))fail("PAICP_INVALID_CHECKPOINT");
    const item=d.value;
    shape(item,["operation_id","block_sha256","result_sha256"],"PAICP_INVALID_CHECKPOINT");
    if(!matches(OP,item.operation_id)||operations.has(item.operation_id)||item.block_sha256!==s.block_sha256s[i]||
      !matches(SHA,item.result_sha256))fail("PAICP_INVALID_CHECKPOINT");
    operations.add(item.operation_id);
  }
}
function validateBinding(state,ctx){
  if(state.case_id!==ctx.case_id||state.manifest_sha256!==ctx.manifest_sha256)fail("PAICP_CHECKPOINT_BINDING_MISMATCH");
}
const identity=["case_id","manifest_sha256","test_only"];
export function createContinuity(input){
  shape(input,[...identity,"block_sha256s"],"PAICP_INVALID_BLOCK_PLAN");
  scope(input); blocks(input.block_sha256s);
  return {schema:1,case_id:input.case_id,manifest_sha256:input.manifest_sha256,
    block_sha256s:[...input.block_sha256s],revision:0,completed:[]};
}
export function resumeContinuity(state,ctx){
  shape(ctx,identity,"PAICP_INVALID_SCOPE");
  scope(ctx); validateState(state); validateBinding(state,ctx);
  const pending=incomplete(state);
  return {status:status(state),revision:state.revision,completed_count:state.completed.length,
    total_count:state.block_sha256s.length,pending_block_sha256s:pending,next_block_sha256:pending[0]??null};
}
export function advanceContinuity(state,cmd){
  shape(cmd,[...identity,"block_sha256","result_sha256","expected_revision","operation_id"],"PAICP_INVALID_COMMAND");
  scope(cmd); validateState(state); validateBinding(state,cmd);
  if(!matches(OP,cmd.operation_id)||!matches(SHA,cmd.block_sha256)||!matches(SHA,cmd.result_sha256)||
    !revision(cmd.expected_revision,state.block_sha256s.length))fail("PAICP_INVALID_COMMAND");
  const old=state.completed.findIndex(x=>x.operation_id===cmd.operation_id);
  if(old!==-1){
    const record=state.completed[old];
    if(old!==cmd.expected_revision||record.block_sha256!==cmd.block_sha256||record.result_sha256!==cmd.result_sha256)
      fail("PAICP_OPERATION_CONFLICT");
    return {state,status:status(state),replayed:true,write_required:false};
  }
  if(state.revision!==cmd.expected_revision)fail("PAICP_REVISION_CONFLICT");
  if(state.revision===state.block_sha256s.length)fail("PAICP_NO_PENDING_BLOCK");
  if(state.block_sha256s[state.revision]!==cmd.block_sha256)fail("PAICP_UNEXPECTED_BLOCK");
  const next={...state,revision:state.revision+1,
    completed:[...state.completed,{operation_id:cmd.operation_id,block_sha256:cmd.block_sha256,result_sha256:cmd.result_sha256}]};
  return {state:next,status:status(next),replayed:false,write_required:true};
}
