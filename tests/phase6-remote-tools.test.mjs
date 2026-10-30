import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {StagingClient,STAGING_DB,STAGING_KV,SqlFailure,ACCOUNT} from '../scripts/cloudflare-staging-client.js';
import {exerciseD1,expectedSQLFailure} from '../scripts/test-remote-d1.js';
import {rehearse,wipeClone} from '../scripts/backup-restore-remote.js';
import {upload,names} from '../scripts/upload-staging-secrets.js';

process.env.ENCRYPTION_MASTER_KEY="77".repeat(32); // Synthetic local D1 fixture only.
const python=process.env.D06_PYTHON||'python';
const sqlite=`import sqlite3,json,sys
p=json.load(sys.stdin); c=sqlite3.connect(p['file']);c.row_factory=sqlite3.Row;c.execute('PRAGMA foreign_keys=ON')
try:
 if p['action']=='export':
  dump=[s for s in c.iterdump() if s not in ('BEGIN TRANSACTION;','COMMIT;')]
  tables=[s for s in dump if s.startswith('CREATE TABLE')]
  print(json.dumps({'sql':'PRAGMA defer_foreign_keys=ON;\\n'+'\\n'.join(tables+[s for s in dump if s not in tables])}))
 elif p['action']=='script':
  c.executescript('BEGIN;'+p['sql']+';COMMIT;');print(json.dumps({'results':[]}))
 else:
  r=c.execute(p['sql'],p.get('params',[]));rows=[dict(x) for x in r.fetchall()];c.commit();print(json.dumps({'results':rows}))
except sqlite3.Error as e:
 c.rollback();print(json.dumps({'error':str(e)}))
finally:c.close()
`;
function localStore(root){
 const client=new StagingClient({token:'synthetic-admin-token-at-least-20',fetcher:()=>{throw Error('network forbidden');},wait:async()=>{}});
 let counter=0;const files=new Map([[STAGING_DB,join(root,'source.db')]]),kv=new Map([[STAGING_KV,new Map()]]);
 const execute=(id,action,sql='',params=[])=>{
  const r=spawnSync(python,['-c',sqlite],{encoding:'utf8',input:JSON.stringify({file:files.get(id),action,sql,params}),env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
  assert.equal(r.status,0,r.stderr);const result=JSON.parse(r.stdout);if(result.error)throw new SqlFailure(result.error);return result;
 };
 client.assertStaging=async()=>{};client.assertKV=async()=>{};
 client.query=async(id,sql,params=[])=>{client.assertDB(id);return [{success:true,...execute(id,params.length||!sql.includes(';')?'query':'script',sql,params)}];};
 client.createClone=async()=>{const id='clone-'+(++counter);client.clones.add(id);files.set(id,join(root,id+'.db'));return id;};
 client.exportSQL=async id=>{client.assertDB(id);return Buffer.from(execute(id,'export').sql);};
 client.importSQL=async(id,bytes)=>{client.assertClone(id);execute(id,'script',bytes.toString().replaceAll('BEGIN TRANSACTION;','').replaceAll('COMMIT;',''));};
 client.createKVClone=async()=>{const id='kv-'+(++counter);client.kvClones.add(id);kv.set(id,new Map());return id;};
 client.listKeys=async id=>[...kv.get(id).values()].map(({name,metadata,expiration})=>({name,metadata,expiration})).sort((a,b)=>a.name.localeCompare(b.name));
 client.readKV=async(id,key)=>{client.kvTarget(id,key);return Buffer.from(kv.get(id).get(key).value_base64,'base64');};
 client.putKV=async(id,record)=>{client.kvTarget(id,record.name,true);kv.get(id).set(record.name,structuredClone(record));};
 client.deleteKV=async(id,key)=>{client.kvTarget(id,key,true);kv.get(id).delete(key);};
 return {client,execute,kv};
}
async function initialized(root){const store=localStore(root);for(const name of (await readdir('migrations')).filter(x=>x.endsWith('.sql')).sort())store.execute(STAGING_DB,'script',await readFile('migrations/'+name,'utf8'));return store;}

test('phase6 real SQLite adapter exercises production D1 handler, rollback, guards, replay and CAS',async()=>{
 const root=await mkdtemp(resolve('.test-build','phase6-sql-'));
 try{const {client}=await initialized(root);const report=await exerciseD1(client);assert.equal(report.status,'PASS');assert.ok(report.checks.includes('failed_migration_rollback'));}
 finally{await rm(root,{recursive:true,force:true});}
});
test('phase6 recovery exports real SQLite SQL, deletes only in clone, restores rows/triggers/FKs and binary KV metadata/TTL',async()=>{
 const root=await mkdtemp(resolve('.test-build','phase6-recovery-'));
 try{
  const {client,kv}=await initialized(root);await exerciseD1(client);
  kv.get(STAGING_KV).set('FABLE-TEST-PHASE6:binary',{name:'FABLE-TEST-PHASE6:binary',value_base64:Buffer.from([0,255,1,128]).toString('base64'),metadata:{kind:'synthetic:binary'},expiration:Math.floor(Date.now()/1000)+3600});
  const report=await rehearse(client,join(root,'private-backup'));
  assert.equal(report.status,'PASS');assert.equal(report.d1.trigger_count,12);assert.equal(report.kv_entries,2);assert.equal(report.kv_source_entries,1);
  assert.equal(report.source_database,STAGING_DB);assert.notEqual(report.clone_database,STAGING_DB);
  const records=JSON.parse(await readFile(join(root,'private-backup','kv-recovery-checkpoint.json'),'utf8'));assert.ok(records.some(r=>r.metadata.scope==='synthetic:phase6'));assert.ok(records[0].expiration>Date.now()/1000);assert.deepEqual(Buffer.from(records.find(r=>r.name.endsWith(':binary')).value_base64,'base64'),Buffer.from([0,255,1,128]));
 }finally{await rm(root,{recursive:true,force:true});}
});
test('phase6 account, production targets, source deletion and KV auth key paths are refused before network',async()=>{
 let calls=0;const client=new StagingClient({token:'synthetic-admin-token-at-least-20',fetcher:async()=>{calls++;throw Error('network forbidden');}});
 assert.throws(()=>new StagingClient({token:'synthetic-admin-token-at-least-20',account:'other'}));
 await assert.rejects(()=>client.query('c82cd05c-febf-4106-aace-aa5e82a65533','DELETE FROM cases'));
 await assert.rejects(()=>client.importSQL(STAGING_DB,Buffer.from('DROP TABLE cases;')));
 await assert.rejects(()=>wipeClone(client,STAGING_DB,{case_id:'TEST-PHASE6-AAAA'}));
 await assert.rejects(()=>client.putKV(STAGING_KV,{name:'FABLE-TEST-PHASE6:test'}));
 await assert.rejects(()=>client.readKV(STAGING_KV,'oauth:credential'));assert.equal(calls,0);
});
test('phase6 SQL failure evidence cannot be replaced by authentication or network failure',async()=>{
 await assert.rejects(()=>expectedSQLFailure(async()=>{throw Error('HTTP 401');},/CHECK/));
 await assert.rejects(()=>expectedSQLFailure(async()=>{},/CHECK/));
 await expectedSQLFailure(async()=>{throw new SqlFailure('CHECK constraint failed');},/CHECK/);
 const client=new StagingClient({token:'synthetic-admin-token-at-least-20',fetcher:async()=>Response.json({success:false,errors:[{message:'unauthorized'}]},{status:401})});
 await assert.rejects(()=>client.query(STAGING_DB,'SELECT 1'),error=>!(error instanceof SqlFailure));
});
test('phase6 signed SQL export/upload never receive the Cloudflare API bearer and verify upload MD5',async()=>{
 const bytes=Buffer.from('CREATE TABLE example(x);'),etag=createHash('md5').update(bytes).digest('hex');let poll=0;
 const client=new StagingClient({token:'synthetic-admin-token-at-least-20',wait:async()=>{},fetcher:async(url,options)=>{
  const u=new URL(url);
  if(u.hostname==='objects.synthetic.invalid'){assert.equal(options.headers,undefined);if(options.method==='PUT')return new Response('',{headers:{etag:'"'+etag+'"'}});return new Response(bytes);}
  assert.match(options.headers.authorization,/Bearer synthetic/);const body=JSON.parse(options.body);
  if(u.pathname.endsWith('/export'))return Response.json({success:true,result:{success:true,status:'complete',result:{signed_url:'https://objects.synthetic.invalid/export'}}});
  if(body.action==='init')return Response.json({success:true,result:{success:true,status:'active',upload_url:'https://objects.synthetic.invalid/upload',filename:'file.sql'}});
  if(body.action==='ingest')return Response.json({success:true,result:{success:true,status:'active',at_bookmark:'b'}});
  assert.equal(body.current_bookmark,'b');poll++;return Response.json({success:true,result:{success:true,status:'complete'}});
 }});client.clones.add('clone');assert.deepEqual(await client.exportSQL(STAGING_DB),bytes);await client.importSQL('clone',bytes);assert.equal(poll,1);
});
test('phase6 GitHub secret uploader passes five unique secrets only through stdin; workflow has no literals or push deploy',async()=>{
 const env=Object.fromEntries(names.map((n,i)=>[n,String(i+1).repeat(64)]));let calls=0;
 assert.equal(upload(env,(cmd,args,options)=>{assert.equal(cmd,'gh');assert.ok(!args.some(a=>Object.values(env).includes(a)));for(const name of names)assert.equal(options.env[name],undefined);assert.equal(options.input,env[names[calls++]]);return {status:0};}),5);
 assert.throws(()=>upload({...env,D06_SIGNING_KEY:env.D06_BRIDGE_TOKEN}));
 const workflow=await readFile('.github/workflows/staging-deploy.yml','utf8');assert.ok(!/^\s*push:/m.test(workflow));
 for(const name of names)assert.ok(workflow.includes('secrets.'+name));assert.ok(!/[a-f0-9]{32,}/.test(workflow.replaceAll(ACCOUNT,'')));assert.ok(workflow.includes('D07_RECEIPTS_PLAN_CONFIRMED'));
});
