#!/usr/bin/env node
// Preparation only by default. Never rewrites an existing immutable ledger.
import assert from 'node:assert/strict';
import {createHash, webcrypto} from 'node:crypto';
import {readFile, mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve, join, dirname} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {sealAtRest, openAtRest, privateIndex} from '../src/at-rest.js';

globalThis.crypto ??= webcrypto;
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG=join(ROOT, 'wrangler.production.toml');
const STAGING_DB='879cea9f-e821-4128-a248-e40ca24512e6';
const STAGING_KV='bb0e86b3f1044f049c3adf2bf158de5e';
const sha=value=>createHash('sha256').update(value).digest('hex');
const quote=value=>"'"+String(value).replaceAll("'", "''")+"'";
const id=value=>typeof value==='string' && /^TEST-[A-Z0-9_-]{4,60}$/.test(value);
function requireTrue(value, code){if(!value)throw Error(code);}

export function masterKey(secret){
  requireTrue(typeof secret==='string', 'MASTER_KEY_REQUIRED');
  // One input format: canonical base64 of exactly 32 bytes. Runtime uses hex.
  requireTrue(/^[A-Za-z0-9+/]{43}=$/.test(secret), 'MASTER_KEY_BASE64_32_BYTES');
  const bytes=Buffer.from(secret, 'base64');
  requireTrue(bytes.length===32 && bytes.toString('base64')===secret, 'MASTER_KEY_BASE64_32_BYTES');
  return bytes.toString('hex');
}

export function validateConfig(text){
  const sections=text.split(/(?=^\[)/m);
  const top=sections[0];
  const vars=sections.find(s=>s.startsWith('[vars]'))||'';
  const db=sections.filter(s=>/^\[\[(?:env\.d06_bridge\.)?d1_databases\]\]/.test(s));
  const kv=sections.find(s=>s.startsWith('[[kv_namespaces]]'))||'';
  const field=(section,name)=>section.match(new RegExp('^'+name+'\\s*=\\s*"([^"\\r\\n]+)"','m'))?.[1];
  requireTrue(field(top,'name')==='fable-razona-prod', 'PRODUCTION_WORKER_REQUIRED');
  requireTrue(/^workers_dev\s*=\s*false\s*$/m.test(top) && /^preview_urls\s*=\s*false\s*$/m.test(top), 'PUBLIC_PREVIEWS_MUST_BE_DISABLED');
  requireTrue(field(vars,'ENABLE_SYNTHETIC_TESTS')==='false' && field(vars,'READY_FOR_CASES')==='false', 'CASE_PROCESSING_MUST_BE_DISABLED');
  requireTrue(db.length===2 && db.every(s=>field(s,'database_name')==='fable-razona-prod-db'), 'PRODUCTION_DATABASE_REQUIRED');
  const databaseId=field(db[0],'database_id');
  requireTrue(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(databaseId||'') && db.every(s=>field(s,'database_id')===databaseId) && databaseId!==STAGING_DB, 'REPLACE_PRODUCTION_D1_ID');
  const kvId=field(kv,'id');
  requireTrue(/^[a-f0-9]{32}$/.test(kvId||'') && kvId!==STAGING_KV, 'REPLACE_PRODUCTION_KV_ID');
  requireTrue(!text.includes(STAGING_DB) && !text.includes(STAGING_KV), 'STAGING_RESOURCE_FORBIDDEN');
  return {databaseId,kvId};
}

export function validateLegacy(parsed){
  requireTrue(parsed && Object.keys(parsed).sort().join(',')==='case_states,cases', 'EXPORT_KEYS_MUST_BE_CASES_AND_CASE_STATES');
  requireTrue(Array.isArray(parsed.cases) && Array.isArray(parsed.case_states) && parsed.cases.length<=100 && parsed.case_states.length<=100, 'EXPORT_LIMIT_100');
  const cases=new Set(), states=new Set();
  for(const row of parsed.cases){
    requireTrue(row && Object.keys(row).sort().join(',')==='case_id,status' && id(row.case_id) && row.status==='synthetic' && !cases.has(row.case_id), 'SYNTHETIC_CASE_REQUIRED');
    cases.add(row.case_id);
  }
  for(const row of parsed.case_states){
    requireTrue(row && Object.keys(row).sort().join(',')==='case_id,payload_json,state_id,version', 'STATE_EXPORT_FIELDS_INVALID');
    requireTrue(cases.has(row.case_id) && id(row.state_id) && row.version===1, 'ONLY_REVIEWED_V1_SYNTHETIC_SNAPSHOTS');
    const key=JSON.stringify([row.case_id,row.state_id]);
    requireTrue(!states.has(key), 'DUPLICATE_STATE');states.add(key);
    requireTrue(typeof row.payload_json==='string' && row.payload_json.length<=4096, 'INVALID_PAYLOAD');
    let value;try{value=JSON.parse(row.payload_json);}catch{throw Error('INVALID_PAYLOAD_JSON');}
    requireTrue(typeof value==='string' && /^synthetic:[a-zA-Z0-9 _.-]{1,100}$/.test(value), 'SYNTHETIC_PAYLOAD_REQUIRED');
  }
  return parsed;
}

export async function encryptedImport(legacy, key){
  validateLegacy(legacy);
  const statements=[];const expected=[];
  for(const row of legacy.cases)statements.push(`INSERT INTO cases(case_id,status) VALUES(${quote(row.case_id)},'synthetic');`);
  for(const row of legacy.case_states){
    const value=JSON.parse(row.payload_json);
    const operation='TEST-MIGRATE-'+sha(JSON.stringify([row.case_id,row.state_id])).slice(0,32).toUpperCase();
    const payload=await sealAtRest(value,key,`D1:state:${row.case_id}:${row.state_id}:1`);
    const actor='PRODUCTION_MIGRATION';
    const actorEnvelope=await sealAtRest(actor,key,`D1:actor:${operation}`);
    const fingerprint=await privateIndex(JSON.stringify([actor,row.case_id,row.state_id,0,value]),key,'D1:fingerprint');
    const receipt=await sealAtRest({ok:true,operation_id:operation,actor_sub:actor,case_id:row.case_id,state_id:row.state_id,version:1,payload_sha256:sha(payload)},key,`D1:receipt:${operation}`);
    // Use normal operation triggers. No UPDATE/REPLACE or disabled audit guards.
    statements.push(`INSERT INTO synthetic_operations(operation_id,actor_sub,case_id,state_id,expected_version,request_sha256,payload_json,payload_sha256,result_json) VALUES(${[operation,actorEnvelope,row.case_id,row.state_id].map(quote).join(',')},0,${[fingerprint,payload,sha(payload),receipt].map(quote).join(',')});`);
    expected.push({...row,operation,value});
  }
  return {sql:statements.join('\n'),expected};
}

function wrangler(args,{json=false}={}){
  // Invoke installed JS directly: no shell, npx download, secrets in argv or env.
  const env={...process.env};delete env.ENCRYPTION_MASTER_KEY;delete env.CLOUDFLARE_ENV;
  const child=spawnSync(process.execPath,[join(ROOT,'node_modules/wrangler/bin/wrangler.js'),...args,'--config',CONFIG,'--env',''],{cwd:ROOT,env,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
  requireTrue(!child.error && child.status===0, 'WRANGLER_COMMAND_FAILED');
  if(json){let data;try{data=JSON.parse(child.stdout);}catch{throw Error('WRANGLER_JSON_INVALID');}return data;}
}
function rows(sql){
  const reply=wrangler(['d1','execute','FABLE_DB','--remote','--command',sql,'--json'],{json:true});
  requireTrue(Array.isArray(reply) && reply.length===1 && reply[0].success===true && Array.isArray(reply[0].results),'D1_RESPONSE_INVALID');
  return reply[0].results;
}
function assertEmpty(){
  const tables=rows("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('cases','case_states','synthetic_operations','audit_events')");
  for(const {name} of tables)requireTrue(rows(`SELECT COUNT(*) AS n FROM ${name}`)[0]?.n===0,'TARGET_NOT_EMPTY_STOP');
}
async function verify(expected,key){
  for(const row of expected){
    const saved=rows(`SELECT payload_json,payload_sha256,version FROM case_states WHERE case_id=${quote(row.case_id)} AND state_id=${quote(row.state_id)}`);
    requireTrue(saved.length===1 && saved[0].version===1 && sha(saved[0].payload_json)===saved[0].payload_sha256,'STATE_READBACK_FAILED');
    assert.equal(await openAtRest(saved[0].payload_json,key,`D1:state:${row.case_id}:${row.state_id}:1`),row.value);
    const op=rows(`SELECT actor_sub,result_json FROM synthetic_operations WHERE operation_id=${quote(row.operation)}`);
    requireTrue(op.length===1,'OPERATION_READBACK_FAILED');
    assert.equal(await openAtRest(op[0].actor_sub,key,`D1:actor:${row.operation}`),'PRODUCTION_MIGRATION');
    const receipt=await openAtRest(op[0].result_json,key,`D1:receipt:${row.operation}`);
    requireTrue(receipt.payload_sha256===saved[0].payload_sha256 && receipt.operation_id===row.operation,'RECEIPT_READBACK_FAILED');
  }
  requireTrue(rows('PRAGMA foreign_key_check').length===0,'FOREIGN_KEY_CHECK_FAILED');
}

export async function main(args=process.argv.slice(2)){
  if(args.length===0 || args.length===1 && args[0]==='--plan'){
    console.log('PLAN: fresh production D1 only; apply SQL migrations; optional encrypted v1 synthetic snapshots; no in-place rewrite, no real cases, no remote calls. Use --execute --confirm=fable-razona-prod-db [--legacy-json PATH].');return;
  }
  requireTrue(args[0]==='--execute' && args[1]==='--confirm=fable-razona-prod-db' && (args.length===2 || args.length===4 && args[2]==='--legacy-json' && args[3]),'INVALID_EXECUTION_ARGUMENTS');
  validateConfig(await readFile(CONFIG,'utf8'));
  const key=masterKey(process.env.ENCRYPTION_MASTER_KEY);
  let prepared;
  if(args[3]){
    const bytes=await readFile(resolve(args[3]));requireTrue(bytes.length<=1024*1024,'EXPORT_LIMIT_1_MIB');
    let parsed;try{parsed=JSON.parse(bytes.toString('utf8'));}catch{throw Error('EXPORT_JSON_INVALID');}
    prepared=await encryptedImport(validateLegacy(parsed),key);
  }
  assertEmpty();
  wrangler(['d1','migrations','apply','FABLE_DB','--remote']);
  assertEmpty();
  let directory;
  try{
    if(prepared?.sql){
      directory=await mkdtemp(join(tmpdir(),'fable-prod-encrypted-'));
      const path=join(directory,'import.sql');await writeFile(path,prepared.sql,{flag:'wx',mode:0o600});
      wrangler(['d1','execute','FABLE_DB','--remote','--file',path,'--yes']);
    }
    await verify(prepared?.expected||[],key);
    console.log('PASS: production schema and optional encrypted synthetic snapshot readback. readyForCases=false. No real case migration certified.');
  }finally{if(directory)await rm(directory,{recursive:true,force:true});}
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(error=>{
  // No provider stderr, SQL, identifiers, plaintext, key or token in failure output.
  const code=/^[A-Z][A-Z0-9_]{3,80}$/.test(error?.message||'')?error.message:'UNCLASSIFIED';
  console.error('PRODUCTION_MIGRATION_FAILED '+code+': stop; retain the source export; do not retry an occupied target or disable immutable guards.');process.exitCode=1;
});
