import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import miniflare from 'miniflare';
import {pythonHost,attestation,transportKey} from './fixtures/d06-python-host.mjs';
import {D06_POLICY_VERSION,D06_POLICY_SHA256,D06_VERIFIER_VERSION} from '../.test-build/d06-mediation.js';
const {Miniflare,convertV4MiniflareOptions}=miniflare;
const bundle=async entry=>(await build({entryPoints:[entry],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'})).outputFiles[0].text;
const front=(await build({stdin:{contents:`import {mediate,requestDigest} from './src/d06-mediation.ts'; import {handleD07Memory} from './src/d07-memory.ts'; export default {async fetch(r,e){if(new URL(r.url).pathname==='/digest')return Response.json({hash:await requestDigest(new Request(r.url.replace('/digest','/api/d07/memory'),r))}); const denied=await mediate(r,e,'TEST-OWNER');return denied||handleD07Memory(r,e,'TEST-OWNER');}};`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'})).outputFiles[0].text;
const bridgeKey='synthetic-services-bridge-key-at-least-32-bytes',storageKey='synthetic-services-storage-key-at-least-32-bytes';
const ref={case_id:'FABLE-TEST-SERVICES-2026',state_id:'TEST-SERVICES-STATE'};

test('real workerd service bindings traverse D06 Python and D07 SQLite; immutable receipts survive restart',async()=>{
 const root=await mkdtemp(resolve('.test-build','real-services-')),host=await pythonHost();
 const bridge=await bundle('d06-bridge-worker/src/index.ts'),storage=await bundle('d07-storage-worker/src/index.ts');
 let offline=false,calls=0,mf;
 const start=()=>new Miniflare(convertV4MiniflareOptions({cf:false,resourcePersistencePath:root,workers:[
  {name:'front',modules:true,compatibilityDate:'2026-10-01',script:front,bindings:{D06_BRIDGE_TOKEN:bridgeKey,D07_STORAGE_TOKEN:storageKey,D07_RECEIPT_KEY:'synthetic-services-receipt-key-at-least-32-bytes',D07_CASE_ACL:JSON.stringify([{...ref,file_id:'TEST-SERVICES-FILE',principals:['TEST-OWNER']}])},serviceBindings:{D06_VERIFIER:'bridge',D07_STORAGE:'storage'}},
  {name:'bridge',modules:true,compatibilityDate:'2026-10-01',script:bridge,d1Databases:{D06_NONCES:'real-services-nonces'},bindings:{D06_BRIDGE_TOKEN:bridgeKey,PYTHON_VERIFIER_URL:'https://python.synthetic.invalid/verify',PYTHON_VERIFIER_TOKEN:transportKey},outboundService:async r=>{calls++;if(offline)throw Error('offline');assert.equal(r.url,'https://python.synthetic.invalid/verify');return fetch(host.url,{method:'POST',headers:{authorization:r.headers.get('authorization'),'content-type':'application/json'},body:await r.text(),redirect:'manual'});}},
  {name:'storage',modules:true,compatibilityDate:'2026-10-01',script:storage,bindings:{D07_STORAGE_TOKEN:storageKey},durableObjects:{D07_OBJECTS:{className:'D07StorageObject',useSQLite:true}},outboundService:()=>{throw Error('unexpected network');}}
 ]}));
 const input={...ref,operation_id:'TEST-SERVICES-OPERATION-001',expected_revision:0,expected_native_revision:null,content:{objective:'synthetic:real services'}};
 async function call(body){
  const query=body?'':'?'+new URLSearchParams(ref),options={method:body?'POST':'GET',headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined};
  // Ask a test-only entrypoint to hash the exact workerd request. No issuer is exposed by the production Worker.
  const digest=await mf.dispatchFetch('https://services.synthetic.invalid/digest'+query,options);
  const context={request_sha256:(await digest.json()).hash,principal_sub:'TEST-OWNER',policy_version:D06_POLICY_VERSION,policy_sha256:D06_POLICY_SHA256,verifier_version:D06_VERIFIER_VERSION};
  return mf.dispatchFetch('https://services.synthetic.invalid/api/d07/memory'+query,{...options,headers:{...options.headers,'x-fable-verification':attestation(context)}});
 }
 try{
  mf=start();await (await mf.getD1Database("D06_NONCES","bridge")).exec("CREATE TABLE IF NOT EXISTS d06_nonces(nonce_hash TEXT PRIMARY KEY,expires_at REAL NOT NULL)");const response=await call(input),saved=await response.json();assert.equal(response.status,200,JSON.stringify(saved));
  assert.equal(saved.receipt.payload.storage_kind,'CLOUDFLARE_DURABLE_OBJECT');assert.equal(saved.receipt.payload.status,'PASS_READBACK');
  await mf.dispose();mf=start();
  const read=await call(),loaded=await read.json();assert.equal(read.status,200,JSON.stringify(loaded));assert.deepEqual(loaded.receipt,saved.receipt);
  const retry=await call(input);assert.equal(retry.status,200);assert.deepEqual((await retry.json()).receipt,saved.receipt);
  assert.equal((await call({...input,content:{objective:'synthetic:changed'}})).status,409);
  const gateway=await mf.getWorker('storage');
  const mutate=await gateway.fetch('https://d07-storage.internal/rpc',{method:'POST',headers:{authorization:'Bearer '+storageKey},body:JSON.stringify({method:'receipt.create',file_id:'TEST-SERVICES-FILE',operation_id:input.operation_id,receipt:{...saved.receipt,signature:'changed'}})});assert.equal(mutate.status,409);
  offline=true;assert.equal((await call({...input,operation_id:'TEST-SERVICES-OPERATION-002'})).status,403);offline=false;
  const final=await call();assert.equal(final.status,200);assert.deepEqual((await final.json()).receipt,saved.receipt);assert.equal(calls,6);
 }finally{if(mf)await mf.dispose();await host.close();await rm(root,{recursive:true,force:true});}
});
