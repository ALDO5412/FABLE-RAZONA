import test from "node:test";
import assert from "node:assert/strict";
import {advanceContinuity as advance, createContinuity as create, resumeContinuity as resume, MAX_CONTINUITY_BLOCKS} from '../src/memory-v2/paicp/paicp-continuity.mjs';
const id={case_id:"TEST-PAICP01",manifest_sha256:"a".repeat(64),test_only:true};
const a="1".repeat(64),b="2".repeat(64),c="3".repeat(64),r="d".repeat(64),q="e".repeat(64);
const initial=()=>create({...id,block_sha256s:[a,b,c]});
const cmd=(extras={})=>({...id,block_sha256:a,result_sha256:r,expected_revision:0,operation_id:"TEST-OP-ONE01",...extras});
const two=({state} = advance(initial(),cmd()))=>advance(state,cmd({block_sha256:b,expected_revision:1,operation_id:"TEST-OP-TWO01",result_sha256:q}));
const code=(fn,expected)=>assert.throws(fn,{code:expected});
test("new checkpoint records deterministic scope and has no accredited work",()=>{
 const x=initial();
 assert.deepEqual(x,initial());assert.equal(x.revision,0);assert.deepEqual(x.completed,[]);
 assert.deepEqual(resume(x,id),{status:"ANALYSIS_IN_PROGRESS",revision:0,completed_count:0,total_count:3,
   pending_block_sha256s:[a,b,c],next_block_sha256:a});
});
test("plan is copied at creation and resume results are separate from state",()=>{
 const plan=[a,b,c],x=create({...id,block_sha256s:plan});plan[0]=b;
 const view=resume(x,id);view.pending_block_sha256s[0]=b;
 assert.equal(x.block_sha256s[0],a);
});
test("frozen input can be advanced without mutation",()=>{
 const old=initial();Object.freeze(old.completed);Object.freeze(old.block_sha256s);Object.freeze(old);
 const next=advance(old,cmd());
 assert.equal(next.state.revision,1);assert.equal(old.revision,0);assert.equal(next.write_required,true);
 assert.equal(next.replayed,false);assert.equal(next.status,"ANALYSIS_IN_PROGRESS");
});
test("scope refuses case outside synthetic naming contract",()=>code(()=>create({...id,case_id:"RE-1625-2026",block_sha256s:[a]}),"PAICP_INVALID_SCOPE"));
test("synthetic-only gate refuses unset, false or string configuration",()=>{
 for (const test_only of [undefined,false,"true",1]) {
   code(()=>resume(initial(),{...id,test_only}),"PAICP_CONTINUITY_DISABLED");
 }
});
test("test-only gate applies on both creation and advance",()=>{
 code(()=>create({...id,test_only:false,block_sha256s:[a]}),"PAICP_CONTINUITY_DISABLED");
 code(()=>advance(initial(),cmd({test_only:false})),"PAICP_CONTINUITY_DISABLED");
});
test("manifest must be a canonical lowercase digest",()=>{
 for(const manifest_sha256 of ["A".repeat(64),a.slice(1),a+"\n",null]) {
   code(()=>create({...id,manifest_sha256,block_sha256s:[a]}),"PAICP_INVALID_SCOPE");
 }
});
test("empty plan never appears complete",()=>code(()=>create({...id,block_sha256s:[]}),"PAICP_INVALID_BLOCK_PLAN"));
test("plan rejects duplicate identities even at different positions",()=>code(()=>create({...id,block_sha256s:[a,b,a]}),"PAICP_INVALID_BLOCK_PLAN"));
test("plan rejects sparse entries",()=>code(()=>create({...id,block_sha256s:Array(2)}),"PAICP_INVALID_BLOCK_PLAN"));
test("plan rejects getter entries without invoking them",()=>{
 let calls=0;const list=[a];
 Object.defineProperty(list,0,{get(){calls++;return a;}});
 code(()=>create({...id,block_sha256s:list}),"PAICP_INVALID_BLOCK_PLAN");assert.equal(calls,0);
});
test("oversize plan is rejected before accepting partial intake",()=>{
 const many=Array.from({length:MAX_CONTINUITY_BLOCKS+1},(_,i)=>i.toString(16).padStart(64,"0"));
 code(()=>create({...id,block_sha256s:many}),"PAICP_INVALID_BLOCK_PLAN");
});
test("exact bound supports full deterministic progression within persistence size budget",()=>{
 const many=Array.from({length:MAX_CONTINUITY_BLOCKS},(_,i)=>i.toString(16).padStart(64,"0"));
 let s=create({...id,block_sha256s:many});
 for(let i=0;i<many.length;i++)s=advance(s,cmd({operation_id:"TEST-OP-"+String(i).padStart(60,"0"),block_sha256:many[i],expected_revision:i})).state;
 assert.equal(resume(s,id).status,"BLOCKS_COMPLETE");
 assert.ok(JSON.stringify(s).length<32768);
});
test("cannot inherit authorization fields or add raw data",()=>{
 code(()=>create(Object.create({...id,block_sha256s:[a]})),"PAICP_INVALID_BLOCK_PLAN");
 code(()=>advance(initial(),cmd({raw_text:"not allowed"})),"PAICP_INVALID_COMMAND");
});
test("different case cannot resume or checkpoint against state",()=>{
 const other={case_id:"TEST-OTHER1"};
 code(()=>resume(initial(),{...id,...other}),"PAICP_CHECKPOINT_BINDING_MISMATCH");
 code(()=>advance(initial(),cmd(other)),"PAICP_CHECKPOINT_BINDING_MISMATCH");
});
test("new manifest cannot reuse previously accredited block outputs",()=>{
 const other={manifest_sha256:b}; const old=advance(initial(),cmd()).state;
 code(()=>resume(old,{...id,...other}),"PAICP_CHECKPOINT_BINDING_MISMATCH");
 code(()=>advance(old,cmd(other)),"PAICP_CHECKPOINT_BINDING_MISMATCH");
});
test("resume after serialization retains only operations already recorded",()=>{
 const s=JSON.parse(JSON.stringify(two().state)); const view=resume(s,id);
 assert.deepEqual(view.pending_block_sha256s,[c]);assert.equal(view.revision,2);
 let done=advance(s,cmd({block_sha256:c,expected_revision:2,operation_id:"TEST-OP-THREE01"}));
 assert.equal(done.status,"BLOCKS_COMPLETE");assert.equal(resume(done.state,id).next_block_sha256,null);
});
test("out-of-order blocks cannot skip pending evidence",()=>code(()=>advance(initial(),cmd({block_sha256:b})),"PAICP_UNEXPECTED_BLOCK"));
test("unplanned block cannot be treated as processed",()=>code(()=>advance(initial(),cmd({block_sha256:q})),"PAICP_UNEXPECTED_BLOCK"));
test("concurrent writer stale revision gets explicit conflict",()=>{
 const state=advance(initial(),cmd()).state;
 code(()=>advance(state,cmd({operation_id:"TEST-OP-OTHER01"})),"PAICP_REVISION_CONFLICT");
});
test("optimistic next revision cannot be assumed",()=>code(()=>advance(initial(),cmd({expected_revision:1})),"PAICP_REVISION_CONFLICT"));
test("replay of exact request is a no-op even when progress is newer",()=>{
 const state=two().state;
 const again=advance(state,cmd());assert.equal(again.replayed,true);assert.equal(again.write_required,false);
 assert.equal(again.state,state);assert.equal(again.state.revision,2);
});
test("same operation with changed result is denied",()=>code(()=>advance(two().state,cmd({result_sha256:q})),"PAICP_OPERATION_CONFLICT"));
test("same operation with changed expected revision is denied",()=>code(()=>advance(two().state,cmd({expected_revision:1})),"PAICP_OPERATION_CONFLICT"));
test("same operation with changed block is denied",()=>code(()=>advance(two().state,cmd({block_sha256:b})),"PAICP_OPERATION_CONFLICT"));
test("cannot repeat a completed block with a new operation ID",()=>code(()=>advance(two().state,cmd({expected_revision:2,operation_id:"TEST-OP-OTHER01"})),"PAICP_UNEXPECTED_BLOCK"));
test("cannot add to a completed plan",()=>{
 const s=create({...id,block_sha256s:[a]});const written=advance(s,cmd());
 code(()=>advance(written.state,cmd({expected_revision:1,operation_id:"TEST-OP-OTHER01"})),"PAICP_NO_PENDING_BLOCK");
 assert.equal(advance(written.state,cmd()).write_required,false);
});
test("unsupported schema never appears resumable",()=>code(()=>resume({...initial(),schema:2},id),"PAICP_INVALID_CHECKPOINT"));
test("checkpoint cannot claim synthetic progress by raising revision alone",()=>code(()=>resume({...initial(),revision:1},id),"PAICP_INVALID_CHECKPOINT"));
test("checkpoint cannot swap already completed block identities",()=>{
 const s=two().state;s.completed.reverse();code(()=>resume(s,id),"PAICP_INVALID_CHECKPOINT");
});
test("checkpoint duplicate operation IDs fail closed",()=>{
 const s=two().state;s.completed[1].operation_id=s.completed[0].operation_id;
 code(()=>resume(s,id),"PAICP_INVALID_CHECKPOINT");
});
test("checkpoint cannot include unbounded or non-digest result",()=>{
 const s=two().state;s.completed[0].result_sha256="ordinary text";
 code(()=>resume(s,id),"PAICP_INVALID_CHECKPOINT");
});
test("command denies fractional revision, unsafe integer and invalid ID",()=>{
 for (const expected_revision of [-1,0.1,Number.MAX_SAFE_INTEGER+1,"0"]) {
   code(()=>advance(initial(),cmd({expected_revision})),"PAICP_INVALID_COMMAND");
 }
 code(()=>advance(initial(),cmd({operation_id:"NOT-OP-00001"})),"PAICP_INVALID_COMMAND");
});
