import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {GoogleDriveMemoryStorage} from '../src/d07-google-drive.mjs';
import {sealAtRest} from '../src/at-rest.js';
// No network: real gateway and real adapter, simulated transport and OAuth.
const real=new URL('../src/d07-google-drive.mjs',import.meta.url).pathname;
const modules={
 './d07-google-drive.mjs':`export {GoogleDriveMemoryStorage,DriveStorageError,validDocsTabId} from ${JSON.stringify(real)}; export class GoogleDriveTransport {constructor(){return globalThis.__h02Transport;}}`,
 './google-drive.js':"export async function getGoogleDriveAccessToken(){throw Error('NO_REMOTE_OAUTH');}"
};
const built=await build({entryPoints:['src/d07-drive-gateway.ts'],bundle:true,write:false,platform:'node',format:'esm',target:'es2022',plugins:[{name:'offline',setup(b){b.onResolve({filter:/.*/},a=>Object.hasOwn(modules,a.path)?{path:a.path,namespace:'offline'}:undefined);b.onLoad({filter:/.*/,namespace:'offline'},a=>({contents:modules[a.path],loader:'js',resolveDir:process.cwd()}));}}]});
const {handleD07Drive}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
const origin='https://fable-razona-staging.aldofloresp.workers.dev'; // URL string only; no HTTP
const binding={case_id:'TEST-H02',state_id:'TEST-STATE',file_id:'synthetic-doc',tab_id:'tab-1',actor_sub:'TEST-OWNER'};
const keys={alpha:{status:'active',material:'31'.repeat(32)},beta:{status:'rotating',material:'42'.repeat(32)}};
const row={case_id:binding.case_id,state_id:binding.state_id,file_id:binding.file_id,tab_id:binding.tab_id,storage_kind:'GOOGLE_DRIVE',principals:[binding.actor_sub],at_rest:true,algorithm:'A256GCM',key_id:'alpha',status:'active'};
const secret='synthetic-receipt-secret-32-characters';
const receiptKey=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const env=(r=row)=>({D07_STORAGE_KIND:'GOOGLE_DRIVE',D07_DRIVE_POLICY:'TEST_DRIVE_DOCS_V1',GOOGLE_OAUTH_ORIGIN:origin,D07_MEMORY_ENCRYPTION_KEY:'22'.repeat(32),D07_ENCRYPTION_KEYRING:JSON.stringify(keys),D07_RECEIPT_KEY:secret,GOOGLE_CLIENT_ID:'synthetic-client',GOOGLE_CLIENT_SECRET:'synthetic-secret',D07_GOOGLE_ACCESS_SUB:binding.actor_sub,FABLE_AUTH_KV:{get:async()=>null,put:async()=>{},delete:async()=>{}},D07_CASE_ACL:JSON.stringify([r])});
function fixture(){
 const state={text:'',revision:1,receipts:new Map(),batches:0};
 const transport={
 async metadata(id){return {id,mimeType:'application/vnd.google-apps.document',trashed:false,capabilities:{canEdit:true}};},
 async doc(id){return {documentId:id,revisionId:'rev-'+state.revision,tabs:[{tabProperties:{tabId:binding.tab_id},documentTab:{body:{content:[{paragraph:{elements:[{startIndex:1,endIndex:state.text.length+2,textRun:{content:state.text+'\n'}}]}}]}}}]};},
 async batch(id,body){assert.equal(body.writeControl.requiredRevisionId,'rev-'+state.revision);state.text=body.requests.find(r=>r.insertText).insertText.text;state.revision++;state.batches++;},
 async reserveReceipt(){return 'synthetic-receipt-1';},
 async receipt(id){return state.receipts.get(id)??null;},
 async createReceipt(id,receipt){state.receipts.set(id,receipt);}
 };return {state,transport};
}
const url=origin+'/?case_id=TEST-H02&state_id=TEST-STATE';
async function gateway(req,e){const r=await handleD07Drive(req,e,binding.actor_sub);return {status:r.status,body:await r.json()};}
test('H02 continuous gateway key_id real adapter persisted AES-GCM readback and wrong key rejection',async()=>{
 const {state,transport}=fixture();globalThis.__h02Transport=transport;
 const initial={schema_version:2,case_id:binding.case_id,state_id:binding.state_id,logical_revision:0,created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-01T00:00:00Z',operations:[],content:{marker:'INITIAL-SYNTHETIC'}};
 const adapter=new GoogleDriveMemoryStorage({transport,binding,receiptKey,encryptionKey:keys.alpha.material});
 state.text=await sealAtRest(initial,keys.alpha.material,adapter.encryptionContext());
 const payload={case_id:binding.case_id,state_id:binding.state_id,operation_id:'synthetic-op-1',expected_revision:0,expected_native_revision:'rev-1',content:{marker:'H02-SYNTHETIC-PLAINTEXT-MARKER'}};
 const written=await gateway(new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}),env());
 assert.equal(written.status,200,JSON.stringify(written));assert.equal(written.body.receipt.payload.status,'PASS_READBACK');
 assert.equal(JSON.parse(state.text).alg,'A256GCM');assert.ok(!state.text.includes('H02-SYNTHETIC-PLAINTEXT-MARKER'));assert.ok(!state.text.includes('INITIAL-SYNTHETIC'));assert.equal(state.batches,1);
 const read=await gateway(new Request(url),env());assert.equal(read.status,200,JSON.stringify(read));assert.deepEqual(read.body.content,payload.content);
 const wrong=await gateway(new Request(url),env({...row,key_id:'beta',status:'rotating'}));
 assert.equal(wrong.status,503);assert.equal(wrong.body.error,'MEMORY_DECRYPTION_FAILED');assert.equal(state.batches,1);
});
