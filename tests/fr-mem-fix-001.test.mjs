import test from 'node:test';import assert from 'node:assert/strict';
import {ensureMemoryReady,readSyntheticState} from '../.test-build/memory-guard.js';
const columns={cases:['case_id','status'],case_states:['case_id','state_id','version','payload_json','payload_sha256'],audit_events:['event_id','case_id','action','actor_sub','occurred_at','result','metadata_json']};
function mock(){let calls=[];return {calls,prepare(sql){let args=[];return {bind(...a){args=a;return this},async all(){let t=/table_info\((\w+)\)/.exec(sql)?.[1];return {results:(columns[t]??[]).map(name=>({name}))}},async first(){return sql.includes('SELECT 1')?{ok:1}:null},async run(){calls.push({sql,args});return {success:true,meta:{changes:1}}}}}}}
test('startup health with synthetic schema',async()=>{await ensureMemoryReady({FABLE_DB:mock(),ENABLE_SYNTHETIC_TESTS:'true'})});
test('missing D1 fails closed',async()=>{await assert.rejects(ensureMemoryReady({ENABLE_SYNTHETIC_TESTS:'true'}),/D1_BINDING_MISSING/)});
test('A001 -> B001 read rejected before DB access',async()=>{const d=mock();await assert.rejects(readSyntheticState({FABLE_DB:d,ENABLE_SYNTHETIC_TESTS:'true'},{id:'synthetic-test',authorizedCaseId:'TEST-INF-A001'},'TEST-INF-B001','TEST-STATE-001'),/CROSS_CASE_ACCESS_DENIED/);assert.equal(d.calls.length,0)});
