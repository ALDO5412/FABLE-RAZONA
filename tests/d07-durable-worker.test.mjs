import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import miniflare from 'miniflare';
const {Miniflare,convertV4MiniflareOptions}=miniflare;
const script=(await build({entryPoints:['d07-storage-worker/src/index.ts'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'})).outputFiles[0].text;
const key='synthetic-d07-storage-token-at-least-32-bytes';
function runtime(root){return new Miniflare(convertV4MiniflareOptions({name:'durable-storage',modules:true,compatibilityDate:'2026-10-01',cf:false,resourcePersistencePath:root,script,bindings:{D07_STORAGE_TOKEN:key},durableObjects:{D07_OBJECTS:{className:'D07StorageObject',useSQLite:true}},outboundService:async()=>{throw Error('Network forbidden');}}));}
const file='TEST-DURABLE-FILE';
const envelope=op=>({schema_version:1,case_id:'FABLE-TEST-DURABLE-2026',state_id:'TEST-DURABLE-STATE',logical_revision:1,revision_before:0,native_revision_before:null,operation_id:op,actor_sub:'TEST-OWNER',request_sha256:'a'.repeat(64),created_at:'2026-10-23T00:00:00Z',updated_at:'2026-10-23T00:00:00Z',content:{value:'synthetic:durable'},seal:'synthetic-seal'});
const write=op=>({method:'write',file_id:file,expected_native_revision:null,bytes_base64:Buffer.from(JSON.stringify(envelope(op))).toString('base64')});
const rpc=(mf,body,secret=key)=>mf.dispatchFetch('https://d07-storage.internal/rpc',{method:'POST',headers:{authorization:'Bearer '+secret},body:JSON.stringify(body)});
test('D07 real SQLite Durable Object persists exact bytes across runtime replacement and CAS admits one writer',async()=>{
 const root=await mkdtemp(resolve('.test-build','d07-durable-'));let mf=runtime(root);
 try{
  const responses=await Promise.all([rpc(mf,write('TEST-DURABLE-OPERATION-001')),rpc(mf,write('TEST-DURABLE-OPERATION-002'))]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  const saved=await responses.find(r=>r.status===200).json();assert.equal(saved.capabilities.kind,'CLOUDFLARE_DURABLE_OBJECT');
  await mf.dispose();mf=runtime(root);
  const response=await rpc(mf,{method:'read',file_id:file});assert.equal(response.status,200);
  assert.deepEqual((await response.json()).data,saved.data);
  assert.equal((await rpc(mf,write('TEST-DURABLE-OPERATION-003'))).status,409);
 }finally{await mf.dispose();await rm(root,{recursive:true,force:true});}
});
test('D07 private gateway rejects unauthenticated, non-TEST and malformed mutations',async()=>{
 const root=await mkdtemp(resolve('.test-build','d07-durable-deny-')),mf=runtime(root);
 try{
  assert.equal((await rpc(mf,write('TEST-DURABLE-OPERATION-001'),'wrong')).status,401);
  assert.equal((await rpc(mf,{method:'read',file_id:'REAL-CASE'})).status,400);
  assert.equal((await rpc(mf,{...write('TEST-DURABLE-OPERATION-001'),bytes_base64:'not base64'})).status,400);
  const response=await rpc(mf,{method:'read',file_id:file});assert.equal((await response.json()).data,null);
 }finally{await mf.dispose();await rm(root,{recursive:true,force:true});}
});
