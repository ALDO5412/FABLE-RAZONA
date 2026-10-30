#!/usr/bin/env node
import {createHash, randomUUID, webcrypto} from "node:crypto";
import {readFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";

const CONFIG="wrangler.production.toml";
const DATABASE="FABLE_DB";
const MAX_INPUT_BYTES=16*1024*1024;
const encoder=new TextEncoder();

function fail(message){console.error(`migrate-production: ${message}`);process.exit(1);}
function runWrangler(args,{input}={}){
  const result=spawnSync(process.platform==="win32"?"npx.cmd":"npx",["wrangler",...args],{
    encoding:"utf8",input,stdio:input===undefined?"inherit":["pipe","inherit","inherit"]
  });
  if(result.error)throw result.error;
  if(result.status!==0)throw new Error(`wrangler exited with ${result.status}`);
}
function sqlText(value){return `'${String(value).replaceAll("'","''")}'`;}
function rawKey(secret){
  if(/^[a-fA-F0-9]{64}$/.test(secret))return Buffer.from(secret,"hex");
  const bytes=Buffer.from(secret,"base64");
  if(bytes.length!==32||bytes.toString("base64").replace(/=+$/,'')!==secret.replace(/=+$/,''))throw new Error("ENCRYPTION_MASTER_KEY must encode exactly 32 bytes");
  return bytes;
}
async function sealAtRest(value,keyBytes,context){
  const key=await webcrypto.subtle.importKey("raw",keyBytes,"AES-GCM",false,["encrypt"]);
  const iv=webcrypto.getRandomValues(new Uint8Array(12));
  const data=await webcrypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode(`FABLE:at-rest:v1:${context}`),tagLength:128},key,encoder.encode(JSON.stringify(value)));
  return JSON.stringify({v:1,alg:"A256GCM",iv:Buffer.from(iv).toString("base64"),data:Buffer.from(data).toString("base64")});
}
const sha256=value=>createHash("sha256").update(value).digest("hex");

async function loadLegacy(path){
  const bytes=await readFile(path);
  if(bytes.length>MAX_INPUT_BYTES)throw new Error("legacy export exceeds 16 MiB");
  const parsed=JSON.parse(bytes.toString("utf8"));
  if(!parsed||!Array.isArray(parsed.cases)||!Array.isArray(parsed.case_states))throw new Error("legacy export must contain cases[] and case_states[]");
  return parsed;
}

async function importLegacy(path,keyBytes){
  const legacy=await loadLegacy(path);
  const statements=["PRAGMA foreign_keys=ON;"];
  for(const row of legacy.cases){
    if(!row||typeof row.case_id!=="string"||!/^[A-Za-z0-9_-]{8,128}$/.test(row.case_id))throw new Error("invalid legacy case_id");
    if(!["synthetic","disabled"].includes(row.status))throw new Error(`unsupported status for ${row.case_id}; current schema is synthetic-only`);
    statements.push(`INSERT OR IGNORE INTO cases(case_id,created_at,status) VALUES(${sqlText(row.case_id)},${sqlText(row.created_at||new Date().toISOString())},${sqlText(row.status)});`);
  }
  for(const row of legacy.case_states){
    if(!row||typeof row.case_id!=="string"||typeof row.state_id!=="string")throw new Error("invalid legacy state identity");
    if(row.version!==1)throw new Error(`cannot safely flatten ${row.case_id}/${row.state_id} version ${row.version}; export a reviewed v1 snapshot`);
    let value;try{value=JSON.parse(row.payload_json);}catch{value=row.payload_json;}
    const payload=await sealAtRest(value,keyBytes,`D1:state:${row.case_id}:${row.state_id}:1`);
    const operation=`MIGRATION-${randomUUID().toUpperCase()}`;
    const actor=await sealAtRest("PRODUCTION_MIGRATION",keyBytes,`D1:actor:${operation}`);
    const receipt=await sealAtRest({ok:true,operation_id:operation,actor_sub:"PRODUCTION_MIGRATION",case_id:row.case_id,state_id:row.state_id,version:1,payload_sha256:sha256(payload)},keyBytes,`D1:receipt:${operation}`);
    statements.push(`INSERT INTO synthetic_operations(operation_id,actor_sub,case_id,state_id,expected_version,request_sha256,payload_json,payload_sha256,result_json) VALUES(${sqlText(operation)},${sqlText(actor)},${sqlText(row.case_id)},${sqlText(row.state_id)},0,${sqlText(sha256(JSON.stringify([row.case_id,row.state_id,value])))},${sqlText(payload)},${sqlText(sha256(payload))},${sqlText(receipt)});`);
  }
  const sql=statements.join("\n");
  runWrangler(["d1","execute",DATABASE,"--remote","--config",CONFIG,"--command",sql]);
}

const args=process.argv.slice(2);
const sourceIndex=args.indexOf("--legacy-json");
const legacyPath=sourceIndex>=0?args[sourceIndex+1]:null;
if(sourceIndex>=0&&!legacyPath)fail("--legacy-json requires a path");
const secret=process.env.ENCRYPTION_MASTER_KEY;
if(!secret)fail("ENCRYPTION_MASTER_KEY is required (32-byte base64 or the runtime-compatible 64-character hex form)");

try{
  const keyBytes=rawKey(secret);
  console.log("Applying production D1 migrations...");
  runWrangler(["d1","migrations","apply",DATABASE,"--remote","--config",CONFIG]);
  if(legacyPath){
    console.log("Encrypting and importing reviewed legacy records...");
    await importLegacy(legacyPath,keyBytes);
  }else console.log("No legacy export supplied; schema migration only.");
  console.log("Production migration completed.");
}catch(error){fail(error instanceof Error?error.message:String(error));}
