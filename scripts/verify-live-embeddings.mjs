import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const token=process.env.CLOUDFLARE_API_TOKEN;
if(!token)throw Error('ACCESS_BLOCKED: CLOUDFLARE_API_TOKEN absent');
const account=process.env.CLOUDFLARE_ACCOUNT_ID;
assert.match(account||'',/^[a-f0-9]{32}$/);
const model='@cf/baai/bge-small-en-v1.5';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const texts=['medical research and clinical trials','medical research and clinical trials','mountain bicycle repair'];
async function infer(text){
 const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+'/ai/run/'+model,{method:'POST',redirect:'error',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({text:[text]}),signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw Error('INFERENCE_HTTP_'+r.status);
 const j=await r.json();
 if(j.success!==true)throw Error('PROVIDER_REJECTED');
 const v=j.result?.data?.[0];
 assert.ok(Array.isArray(v)&&v.length===384&&v.every(Number.isFinite));
 console.log(JSON.stringify({model,status:r.status,input_sha256:hash(text),vector_sha256:hash(v),dimensions:v.length,request_id:r.headers.get('cf-ray')}));
 return v;
}
const [a,b,c]=await Promise.all(texts.map(infer));
const cos=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0)/(Math.hypot(...x)*Math.hypot(...y));
const repeat=cos(a,b),different=cos(a,c);
assert.ok(repeat>0.999&&repeat>different);
console.log(JSON.stringify({real_inference:true,repeat_similarity:repeat,unrelated_similarity:different}));

 // Independent partial PROV-03: real REST inference via host adapter, canonical local D1.
 // No mocked D06, no claim of authenticated HTTP entrypoint or native AI binding.
const {getPlatformProxy}=await import('wrangler');
const {mkdtemp,readFile,rm}=await import('node:fs/promises');
const {join}=await import('node:path');
const {tmpdir}=await import('node:os');
const {createHmac,randomBytes}=await import('node:crypto');
const {saveProviderEmbedding,load}=await import('../.test-build/memory-v2/service.js');
const dir=await mkdtemp(join(tmpdir(),'fable-real-prov-'));
const secret=randomBytes(32).toString('hex');
const principal={sub:'synthetic-ci-provider-check'};
const other={sub:'synthetic-ci-denied'};
const case_id='TEST-CASE-LIVE1',state_id='TEST-SEM-LIVE1',operation_id='TEST-OP-LIVE-PROV1';
const text='synthetic:medical research and clinical trials';
const rawHash=x=>createHash('sha256').update(x,'utf8').digest('hex');
const open=()=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path:dir},remoteBindings:false});
let proxy, calls=0, providerVector;
const env=()=>({DB:proxy.env.DB,RECEIPT_SECRET:secret,MEMORY_V2_TEST_ONLY:'true',AI:{run:async(m,input)=>{
 assert.equal(m,model);assert.deepEqual(input.text,[text.slice(10)]);
 calls++;
 providerVector=await infer(input.text[0]);
 return {data:[providerVector]};
}}});
try{
 proxy=await open();
 const sql=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(x=>!x.trimStart().startsWith('--')).join('\n');
 for(const statement of sql.split(/;\s*\n/).map(x=>x.trim()).filter(Boolean))await proxy.env.DB.prepare(statement.replace(/;$/,'')).run();
 await proxy.env.DB.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(case_id).run();
 await proxy.env.DB.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(case_id,principal.sub).run();
 const cmd={case_id,state_id,operation_id,expected_revision:0};
 await assert.rejects(saveProviderEmbedding(env(),other,cmd,text),/ACCESS_DENIED/);assert.equal(calls,0);
 const result=await saveProviderEmbedding(env(),principal,cmd,text);assert.equal(calls,1);
 const receipt=result.receipt;
 const canon=JSON.stringify([receipt.schema,receipt.case_id,receipt.state_id,receipt.operation_id,receipt.actor_sub,receipt.expected_revision,receipt.revision,receipt.payload_sha256]);
 assert.equal(receipt.mac,createHmac('sha256',secret).update(canon).digest('hex'));
 const row=await proxy.env.DB.prepare('SELECT payload_json,receipt_mac FROM operations WHERE operation_id=?').bind(operation_id).first();
 assert.match(row.payload_json,/^v1:[a-f0-9]{24}:[a-f0-9]+$/);assert.equal(row.receipt_mac,receipt.mac);
 await proxy.dispose();proxy=null;proxy=await open();
 const restored=await load(env(),principal,case_id,state_id);
 assert.deepEqual(restored.receipt,receipt);assert.equal(restored.provenance_type,'PROVIDER_OBSERVED');
 const payload=JSON.parse(restored.value.slice('synthetic:embedding:'.length));
 assert.equal(payload.provenance.input_sha256,rawHash(text.slice(10)));
 assert.equal(payload.provenance.vector_sha256,hash(providerVector));
 assert.deepEqual(payload.embedding.vector,providerVector);
 assert.equal(receipt.payload_sha256,hash(restored.value));
 assert.equal((await saveProviderEmbedding(env(),principal,cmd,text)).replayed,true);assert.equal(calls,1);
 assert.equal((await proxy.env.DB.prepare('SELECT count(*) AS n FROM operations').first()).n,1);
 console.log(JSON.stringify({check:'PROV-03_REAL_PROVIDER_LOCAL_PERSISTENCE',status:'PASS',provider:'CLOUDFLARE_REST',identity:'SYNTHETIC_SERVICE_PRINCIPAL',d06:'NOT_EXERCISED',native_binding:false,remote_d1:false,encrypted_restart:true,receipt_hmac_verified:true,input_sha256:payload.provenance.input_sha256,vector_sha256:payload.provenance.vector_sha256,payload_sha256:receipt.payload_sha256,dimensions:providerVector.length,provider_calls:calls}));
}finally{if(proxy)await proxy.dispose();await rm(dir,{recursive:true,force:true})}
