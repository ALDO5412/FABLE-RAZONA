import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {StagingClient,STAGING_DB,STAGING_KV,sha,ensure,privateFile} from './cloudflare-staging-client.js';
import {checkSchema,exerciseD1} from './test-remote-d1.js';

const tableOrder=['d06_nonces','synthetic_operations','audit_events','case_states','cases','d1_migrations'];
function stable(value){if(Array.isArray(value))return '['+value.map(stable).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}';return JSON.stringify(value);}
const quote=name=>'"'+name.replaceAll('"','""')+'"';
export async function d1Snapshot(client,id){
 const schema=await client.rows(id,"SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' ORDER BY type,name");
 const tables=schema.filter(r=>r.type==='table').map(r=>r.name);
 ensure(!schema.some(r=>r.type==='view'),'Views require a dedicated recovery plan');
 ensure(tables.every(n=>tableOrder.includes(n)),'Unknown application table: recovery rehearsal refuses this schema');
 const data={};
 for(const table of tables){
  const n=(await client.rows(id,`SELECT COUNT(*) AS n FROM ${quote(table)}`))[0].n;ensure(n<=10000,'Table exceeds rehearsal 10000-row limit');
  const rows=[];for(let offset=0;offset<n;offset+=250)rows.push(...await client.rows(id,`SELECT * FROM ${quote(table)} ORDER BY rowid LIMIT 250 OFFSET ${offset}`));
  data[table]=rows.map(stable).sort();
 }
 const bad=await client.rows(id,"SELECT COUNT(*) AS n FROM cases WHERE status<>'synthetic' OR case_id NOT LIKE 'TEST-%'");ensure(bad[0].n===0,'Only TEST synthetic cases are allowed in this rehearsal');
 // D1 supports quick_check (not SQLite's integrity_check). Keep the separate
 // foreign-key check and exact snapshot hash/readback checks below.
 assert.deepEqual(await client.rows(id,'PRAGMA foreign_key_check'),[]);const integrity=await client.rows(id,'PRAGMA quick_check');ensure(integrity.length===1&&Object.values(integrity[0])[0]==='ok','D1 quick_check failed');
 const fk=await client.rows(id,'PRAGMA foreign_keys');ensure(Object.values(fk[0]||{})[0]===1,'Foreign-key enforcement is disabled');
 const normalized=schema.map(r=>({...r,sql:r.sql?.replace(/\s+/g,' ').trim()}));
 return {sha256:sha(stable({schema:normalized,data})),tables,rows:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.length])),trigger_count:schema.filter(r=>r.type==='trigger').length};
}
export async function wipeClone(client,id,fixture){
 client.assertClone(id);ensure(/^TEST-PHASE6-[A-F0-9]+$/.test(fixture.case_id),'Synthetic fixture required');
 // Only a newly-created detached clone may have its immutability guards removed.
 const triggers=await client.rows(id,"SELECT name FROM sqlite_master WHERE type='trigger'");
 for(const {name} of triggers)await client.query(id,`DROP TRIGGER ${quote(name)}`);
 for(const table of ['synthetic_operations','audit_events','case_states','cases'])await client.query(id,`DELETE FROM ${quote(table)} WHERE case_id=?`,[fixture.case_id]);
 assert.equal((await client.rows(id,'SELECT COUNT(*) AS n FROM cases WHERE case_id=?',[fixture.case_id]))[0].n,0,'Synthetic deletion did not occur');
 assert.deepEqual(await client.rows(id,'PRAGMA foreign_key_check'),[]);
 // Full SQL dumps contain CREATE TABLE statements. Empty the detached clone before import.
 const tables=await client.rows(id,"SELECT name FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'");
 ensure(tables.every(t=>tableOrder.includes(t.name)),'Unknown table prevents destructive clone cleanup');
 for(const name of tableOrder)if(tables.some(t=>t.name===name))await client.query(id,`DROP TABLE ${quote(name)}`);
}
export async function kvSnapshot(client,id){
 const keys=await client.listKeys(id),records=[];
 for(const entry of keys){const bytes=await client.readKV(id,entry.name);ensure(bytes.length<=1024*1024,'KV value exceeds 1 MiB rehearsal limit');records.push({name:entry.name,metadata:entry.metadata??null,expiration:entry.expiration??null,value_base64:bytes.toString('base64'),sha256:sha(bytes)});}
 return records;
}
async function waitKV(client,id,expected){
 const deadline=Date.now()+90000;
 do{try{const current=await kvSnapshot(client,id);if(stable(current)===stable(expected))return;}catch(error){if(!/HTTP 404/.test(error.message))throw error;}
  await client.wait(2000);
 }while(Date.now()<deadline);throw Error('KV readback did not converge; no PASS');
}
export async function rehearse(client,out){
 await client.assertStaging();await client.assertKV();await checkSchema(client,STAGING_DB);
 await mkdir(out,{recursive:false,mode:0o700});
 const before=await d1Snapshot(client,STAGING_DB);const sourceSQL=await client.exportSQL(STAGING_DB);
 await privateFile(join(out,'staging-source.sql'),sourceSQL);
 assert.deepEqual(await d1Snapshot(client,STAGING_DB),before,'Source changed during export: pause staging writers');
 const sourceKV=await kvSnapshot(client,STAGING_KV);await privateFile(join(out,'staging-kv-synthetic-prefix.json'),JSON.stringify(sourceKV,null,2));
 const name='fable-phase6-recovery-'+randomBytes(6).toString('hex');const db=await client.createClone(name);
 // Save identities before importing: on failure the operator can inspect this exact clone.
 const resources={source_database:STAGING_DB,source_namespace:STAGING_KV,clone_database:db,clone_name:name,source_sql_sha256:sha(sourceSQL)};
 await privateFile(join(out,'resources.json'),JSON.stringify(resources,null,2));
 await client.importSQL(db,sourceSQL);assert.deepEqual(await d1Snapshot(client,db),before,'Source export did not restore identically');
 const fixture=await exerciseD1(client,db);const checkpoint=await d1Snapshot(client,db);const recoverySQL=await client.exportSQL(db);
 await privateFile(join(out,'recovery-checkpoint.sql'),recoverySQL);
 await privateFile(join(out,'recovery-checkpoint.json'),JSON.stringify({fixture,checkpoint,sql_sha256:sha(recoverySQL)},null,2));
 // Read the saved file and verify bytes, rather than restoring an unverified in-memory copy.
 const disk=await readFile(join(out,'recovery-checkpoint.sql'));assert.equal(sha(disk),sha(recoverySQL));
 await wipeClone(client,db,fixture);await client.importSQL(db,disk);const restored=await d1Snapshot(client,db);assert.deepEqual(restored,checkpoint);
 await checkSchema(client,db);
 const kv=await client.createKVClone(name);await privateFile(join(out,'kv-resource.json'),JSON.stringify({clone_namespace:kv,title:name},null,2));
 const records=[...sourceKV,{name:'FABLE-TEST-PHASE6:'+randomBytes(12).toString('hex'),metadata:{scope:'synthetic:phase6'},expiration:Math.floor(Date.now()/1000)+3600,value_base64:Buffer.from('synthetic:phase6 recovery').toString('base64'),sha256:sha('synthetic:phase6 recovery')}].sort((a,b)=>a.name.localeCompare(b.name));
 for(const record of records)await client.putKV(kv,record);await waitKV(client,kv,records);
 await privateFile(join(out,'kv-recovery-checkpoint.json'),JSON.stringify(records,null,2));
 const lost=records.find(r=>r.name.startsWith('FABLE-TEST-PHASE6:')&&r.metadata?.scope==='synthetic:phase6');ensure(lost,'Missing new recovery fixture');
 await client.deleteKV(kv,lost.name);await waitKV(client,kv,records.filter(r=>r.name!==lost.name));
 const kvDisk=JSON.parse(await readFile(join(out,'kv-recovery-checkpoint.json'),'utf8'));
 for(const record of kvDisk){assert.equal(sha(Buffer.from(record.value_base64,'base64')),record.sha256);await client.putKV(kv,record);}
 await waitKV(client,kv,records);
 assert.deepEqual(await d1Snapshot(client,STAGING_DB),before,'Source changed during rehearsal');assert.deepEqual(await kvSnapshot(client,STAGING_KV),sourceKV,'Source KV changed during rehearsal');
 const report={status:'PASS',scope:'remote disposable D1 clone and synthetic KV prefix clone; source data unchanged',...resources,clone_namespace:kv,d1:restored,kv_entries:records.length,kv_source_entries:sourceKV.length,kv_bytes_metadata_absolute_expiration:'PASS',full_auth_KV_restore:'NOT_TESTED',durable_object_D07:'NOT_TESTED',http_access_d06:'NOT_TESTED',cleanup:'Clones retained; remove only IDs in resource files after review'};
 await privateFile(join(out,'result.json'),JSON.stringify(report,null,2));return report;
}
async function main(){
 if(!process.argv.includes('--execute')){console.log('PLAN ONLY: export staging D1, restore/test/delete/reimport only in new D1 clone; KV synthetic prefix only in new namespace. --execute --maintenance-confirmed required.');return;}
 ensure(process.argv.includes('--maintenance-confirmed'),'Pause staging writers and pass --maintenance-confirmed');
 const out=process.argv.find(a=>a.startsWith('--out='))?.slice(6)||'phase6-recovery-'+Date.now();
 const report=await rehearse(new StagingClient(),out);
 const reportFile=process.argv.find(a=>a.startsWith('--report='))?.slice(9);
 if(reportFile)await privateFile(reportFile,JSON.stringify(report,null,2));
 console.log('PASS disposable remote recovery rehearsal; private evidence in '+out+'. Full auth KV and Durable Objects not accredited.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('FAIL remote recovery rehearsal; inspect private resources/checkpoint files. No deletion or schema weakening of source was requested. Clones retained for inspection.');process.exitCode=1;});
