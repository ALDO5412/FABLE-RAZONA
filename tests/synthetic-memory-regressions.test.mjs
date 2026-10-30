import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const candidates=['.test-build/synthetic-memory.js','.test-build/src/synthetic-memory.js'];
const modulePath=candidates.find(p=>existsSync(resolve(p)));
assert.ok(modulePath,'Compiled synthetic-memory module missing (npm test must compile TS first)');
const { syntheticMemory }=await import(pathToFileURL(resolve(modulePath)).href);

function fixture(){
 const cases=new Set(['TEST-FABLE-001','TEST-FABLE-002']);
 const rows=new Map(); const operations=new Map(); const audit=[];
 const db={prepare(sql){
  const args=[];
  return {bind(...a){args.push(...a);return this;},
   async first(){
    if(sql.startsWith('SELECT request_sha256'))return operations.get(args[0])??null;
    if(sql.includes('FROM cases'))return cases.has(args[0])?{case_id:args[0]}:null;
    if(sql.includes('FROM case_states'))return rows.get(args[0]+'|'+args[1])??null;
    throw Error('Unexpected SELECT '+sql);
   },
   async run(){
    if(sql.startsWith('INSERT INTO synthetic_operations')){
     const [operation,cid,sid,expected,request_sha256,payload_json,payload_sha256,result_json]=args;
     if(operations.has(operation))return {meta:{changes:0}};
     const k=cid+'|'+sid,old=rows.get(k);
     if((expected===0&&old)||(expected>0&&old?.version!==expected))throw Error('VERSION_CONFLICT');
     rows.set(k,{version:expected+1,payload_json,payload_sha256,updated_at:'2026-10-22T00:00:00Z'});
     operations.set(operation,{request_sha256,result_json});
     audit.push({case_id:cid,state_id:sid,action:expected===0?'CASE_STATE_CREATED':'CASE_STATE_UPDATED'});
     return {meta:{changes:1}};
    }
    if(sql.startsWith('INSERT OR IGNORE INTO case_states')){
     const [cid,sid,payload_json,payload_sha256]=args, k=cid+'|'+sid;
     if(rows.has(k))return {meta:{changes:0}};
     rows.set(k,{version:1,payload_json,payload_sha256,updated_at:'2026-10-21T00:00:00Z'});
     audit.push({case_id:cid,state_id:sid,action:'CASE_STATE_CREATED'});
     return {meta:{changes:1}};
    }
    if(sql.startsWith('UPDATE case_states')){
     const [version,payload_json,payload_sha256,cid,sid,expected]=args,k=cid+'|'+sid,old=rows.get(k);
     if(!old || old.version!==expected)return {meta:{changes:0}};
     rows.set(k,{version,payload_json,payload_sha256,updated_at:'2026-10-21T00:00:00Z'});
     audit.push({case_id:cid,state_id:sid,action:'CASE_STATE_UPDATED'});
     return {meta:{changes:1}};
    }
    throw Error('Unexpected DML '+sql);
   }
  };
 }};
 return {env:{FABLE_DB:db,ENCRYPTION_MASTER_KEY:"11".repeat(32),ENABLE_SYNTHETIC_TESTS:'true'},rows,audit,cases};
}
async function invoke(env, method='GET',case_id='TEST-FABLE-001',state_id='TEST-STATE-001',body){
 const url=new URL('https://staging.example/api/tests/synthetic-memory');
 url.searchParams.set('case_id',case_id);url.searchParams.set('state_id',state_id);
 const res=await syntheticMemory(new Request(url,{method, ...(body?{headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})}),env);
 return {status:res.status,json:await res.json()};
}
let operationCounter=0;
const write=(cid,sid,value,expected_version)=>({case_id:cid,state_id:sid,value,expected_version,operation_id:`TEST-MOCK-${String(++operationCounter).padStart(12,"0")}`});

test('fail closed when synthetic tests disabled or D1 unavailable',async()=>{
 const f=fixture();
 assert.equal((await invoke({...f.env,ENABLE_SYNTHETIC_TESTS:'false'})).json.error,'DISABLED');
 assert.equal((await invoke({ENCRYPTION_MASTER_KEY:"11".repeat(32),ENABLE_SYNTHETIC_TESTS:'true'})).json.error,'D1_BINDING_MISSING');
});
test('invalid identifiers, unknown cases, and real-looking payloads rejected',async()=>{
 const f=fixture();
 assert.equal((await invoke(f.env,'GET','RE1010','TEST-STATE-001')).status,400);
 assert.equal((await invoke(f.env,'POST',undefined,undefined,write('TEST-NONEXISTENT','TEST-STATE-001','synthetic:ok',0))).status,404);
 assert.equal((await invoke(f.env,'POST',undefined,undefined,write('TEST-FABLE-001','TEST-STATE-001','real confidential information',0))).status,400);
 assert.equal((await invoke(f.env,'POST',undefined,undefined,write('TEST-FABLE-001','TEST-STATE-001','synthetic:ok',-1))).status,400);
});
test('create, read and isolate two independent synthetic cases',async()=>{
 const f=fixture(),a='TEST-STATE-001',b='TEST-STATE-002';
 assert.equal((await invoke(f.env,'POST',undefined,undefined,write('TEST-FABLE-001',a,'synthetic:case one',0))).status,200);
 assert.equal((await invoke(f.env,'POST',undefined,undefined,write('TEST-FABLE-002',b,'synthetic:case two',0))).status,200);
 const one=await invoke(f.env,'GET','TEST-FABLE-001',a),two=await invoke(f.env,'GET','TEST-FABLE-002',b);
 assert.equal(one.json.value,'synthetic:case one');
 assert.equal(two.json.value,'synthetic:case two');
 assert.equal((await invoke(f.env,'GET','TEST-FABLE-001',b)).status,404);
 assert.equal((await invoke(f.env,'GET','TEST-FABLE-002',a)).status,404);
 assert.deepEqual(f.audit.map(e=>e.case_id),['TEST-FABLE-001','TEST-FABLE-002']);
});
test('optimistic versions reject collisions and accept valid update',async()=>{
 const f=fixture(),w=write('TEST-FABLE-001','TEST-STATE-001','synthetic:v1',0);
 assert.equal((await invoke(f.env,'POST',undefined,undefined,w)).json.version,1);
 assert.equal((await invoke(f.env,'POST',undefined,undefined,w)).status,200);
 assert.equal((await invoke(f.env,'POST',undefined,undefined,{...w,operation_id:'TEST-UPDATE-002',value:'synthetic:v2',expected_version:1})).json.version,2);
 assert.equal((await invoke(f.env,'POST',undefined,undefined,{...w,operation_id:'TEST-STALE-003',value:'synthetic:stale',expected_version:1})).status,409);
 assert.equal((await invoke(f.env)).json.value,'synthetic:v2');
 assert.deepEqual(f.audit.map(e=>e.action),['CASE_STATE_CREATED','CASE_STATE_UPDATED']);
});
test('tampered stored JSON or checksum cannot be returned',async()=>{
 const f=fixture();
 await invoke(f.env,'POST',undefined,undefined,write('TEST-FABLE-001','TEST-STATE-001','synthetic:original',0));
 const record=f.rows.get('TEST-FABLE-001|TEST-STATE-001');
 assert.match(record.payload_sha256,/^[a-f0-9]{64}$/);
 record.payload_json='"synthetic:tampered"';
 let result=await invoke(f.env);
 assert.equal(result.status,409);assert.equal(result.json.error,'INTEGRITY_MISMATCH');
 record.payload_json='"synthetic:original"';record.payload_sha256='PENDIENTE_SHA256';
 result=await invoke(f.env);
 assert.equal(result.status,409);assert.equal(result.json.error,'INTEGRITY_MISMATCH');
});

