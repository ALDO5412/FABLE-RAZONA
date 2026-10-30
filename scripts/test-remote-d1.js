import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {build} from 'esbuild';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {StagingClient,STAGING_DB,SqlFailure,sha,privateFile} from './cloudflare-staging-client.js';

export function d1Binding(client,id){return {prepare(sql){return {bind(...params){return {async run(){return (await client.query(id,sql,params))[0];},async first(){return (await client.rows(id,sql,params))[0]??null;}};}};}};}
export async function expectedSQLFailure(action,pattern){
 try{await action();}catch(error){assert.ok(error instanceof SqlFailure,'Network/auth errors are not SQL rejection evidence');assert.match(error.details,pattern);return;}
 throw Error('SQL unexpectedly succeeded');
}
export async function loadSyntheticHandler(){
 const output=await build({entryPoints:[fileURLToPath(new URL('../src/synthetic-memory.ts',import.meta.url))],bundle:true,write:false,format:'esm',platform:'node',target:'node22'});
 return (await import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].text).toString('base64'))).syntheticMemory;
}
export async function checkSchema(client,id){
 const triggers=await client.rows(id,"SELECT name FROM sqlite_master WHERE type='trigger' ORDER BY name");
 const expected=['trg_operations_validate','trg_operations_apply','trg_operations_no_update','trg_operations_no_delete','trg_state_insert_guard','trg_state_no_delete','trg_case_states_revision_guard','trg_audit_no_update','trg_audit_no_delete','trg_audit_no_replace','trg_case_states_insert','trg_case_states_update'];
 for(const name of expected)assert.ok(triggers.some(t=>t.name===name),'Missing effective trigger: '+name);
 const table=await client.rows(id,'PRAGMA table_info(synthetic_operations)');assert.ok(table.some(c=>c.name==='operation_id'&&c.pk===1));
 for(const name of ['case_states','synthetic_operations','audit_events']){
  const fks=await client.rows(id,`PRAGMA foreign_key_list(${name})`);
  assert.ok(fks.some(f=>f.table==='cases'&&f.from==='case_id'&&f.to==='case_id'),'Missing case foreign key: '+name);
 }
 assert.deepEqual(await client.rows(id,'PRAGMA foreign_key_check'),[]);return expected.length;
}
export async function exerciseD1(client,id=STAGING_DB,handler){
 client.assertDB(id);await checkSchema(client,id);const suffix=randomBytes(6).toString('hex').toUpperCase();
 const caseId='TEST-PHASE6-'+suffix,stateId='TEST-STATE-'+suffix,operationId='TEST-OP-'+suffix;
 await client.query(id,"INSERT INTO cases(case_id,status) VALUES(?,'synthetic')",[caseId]);
 const env={ENABLE_SYNTHETIC_TESTS:'true',FABLE_DB:d1Binding(client,id)};handler??=await loadSyntheticHandler();
 const body={case_id:caseId,state_id:stateId,operation_id:operationId,expected_version:0,value:'synthetic:phase6'};
 const call=b=>handler(new Request('https://local-harness.invalid/api/tests/synthetic-memory',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}),env,'TEST-PHASE6-ADMIN');
 const first=await call(body);assert.equal(first.status,200);const receipt=await first.json();
 const retry=await call(body);assert.equal(retry.status,200);assert.deepEqual(await retry.json(),receipt);
 const count=async table=>(await client.rows(id,`SELECT COUNT(*) AS n FROM ${table} WHERE case_id=?`,[caseId]))[0].n;
 for(const table of ['synthetic_operations','case_states','audit_events'])assert.equal(await count(table),1,'Replay duplicated '+table);
 assert.equal((await call({...body,value:'synthetic:changed'})).status,409);
 const saved=await client.rows(id,'SELECT * FROM case_states WHERE case_id=?',[caseId]);
 await expectedSQLFailure(()=>client.query(id,'INSERT INTO case_states(case_id,state_id,version,payload_json,payload_sha256) VALUES(?,?,?,?,?)',[caseId,stateId,1,'"synthetic:duplicate"',sha('"synthetic:duplicate"')]),/STATE_INSERT_CONFLICT/);
 await expectedSQLFailure(()=>client.query(id,'INSERT INTO case_states(case_id,state_id,version,payload_json,payload_sha256) VALUES(?,?,?,?,?)',[caseId,'TEST-FRACTIONAL',1.5,'"synthetic:fractional"',sha('"synthetic:fractional"')]),/STATE_INSERT_CONFLICT/);
 await expectedSQLFailure(()=>client.query(id,'INSERT OR REPLACE INTO case_states(case_id,state_id,version,payload_json,payload_sha256) VALUES(?,?,?,?,?)',[caseId,stateId,1,'"synthetic:replace"',sha('"synthetic:replace"')]),/STATE_INSERT_CONFLICT/);
 await expectedSQLFailure(()=>client.query(id,'UPDATE case_states SET version=version WHERE case_id=?',[caseId]),/STATE_REVISION_CONFLICT/);
 assert.deepEqual(await client.rows(id,'SELECT * FROM case_states WHERE case_id=?',[caseId]),saved);
 assert.equal(await count('audit_events'),1,'Denied writes created audit events');
 const race=await Promise.all(['A','B'].map(s=>call({...body,expected_version:1,operation_id:operationId+'-'+s,value:'synthetic:race '+s})));
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);assert.equal(await count('synthetic_operations'),2);assert.equal(await count('audit_events'),2);
 assert.equal((await client.rows(id,'SELECT version FROM case_states WHERE case_id=?',[caseId]))[0].version,2);
 // A failing multi-statement migration batch must roll back its preceding DDL.
 const table='fable_phase6_rollback_'+suffix.toLowerCase();
 await expectedSQLFailure(()=>client.query(id,`CREATE TABLE ${table}(x INTEGER CONSTRAINT FABLE_FAULT_CHECK CHECK(x=1)); INSERT INTO ${table}(x) VALUES(1); INSERT INTO ${table}(x) VALUES(2);`),/FABLE_FAULT_CHECK|CHECK constraint/);
 assert.deepEqual(await client.rows(id,"SELECT name FROM sqlite_master WHERE name=?",[table]),[],'Failed migration left schema behind');
 assert.deepEqual(await client.rows(id,'PRAGMA foreign_key_check'),[]);
 return {status:'PASS',transport:'Cloudflare D1 REST adapter to actual syntheticMemory handler',case_id:caseId,state_id:stateId,operation_id:operationId,checks:['durable_replay','changed_operation_rejected','duplicate_insert','fractional_insert','replace','repeated_revision','CAS_race','failed_migration_rollback','foreign_keys'],http_access_d06:'NOT_TESTED',kv:'NOT_TESTED'};
}
async function main(){
 if(!process.argv.includes('--execute')){console.log('PLAN ONLY: pinned staging D1; unique TEST-PHASE6 fixture; no DELETE; --execute required. Needs CLOUDFLARE_API_TOKEN with D1 edit.');return;}
 const client=new StagingClient();await client.assertStaging();const report=await exerciseD1(client);const file=process.argv.find(a=>a.startsWith('--out='))?.slice(6)||'phase6-d1-'+Date.now()+'.json';await privateFile(file,JSON.stringify(report,null,2));console.log('PASS D01/D02 D1 storage checks; evidence '+file+'; fixtures retained for audit. Access/D06/KV not tested.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(error=>{const message=String(error?.message||'');const safe=/^Missing effective trigger: trg_[a-z_]+$/.test(message)||/^Missing case foreign key: (case_states|synthetic_operations|audit_events)$/.test(message)||/^Cloudflare API failed: HTTP [0-9]{3}$/.test(message)||message==='Staging database identity mismatch'?message:error instanceof SqlFailure?'D1_SQL_REJECTION':error?.code==='ERR_ASSERTION'?'D1_ASSERTION_FAILED':'D1_UNCLASSIFIED';console.error('D1 failure code: '+safe);console.error('FAIL D1 rehearsal; no PASS evidence issued. Inspect staging with the TEST-PHASE6 prefix; no automatic cleanup of immutable evidence.');process.exitCode=1;});
