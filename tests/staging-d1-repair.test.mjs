import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {migrationCatalog,repairStagingD1,schemaIdentity,schemaQuery} from '../scripts/repair-staging-d1.js';
import {STAGING_DB,SqlFailure} from '../scripts/cloudflare-staging-client.js';

const program=`import sqlite3,json,sys
p=json.load(sys.stdin);c=sqlite3.connect(p['file']);c.row_factory=sqlite3.Row
c.execute('PRAGMA foreign_keys=ON')
try:
 if p['action']=='dump':
  dump=[s for s in c.iterdump() if s not in ('BEGIN TRANSACTION;','COMMIT;')]
  tables=[s for s in dump if s.startswith('CREATE TABLE')]
  print(json.dumps({'dump':'\\n'.join(tables+[s for s in dump if s not in tables])}))
 elif p['action']=='batch':
  c.executescript('BEGIN; PRAGMA defer_foreign_keys=ON;'+p['sql']+';COMMIT;'); print(json.dumps({'rows':[]}))
 else:
  r=c.execute(p['sql']); rows=[dict(x) for x in r.fetchall()];c.commit();print(json.dumps({'rows':rows}))
except sqlite3.Error as e:
 c.rollback();print(json.dumps({'error':str(e)}))
finally: c.close()
`;
async function fixture(index=2){
 const root=await mkdtemp(join(tmpdir(),'fable-d1-repair-')),files=new Map([[STAGING_DB,join(root,'source.db')]]);
 const catalog=await migrationCatalog();let clones=0,sourceBatches=0;
 function execute(id,sql='',action='query'){
  const r=spawnSync('python3',['-c',program],{encoding:'utf8',input:JSON.stringify({file:files.get(id),sql,action})});
  assert.equal(r.status,0,r.stderr);const result=JSON.parse(r.stdout);if(result.error)throw new SqlFailure(result.error);return result;
 }
 for(const m of catalog.migrations.slice(0,index))execute(STAGING_DB,m.sql,'batch');
 execute(STAGING_DB,"INSERT INTO cases(case_id,status) VALUES('TEST-REPAIR-EXISTING','synthetic')");
 execute(STAGING_DB,"INSERT INTO case_states(case_id,state_id,version,payload_json,payload_sha256) VALUES('TEST-REPAIR-EXISTING','TEST-STATE',1,'\"synthetic:preserved\"','"+'a'.repeat(64)+"')");
 const client={assertStaging:async()=>{},rows:async(id,sql)=>execute(id,sql).rows,
  query:async(id,sql)=>{if(id===STAGING_DB)sourceBatches++;execute(id,sql,'batch');return [{success:true}];},
  exportSQL:async id=>Buffer.from(execute(id,'','dump').dump),
  createClone:async()=>{const id='clone-'+(++clones);files.set(id,join(root,id+'.db'));return id;},
  importSQL:async(id,bytes)=>{assert.notEqual(id,STAGING_DB);execute(id,bytes.toString().replaceAll('BEGIN TRANSACTION;','').replaceAll('COMMIT;',''),'batch');}};
 return {client,catalog,execute,sourceBatches:()=>sourceBatches,cleanup:()=>rm(root,{recursive:true,force:true})};
}
test('staging schema repair backs up, rehearses, applies pending migrations once and preserves existing rows',async()=>{
 const f=await fixture();
 try{
  const before={};for(const t of ['cases','case_states','audit_events'])before[t]=await f.client.rows(STAGING_DB,'SELECT * FROM '+t);
  const plan=await repairStagingD1(f.client,{catalog:f.catalog});assert.equal(plan.status,'PASS');assert.equal(f.sourceBatches(),0);
  assert.equal(plan.pending_migrations[0],'0004_state_revision_guard.sql');
  const report=await repairStagingD1(f.client,{catalog:f.catalog,apply:true});assert.equal(report.status,'PASS',JSON.stringify(report));
  assert.equal(report.backup_verified,true);assert.equal(report.rehearsal_passed,true);assert.equal(report.readback,'PASS_READBACK');
  assert.equal(report.trigger_count,12);assert.equal(report.PROMOTE,false);assert.equal(report.readyForCases,false);assert.equal(f.sourceBatches(),1);
  for(const [t,rows]of Object.entries(before))assert.deepEqual(await f.client.rows(STAGING_DB,'SELECT * FROM '+t),rows);
  const replay=await repairStagingD1(f.client,{catalog:f.catalog,apply:true});assert.equal(replay.already_current,true);assert.equal(f.sourceBatches(),1);
 }finally{await f.cleanup();}
});
test('unknown effective schemas and non-synthetic data block before backup or source mutation',async()=>{
 for(const sql of ["CREATE TABLE unexpected(x)","UPDATE cases SET status='disabled'"]){
  const f=await fixture();try{
   f.execute(STAGING_DB,sql);
   const report=await repairStagingD1(f.client,{catalog:f.catalog,apply:true});assert.equal(report.status,'FAIL');
   assert.equal(report.backup_database,undefined);assert.equal(f.sourceBatches(),0);
  }finally{await f.cleanup();}
 }
});
test('failed migration rehearsal cannot reach the source and provider errors are not disclosed',async()=>{
 const f=await fixture();try{
  f.client.importSQL=async()=>{throw Error('synthetic-private-provider-payload');};
  const report=await repairStagingD1(f.client,{catalog:f.catalog,apply:true});assert.equal(report.error,'D1_BACKUP_IMPORT_FAILED');
  assert.equal(f.sourceBatches(),0);assert.ok(!JSON.stringify(report).includes('synthetic-private'));
 }finally{await f.cleanup();}
});
test('contradictory migration history blocks repair before backup',async()=>{
 const f=await fixture();try{
  f.execute(STAGING_DB,"CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT)",'batch');
  f.execute(STAGING_DB,"INSERT INTO d1_migrations(id,name) VALUES(1,'0006_audit_immutability.sql')");
  const report=await repairStagingD1(f.client,{catalog:f.catalog,apply:true});
  assert.equal(report.error,'D1_MIGRATION_HISTORY_MISMATCH');assert.equal(f.sourceBatches(),0);
  assert.equal(report.backup_database,undefined);
 }finally{await f.cleanup();}
});
test('adapter without atomic rollback is refused before staging changes',async()=>{
 const f=await fixture();try{
  const query=f.client.query;
  f.client.query=async(id,sql)=>sql.includes('FABLE_REPAIR_ATOMICITY')?[{success:true}]:query(id,sql);
  const report=await repairStagingD1(f.client,{catalog:f.catalog,apply:true});
  assert.equal(report.error,'D1_REHEARSAL_FAILED');assert.equal(f.sourceBatches(),0);
  assert.equal(report.transaction_rollback_verified,undefined);
 }finally{await f.cleanup();}
});
test('D1 snapshot uses supported quick_check and still rejects failed integrity checks',async()=>{
 const f=await fixture();try{
  const rows=f.client.rows;let quickChecks=0;
  f.client.rows=async(id,sql)=>{
   assert.notEqual(sql,'PRAGMA integrity_check','unsupported on D1');
   if(sql==='PRAGMA quick_check'){quickChecks++;return [{quick_check:'synthetic-corruption'}];}
   return rows(id,sql);
  };
  const report=await repairStagingD1(f.client,{catalog:f.catalog,apply:true});
  assert.equal(quickChecks,1);assert.equal(report.snapshot_error,'QUICK_CHECK');assert.equal(f.sourceBatches(),0);
 }finally{await f.cleanup();}
});
test('schema identity ignores formatting but preserves SQL literal values',()=>{
 const row=sql=>[{type:'table',name:'t',tbl_name:'t',sql}];
 assert.equal(schemaIdentity(row('CREATE TABLE t(x TEXT)')),schemaIdentity(row('create table t ( x text );').map(r=>({...r,sql:r.sql.slice(0,-1)}))));
 assert.notEqual(schemaIdentity(row("CREATE TABLE t(x DEFAULT 'a b')")),schemaIdentity(row("CREATE TABLE t(x DEFAULT 'ab')")));
});
test('repair workflow is isolated from deploy and does not bind OAuth or application secrets',async()=>{
 const workflow=await readFile('.github/workflows/staging-deploy.yml','utf8');
 const repair=workflow.split('  d1_repair:\n')[1].split('  d1_schema:\n')[0];
 assert.deepEqual([...repair.matchAll(/secrets\.([A-Z_]+)/g)].map(m=>m[1]),['CLOUDFLARE_API_TOKEN']);
 for(const line of workflow.split('\n').filter(l=>l.startsWith('    if:')&&!l.includes('&& inputs.d1_repair_only')))assert.ok(line.includes('!inputs.d1_repair_only'));
 assert.ok(repair.includes('D1_REPAIR_PLAN'));assert.ok(repair.includes('D1_REPAIR_APPLY'));assert.ok(!repair.includes('wrangler'));
 assert.ok(schemaQuery.includes('sqlite_master'));
});
