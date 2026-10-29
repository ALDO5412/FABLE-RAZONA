// Read-only schema inspection. Never query case payloads or run the D1 rehearsal.
import {pathToFileURL} from 'node:url';
import {StagingClient,STAGING_DB} from './cloudflare-staging-client.js';
import {checkSchema} from './test-remote-d1.js';

export async function diagnoseStagingD1(client){
 const report={scope:'READ_ONLY_STAGING_D1_SCHEMA',status:'FAIL',
  PROMOTE:false,readyForCases:false,release_status:'VALIDATION_PENDING',deploy:'SKIPPED'};
 let phase='IDENTITY';
 try{
  await client.assertStaging();phase='SCHEMA';
  // Limit the adapter to the exact metadata reads used by checkSchema.
  const allowed=new Set(["SELECT name FROM sqlite_master WHERE type='trigger' ORDER BY name",
   'PRAGMA table_info(synthetic_operations)','PRAGMA foreign_key_check',
   ...['case_states','synthetic_operations','audit_events'].map(t=>`PRAGMA foreign_key_list(${t})`)]);
  const readonly={rows(id,sql){
   if(id!==STAGING_DB||!allowed.has(sql))throw Error('READ_ONLY_QUERY_REFUSED');
   return client.rows(id,sql);
  }};
  report.trigger_count=await checkSchema(readonly,STAGING_DB);report.status='PASS';
 }catch(error){
  report.error='D1_'+phase+'_CHECK_FAILED';
  // Reflect only locally constructed assertion identifiers, never provider bodies.
  const message=String(error?.message||'');
  const trigger=message.match(/^Missing effective trigger: (trg_(?:operations_(?:validate|apply|no_update|no_delete)|state_(?:insert_guard|no_delete)|case_states_(?:revision_guard|insert|update)|audit_(?:no_update|no_delete|no_replace)))$/);
  if(trigger)report.missing_trigger=trigger[1];
  const fk=message.match(/^Missing case foreign key: (case_states|synthetic_operations|audit_events)$/);
  if(fk)report.missing_case_foreign_key=fk[1];
 }
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.argv.includes('--execute'))console.log('PLAN ONLY: metadata reads on pinned staging D1; no migration, fixtures or deployment.');
 else{
  let report;
  try{report=await diagnoseStagingD1(new StagingClient());}
  catch{report={status:'FAIL',error:'D1_CONFIGURATION_INVALID',PROMOTE:false,readyForCases:false};}
  console.log(JSON.stringify({...report,run_id:process.env.GITHUB_RUN_ID||null,
   run_attempt:process.env.GITHUB_RUN_ATTEMPT||null,commit:process.env.GITHUB_SHA||null}));
  if(report.status!=='PASS')process.exitCode=1;
 }
}
