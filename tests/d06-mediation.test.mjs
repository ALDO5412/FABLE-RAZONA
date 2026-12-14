import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHmac,createHash} from 'node:crypto';
import {mediate,requestDigest,D06_POLICY_VERSION,D06_POLICY_SHA256,D06_VERIFIER_VERSION} from '../.test-build/d06-mediation.js';
const sub='TEST-OWNER-SUB';
const request=(token='synthetic-receipt',body='synthetic:body')=>new Request('https://synthetic.invalid/api/tests/synthetic-memory',{
 method:'POST',headers:token?{'x-fable-verification':token,'content-type':'application/json'}:{},body});
const binding=fn=>({D06_VERIFIER:{fetch:async req=>fn(await req.json())}});
const pass=context=>Response.json({status:'PASS',...context,memory_authorization:{case_id:'TEST-D06-2026',permissions:['MEMORY_WRITE'],issued_at:Date.now()/1000-1,expires_at:Date.now()/1000+30}});
test('D06 rejects missing token before contacting verifier',async()=>{
 let calls=0;const r=await mediate(request(null),binding(()=>{calls++;return pass({});}),sub);
 assert.equal(r.status,403);assert.equal(calls,0);
});
test('D06 rejects absent host binding and forged PASS objects',async()=>{
 assert.equal((await mediate(request(),{},sub)).status,403);
 assert.equal((await mediate(request(),binding(()=>Response.json({status:'PASS'})),sub)).status,403);
});
test('D06 rejects obsolete policy, policy bytes and verifier version',async()=>{
 for(const changed of [{policy_version:'old'},{policy_sha256:'0'.repeat(64)},{verifier_version:'old'}])
  assert.equal((await mediate(request(),binding(c=>pass({...c,...changed})),sub)).status,403);
});
test('D06 verifier outage, internal error, redirect and malformed response fail closed',async()=>{
 for(const fn of [()=>{throw Error('offline');},()=>new Response('',{status:500}),()=>new Response('',{status:302,headers:{location:'https://untrusted.invalid'}}),()=>new Response('not json'),()=>Response.json({status:'FAIL'})])
  assert.equal((await mediate(request(),binding(fn),sub)).status,403);
});
test('D06 timeout and stalled response body fail closed',async()=>{
 for(const fn of [()=>new Promise(()=>{}),()=>new Response(new ReadableStream({start(){}}))]) {
  const start=Date.now();assert.equal((await mediate(request(),binding(fn),sub)).status,403);
  assert.ok(Date.now()-start<4000);
 }
});
test('D06 binds principal, nonce, URL, headers and body; preserves downstream body',async()=>{
 for(const changed of [{principal_sub:'other'},{nonce:'replayed'},{request_sha256:'0'.repeat(64)}])
  assert.equal((await mediate(request(),binding(c=>pass({...c,...changed})),sub)).status,403);
 const req=request();assert.equal((await mediate(req,binding(pass),sub)).memory_authorization.case_id,'TEST-D06-2026');assert.equal(await req.text(),'synthetic:body');
 assert.notEqual(await requestDigest(request()),await requestDigest(request('synthetic-receipt','changed')));
 const altered=request();altered.headers.set('origin','https://other.invalid');
 assert.notEqual(await requestDigest(request()),await requestDigest(altered));
});
// Real Python FableGuard through the adapter, no network or case data.
const signingKey='synthetic-host-signing-key-32-bytes-minimum';
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)):v);
function token(context,overrides={}) {
 const now=Date.now()/1000,output={claims:[]};
 const payload={...context,issued_at:now-1,expires_at:now+30,memory_authorization:{case_id:'TEST-D06-2026',permissions:['MEMORY_WRITE'],issued_at:now-1,expires_at:now+30},envelope:{case_id:'TEST-D06-2026',state_id:'TEST-STATE',action_type:'ANALISIS',release_status:'CANDIDATE',product_hash:'a'.repeat(64),output,output_sha256:createHash('sha256').update(canonical(output)).digest('hex')},...overrides};
 delete payload.nonce;delete payload.token;
 return JSON.stringify({payload,signature:createHmac('sha256',signingKey).update(canonical(payload)).digest('hex')});
}
function pythonVerify(context) {
 const run=spawnSync(process.env.D06_PYTHON||'python',['-m','fable_runtime.mediation'],{
  cwd:'plugin-candidate/runtime',encoding:'utf8',input:JSON.stringify(context),timeout:5000,
  env:{...process.env,D06_SIGNING_KEY:signingKey,D06_REVIEWER_KEY:''}});
 assert.equal(run.status,0,run.stderr||run.error?.message);return JSON.parse(run.stdout);
}
test('D06 executes existing Python verifier; rejects tampering, stale and expired attestations',async()=>{
 const context={request_sha256:await requestDigest(request()),principal_sub:sub,nonce:'test-nonce',policy_version:D06_POLICY_VERSION,policy_sha256:D06_POLICY_SHA256,verifier_version:D06_VERIFIER_VERSION};
 assert.equal(pythonVerify({...context,token:token(context)}).status,'PASS');
 for(const overrides of [{expires_at:0},{policy_version:'old'},{principal_sub:'other'},{envelope:{action_type:'UNKNOWN'}}])
  assert.equal(pythonVerify({...context,token:token(context,overrides)}).status,'FAIL');
 const signed=JSON.parse(token(context));signed.signature='0'.repeat(64);
 assert.equal(pythonVerify({...context,token:JSON.stringify(signed)}).status,'FAIL');
 assert.equal(pythonVerify({...context,policy_version:'old',token:token(context)}).status,'FAIL');
 const req=request(token(context));
 assert.equal((await mediate(req,binding(c=>Response.json(pythonVerify(c))),sub)).memory_authorization.case_id,'TEST-D06-2026');
});
