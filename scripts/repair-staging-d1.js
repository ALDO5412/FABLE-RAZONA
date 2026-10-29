// Schema-only repair of the pinned staging database. No deployment or case writes.
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {StagingClient,STAGING_DB,sha} from './cloudflare-staging-client.js';
import {checkSchema,expectedSQLFailure} from './test-remote-d1.js';
import {d1Snapshot} from './backup-restore-remote.js';

export const schemaQuery="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' AND name != 'd1_migrations' ORDER BY type,name";
const trackerQuery="SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'";
const requireSafe=(ok,code)=>{if(!ok)throw Error(code);};
const quote=value=>"'"+String(value).replaceAll("'","''")+"'";
export function schemaIdentity(rows){
 const normalize=sql=>(sql||'').replace(/^\s*CREATE\s+(TABLE|TRIGGER|INDEX)\s+IF\s+NOT\s+EXISTS\s+/i,'CREATE $1 ').match(/'(?:''|[^'])*'|"(?:""|[^"])*"|--[^\n]*|\/\*[\s\S]*?\*\/|\s+|[A-Za-z_]\w*|./g)?.filter(t=>!/^\s|^--|^\/\*/.test(t)).map(t=>/^['"]/.test(t)?t:t.toUpperCase()).join('')||'';
 return JSON.stringify(rows.map(r=>[r.type,r.name,r.tbl_name,normalize(r.sql)]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
}
export async function migrationCatalog(){
 const names=(await readdir('migrations')).filter(n=>/^\d+_[a-z_]+\.sql$/.test(n)).sort();
 const migrations=await Promise.all(names.map(async name=>({name,sql:await readFile('migrations/'+name,'utf8')})));
 // Build expected historical schemas from the actual migrations, never duplicate SQL.
 const program=`import json,sqlite3,sys
p=json.load(sys.stdin); c=sqlite3.connect(':memory:'); c.row_factory=sqlite3.Row
snapshots=[[]]
for m in p:
 c.executescript(m['sql'])
 snapshots.append([dict(r) for r in c.execute("${schemaQuery}")])
print(json.dumps(snapshots))
`;
 const result=spawnSync('python3',['-c',program],{input:JSON.stringify(migrations),encoding:'utf8',
  env:{PATH:process.env.PATH,PYTHONDONTWRITEBYTECODE:'1'},timeout:15000,maxBuffer:1048576});
 requireSafe(!result.error&&result.status===0,'D1_CATALOG_BUILD_FAILED');
 return {migrations,snapshots:JSON.parse(result.stdout)};
}
async function inspect(client,id,catalog){
 const schema=await client.rows(id,schemaQuery),identity=schemaIdentity(schema);
 const matches=catalog.snapshots.map((rows,i)=>schemaIdentity(rows)===identity?i:-1).filter(i=>i>=0);
 requireSafe(matches.length>0,'D1_SCHEMA_NOT_KNOWN_MIGRATION_PREFIX');
 let index=Math.max(...matches);
 let tracked=[];
 const hasTracker=(await client.rows(id,trackerQuery)).length===1;
 if(hasTracker){
  tracked=(await client.rows(id,'SELECT name FROM d1_migrations ORDER BY id')).map(r=>r.name);
  requireSafe(matches.includes(tracked.length),'D1_MIGRATION_HISTORY_MISMATCH');index=tracked.length;
  requireSafe(JSON.stringify(tracked)===JSON.stringify(catalog.migrations.slice(0,index).map(m=>m.name)),
   'D1_MIGRATION_HISTORY_MISMATCH');
 }
 return {schema,index,tracked,hasTracker};
}
async function counts(client,id){
 const tables=await client.rows(id,"SELECT name FROM sqlite_master WHERE type='table' AND name IN ('cases','case_states','audit_events','synthetic_operations') ORDER BY name");
 const result={};
 for(const {name}of tables)result[name]=(await client.rows(id,`SELECT COUNT(*) AS n FROM ${name}`))[0].n;
 return result;
}
async function verifiedSnapshot(client,id){
 return d1Snapshot({async rows(target,sql){
  const label=sql=== 'PRAGMA foreign_key_check'?'FOREIGN_KEY_CHECK':
   sql==='PRAGMA integrity_check'?'INTEGRITY_CHECK':sql==='PRAGMA foreign_keys'?'FOREIGN_KEY_MODE':
   sql.includes('sqlite_master')?'SCHEMA':sql.includes('COUNT(*)')?'COUNTS':'ROWS';
  try{return await client.rows(target,sql);}
  catch{throw Error('D1_SNAPSHOT_QUERY_'+label+'_FAILED');}
 }},id);
}
function migrationBatch(before,catalog){
 const pending=catalog.migrations.slice(before.index);
 // A schema lease is checked inside the same D1 transaction as the DDL. A changed
 // schema aborts before any mutation; concurrent data writes are serialized by D1.
 const comparisons=before.schema.map(r=>`(SELECT sql FROM sqlite_master WHERE type=${quote(r.type)} AND name=${quote(r.name)}) IS ${quote(r.sql)}`);
 const guard=`SELECT CASE WHEN (SELECT COUNT(*) FROM (${schemaQuery}))=${before.schema.length}${comparisons.map(s=>' AND '+s).join('')} THEN 1 ELSE json('FABLE_SCHEMA_CHANGED') END;`;
 const tracker=before.hasTracker?'':"CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT UNIQUE,applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL);";
 const reconcile=before.hasTracker?'':catalog.migrations.slice(0,before.index).map(m=>`INSERT INTO d1_migrations(name) VALUES(${quote(m.name)});`).join('\n');
 return guard+'\n'+tracker+'\n'+reconcile+'\n'+pending.map(m=>m.sql+`\nINSERT INTO d1_migrations(name) VALUES(${quote(m.name)});`).join('\n');
}
export async function repairStagingD1(client,{apply=false,catalog}={}){
 const report={scope:'STAGING_D1_SCHEMA_REPAIR',status:'FAIL',mode:apply?'APPLY':'PLAN',
  PROMOTE:false,readyForCases:false,release_status:'VALIDATION_PENDING',deploy:'SKIPPED'};
 let phase='IDENTITY';
 try{
  await client.assertStaging();phase='CATALOG';catalog??=await migrationCatalog();
  phase='INVENTORY';const before=await inspect(client,STAGING_DB,catalog);
  report.effective_migrations=catalog.migrations.slice(0,before.index).map(m=>m.name);
  report.pending_migrations=catalog.migrations.slice(before.index).map(m=>m.name);
  report.migration_history_verified=before.hasTracker;
  // No real-case material may enter the backup/rehearsal path.
  phase='SYNTHETIC_GUARD';
  const unsafe=await client.rows(STAGING_DB,"SELECT COUNT(*) AS n FROM cases WHERE status != 'synthetic' OR case_id NOT GLOB 'TEST-*'");
  requireSafe(unsafe[0]?.n===0,'D1_NON_SYNTHETIC_DATA_REFUSED');
  const initialCounts=await counts(client,STAGING_DB);
  phase='BACKUP_SNAPSHOT';
  const snapshot=await verifiedSnapshot(client,STAGING_DB);
  report.snapshot_verified=true;
  if(!apply){report.status='PASS';return report;}
  if(before.index===catalog.migrations.length){await checkSchema(client,STAGING_DB);report.status='PASS';report.already_current=true;return report;}
  phase='BACKUP_SNAPSHOT';
  // Keep bytes in memory; retain a durable private D1 clone for recovery, not a
  // public artifact. No tokens, credentials or database dumps are written to disk.
  phase='BACKUP_EXPORT';
  const bytes=await client.exportSQL(STAGING_DB);report.backup_sha256=sha(bytes);
  phase='BACKUP_SOURCE_READBACK';
  assert.deepEqual(await verifiedSnapshot(client,STAGING_DB),snapshot);
  phase='BACKUP_CREATE';
  const backup=await client.createClone('fable-phase6-recovery-'+randomBytes(6).toString('hex'));
  phase='BACKUP_IMPORT';
  report.backup_database=backup;await client.importSQL(backup,bytes);
  phase='BACKUP_VERIFY';
  const restored=await inspect(client,backup,catalog);assert.deepEqual(await counts(client,backup),initialCounts);
  requireSafe(restored.index===before.index,'D1_BACKUP_SCHEMA_MISMATCH');
  assert.deepEqual(await verifiedSnapshot(client,backup),snapshot);
  report.backup_verified=true;
  phase='REHEARSAL';
  const rehearsal=await client.createClone('fable-phase6-recovery-'+randomBytes(6).toString('hex'));
  report.rehearsal_database=rehearsal;await client.importSQL(rehearsal,bytes);
  // Verify the actual adapter's all-or-nothing batch behavior on a disposable
  // clone before relying on it to replace staging audit triggers atomically.
  const marker='fable_repair_atomicity_'+randomBytes(6).toString('hex');
  await expectedSQLFailure(()=>client.query(rehearsal,`CREATE TABLE ${marker}(x INTEGER CONSTRAINT FABLE_REPAIR_ATOMICITY CHECK(x=1)); INSERT INTO ${marker}(x) VALUES(2);`),/FABLE_REPAIR_ATOMICITY|CHECK constraint/);
  assert.deepEqual(await client.rows(rehearsal,`SELECT name FROM sqlite_master WHERE name='${marker}'`),[]);
  report.transaction_rollback_verified=true;
  const restoredRehearsal=await inspect(client,rehearsal,catalog);
  const batch=migrationBatch(restoredRehearsal,catalog);
  await client.query(rehearsal,batch);
  const rehearsed=await inspect(client,rehearsal,catalog);
  requireSafe(rehearsed.index===catalog.migrations.length,'D1_REHEARSAL_SCHEMA_MISMATCH');
  await checkSchema(client,rehearsal);
  const expectedCounts={...initialCounts,synthetic_operations:initialCounts.synthetic_operations||0};
  assert.deepEqual(await counts(client,rehearsal),expectedCounts);
  report.rehearsal_passed=true;
  phase='APPLY';
  const fresh=await inspect(client,STAGING_DB,catalog);
  requireSafe(schemaIdentity(fresh.schema)===schemaIdentity(before.schema),'D1_SOURCE_SCHEMA_CHANGED');
  // D1 /query executes the migration batch transactionally. Never split DDL and
  // history updates into separately visible writes or retry an ambiguous write.
  await client.query(STAGING_DB,migrationBatch(fresh,catalog));
  phase='READBACK';
  const after=await inspect(client,STAGING_DB,catalog);
  requireSafe(after.index===catalog.migrations.length,'D1_REPAIR_READBACK_FAILED');
  report.trigger_count=await checkSchema(client,STAGING_DB);
  report.applied_migrations=report.pending_migrations;report.pending_migrations=[];
  report.migration_history_verified=true;report.status='PASS';report.readback='PASS_READBACK';
 }catch(error){
  const fixed=new Set(['D1_CATALOG_BUILD_FAILED','D1_SCHEMA_NOT_KNOWN_MIGRATION_PREFIX','D1_MIGRATION_HISTORY_MISMATCH',
   'D1_NON_SYNTHETIC_DATA_REFUSED','D1_BACKUP_SCHEMA_MISMATCH','D1_REHEARSAL_SCHEMA_MISMATCH',
   'D1_SOURCE_SCHEMA_CHANGED','D1_REPAIR_READBACK_FAILED']);
  report.error=fixed.has(error?.message)?error.message:'D1_'+phase+'_FAILED';
  if(/^D1_SNAPSHOT_QUERY_(?:FOREIGN_KEY_CHECK|INTEGRITY_CHECK|FOREIGN_KEY_MODE|SCHEMA|COUNTS|ROWS)_FAILED$/.test(error?.message||''))report.error=error.message;
  const http=String(error?.message||'').match(/^Cloudflare (?:API failed|raw read\/write failed): HTTP ([0-9]{3})$/);
  if(http)report.http_status=Number(http[1]);
  const snapshotErrors=new Map([
   ['Views require a dedicated recovery plan','VIEWS_UNSUPPORTED'],
   ['Unknown application table: recovery rehearsal refuses this schema','UNKNOWN_TABLE'],
   ['Table exceeds rehearsal 10000-row limit','ROW_LIMIT'],
   ['Only TEST synthetic cases are allowed in this rehearsal','NON_SYNTHETIC_DATA'],
   ['D1 integrity_check failed','INTEGRITY_CHECK'],
   ['Foreign-key enforcement is disabled','FOREIGN_KEYS_DISABLED']]);
  if(snapshotErrors.has(error?.message))report.snapshot_error=snapshotErrors.get(error.message);
 }
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.argv.includes('--execute'))console.log('PLAN ONLY: --execute inventories staging; --apply additionally backs up, rehearses and repairs schema. No deploy/E2E.');
 else{
  let report;
  try{report=await repairStagingD1(new StagingClient(),{apply:process.argv.includes('--apply')});}
  catch{report={status:'FAIL',error:'D1_CONFIGURATION_INVALID',PROMOTE:false,readyForCases:false};}
  console.log(JSON.stringify({...report,run_id:process.env.GITHUB_RUN_ID||null,
   run_attempt:process.env.GITHUB_RUN_ATTEMPT||null,commit:process.env.GITHUB_SHA||null}));
  if(report.status!=='PASS')process.exitCode=1;
 }
}
