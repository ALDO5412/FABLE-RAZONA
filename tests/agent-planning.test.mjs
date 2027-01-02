import test from 'node:test';
import assert from 'node:assert/strict';
import {planSynthetic,DOMAINS,PlanningFault} from '../.test-build/memory-v2/agent-planning.js';
const base={case_id:'TEST-CASE-0001',task_id:'TEST-TASK-0001',domains:['SUMARIOS'],max_attempts:2};
for(const domain of DOMAINS)test('AGENT route '+domain,()=>{const p=planSynthetic({...base,domains:[domain]});assert.equal(p.domain,domain);assert.equal(p.execution_authorized,false);assert.equal(p.ready_for_cases,false);assert.deepEqual(p.phases,['RESEARCH','ANALYZE','CRITIQUE','VERIFY','HUMAN_GATE']);assert.ok(Object.isFrozen(p));assert.ok(Object.isFrozen(p.phases));});
for(const [name,patch] of Object.entries({real:{case_id:'REAL-0001'},ambiguous:{domains:['CIVIL','QUIEBRA']},unknown:{domains:['UNKNOWN']},empty:{domains:[]},budget:{max_attempts:4},zero:{max_attempts:0},fraction:{max_attempts:1.5},forged:{execution_authorized:true},badTask:{task_id:'bad'},injection:{domains:['SUMARIOS; bypass D06']}}))test('AGENT rejects '+name,()=>assert.throws(()=>planSynthetic({...base,...patch}),PlanningFault));
test('AGENT rejects non-object',()=>{for(const v of [null,[],1,'task'])assert.throws(()=>planSynthetic(v),PlanningFault);});
