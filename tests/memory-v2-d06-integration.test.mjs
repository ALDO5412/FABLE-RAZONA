import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {issueD06,canonical} from '../scripts/issue_d06.js';
import {mediate} from '../.test-build/memory-v2/mediation.js';
const key='LOCAL_TEST_D06_SIGNING_KEY_0123456789';
const transport='LOCAL_TEST_D06_TRANSPORT_0123456789';
const principal='fixture-sub',case_id='TEST-CASE-0001';
const url='https://test.invalid/v2/memory?case_id='+case_id;
const output={claims:[]};
const envelope={case_id,action_type:'ANALISIS',release_status:'CANDIDATE',product_hash:'a'.repeat(64),output,output_sha256:createHash('sha256').update(canonical(output)).digest('hex')};
const grant={principal_sub:principal,case_id,permissions:['MEMORY_READ']};
const opts={principalSub:principal,envelope,memoryGrant:grant,signingKey:key};
const verify=x=>{const p=spawnSync('python3',['-m','fable_runtime.mediation'],{cwd:'plugin-candidate/runtime',input:JSON.stringify(x),encoding:'utf8',env:{...process.env,D06_SIGNING_KEY:key,PYTHONDONTWRITEBYTECODE:'1'}});assert.equal(p.status,0,p.stderr);return JSON.parse(p.stdout)};
test('D06 signed issuer and actual Python verifier local integration',async()=>{
 const request=new Request(url);const signed=await issueD06(request,opts);
 const req=new Request(url,{headers:{'x-fable-verification':JSON.stringify(signed)}});
 const env={D06_BRIDGE_TOKEN:transport,D06_VERIFIER:{fetch:async r=>Response.json(verify(await r.json()))}};
 assert.equal(await mediate(req,env,principal),null);
 assert.equal((await mediate(req,env,'different'))?.status,403);
 assert.equal((await mediate(new Request(url+'&state_id=TEST-STATE-0001',{headers:req.headers}),env,principal))?.status,403);
 await assert.rejects(issueD06(request,{...opts,memoryGrant:undefined}),/MEMORY_GRANT_REQUIRED/);
 await assert.rejects(issueD06(request,{...opts,memoryGrant:{...grant,permissions:['MEMORY_WRITE']}}),/MEMORY_GRANT_REQUIRED/);
 const tampered=structuredClone(signed);tampered.payload.memory_authorization.permissions=['MEMORY_WRITE'];
 assert.equal((await mediate(new Request(url,{headers:{'x-fable-verification':JSON.stringify(tampered)}}),env,principal))?.status,403);
});

import bridge from '../.bridge-build/d06-bridge-worker/src/index.js';
const upstream='https://python.fixture.invalid/verify';
const upstreamKey='LOCAL_ONLY_PYTHON_TRANSPORT_0123456789';
const bridgeEnv={D06_BRIDGE_TOKEN:transport,PYTHON_VERIFIER_URL:upstream,PYTHON_VERIFIER_TOKEN:upstreamKey};
test('D06 bridge: actual issuer-consumer-bridge-Python chain, local transport boundary',async()=>{
 const original=globalThis.fetch;let calls=0,mode='actual';
 try{
  globalThis.fetch=async (target,init)=>{
   calls++;assert.equal(target,upstream);assert.equal(init.redirect,'manual');
   assert.equal(new Headers(init.headers).get('authorization'),'Bearer '+upstreamKey);
   const input=JSON.parse(init.body);
   const result=verify(input);
   if(mode==='binary')delete result.memory_authorization;
   if(mode==='expired')result.memory_authorization.expires_at=0;
   if(mode==='nonce')result.nonce='wrong';
   if(mode==='timeout')return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}));
   return Response.json(result,{status:result.status==='PASS'?200:403});
  };
  const signed=await issueD06(new Request(url),opts);
  const req=()=>new Request(url,{headers:{'x-fable-verification':JSON.stringify(signed)}});
  const env={D06_BRIDGE_TOKEN:transport,D06_VERIFIER:{fetch:r=>bridge.fetch(r,bridgeEnv)}};
  assert.equal((await bridge.fetch(new Request('https://d06.internal/verify',{method:'POST'}),bridgeEnv)).status,401);
  assert.equal(calls,0);
  assert.equal(await mediate(req(),env,principal),null);assert.equal(calls,1);
  for(const m of ['binary','expired','nonce','timeout']){mode=m;assert.equal((await mediate(req(),env,principal))?.status,403,m)}
  mode='actual';assert.equal((await mediate(req(),env,'different'))?.status,403);
 }finally{globalThis.fetch=original}
});

test('dedicated legal scope carries authenticated rejection and cannot be used without a decision consumer',async()=>{
 const body=JSON.stringify({action:'legal_validate',case_id,state_id:'TEST-LEGAL-0001',operation_id:'TEST-OP-LEGAL-0001',expected_revision:0});
 const target='https://test.invalid/v2/memory';
 const make=()=>new Request(target,{method:'POST',headers:{'content-type':'application/json'},body});
 const signed=await issueD06(make(),{...opts,memoryGrant:{...grant,permissions:['LEGAL_VALIDATE']}});
 const req=()=>new Request(target,{method:'POST',headers:{'content-type':'application/json','x-fable-verification':JSON.stringify(signed)},body});
 const env={D06_BRIDGE_TOKEN:transport,D06_VERIFIER:{fetch:async r=>Response.json(verify(await r.json()))}};
 let decision;
 assert.equal(await mediate(req(),env,principal,d=>{decision=d}),null);
 assert.equal(decision.outcome,'FAIL');
 assert.match(decision.envelope_sha256,/^[0-9a-f]{64}$/);
 assert.equal((await mediate(req(),env,principal))?.status,403);
 assert.equal((await mediate(req(),env,'other',()=>{}))?.status,403);
});

import {createHmac} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {getPlatformProxy} from 'wrangler';
import {authorizedRequest} from '../.test-build/memory-v2/worker.js';
import {load} from '../.test-build/memory-v2/service.js';

test('JPL canonical signed transaction: real Python guard, bridge, local D1, restart and concurrency',async()=>{
 const path=await mkdtemp(join(tmpdir(),'fable-jpl-e2e-'));let a,b;
 const original=globalThis.fetch;
 const cid='TEST-JPL-2026',p={sub:principal},reviewKey='LOCAL_JPL_REVIEW_FIXTURE_ONLY';
 const hash=x=>createHash('sha256').update(canonical(x)).digest('hex');
 const sign=x=>createHmac('sha256',reviewKey).update(canonical(x)).digest('hex');
 const now=Date.now(),iso=t=>new Date(t).toISOString();
 const source_text='Synthetic fixture, not actual law';
 const c={citation_id:'JPL-FIXTURE',proposition:'Synthetic proposition',url:'https://www.bcn.cl/synthetic-fixture',retrieved_at:iso(now-60000),effective_at:iso(now-86400000),source_sha256:createHash('sha256').update(source_text).digest('hex'),applicable_at:iso(now),effective_until:null,temporally_applicable:true,source_excerpt:'Synthetic fixture',source_text};
 const review={source_validated:true,entailment_reviewed:true,reviewer_id:'fixture-reviewer'};
 const {source_text:ignored,...fields}=c;
 c.validation_receipt={...review,signature:sign({...fields,...review})};
 const out={claims:[{epistemic:'I',inference_chain:['synthetic'],evidence_ids:[]}],jpl_request:{case_id:cid,tribunal:'Synthetic tribunal',comuna:'Test',materia:'TRANSITO',hechos:'Synthetic facts',fecha_hechos:'2026-01-01'}};
 const candidate={case_id:cid,action_type:'ANALISIS',release_status:'CANDIDATE',product_hash:'a'.repeat(64),author_id:'fixture-author',output:out,output_sha256:hash(out),legal_citations:[c]};
 const coverage={reviewer_id:'fixture-reviewer',classification:'LEGAL',complete_review:true,all_propositions_supported:true};
 candidate.legal_coverage_receipt={...coverage,signature:sign({...coverage,case_id:cid,output_sha256:hash(out),citations_sha256:hash([c])})};
 const proxy=()=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path:join(path,'db')},remoteBindings:false});
 const env=x=>({DB:x.env.DB,RECEIPT_SECRET:'LOCAL_TEST_SECRET_NOT_FOR_PRODUCTION_0123456789',MEMORY_V2_TEST_ONLY:'true',D06_BRIDGE_TOKEN:transport,D06_VERIFIER:{fetch:r=>bridge.fetch(r,bridgeEnv)}});
 const cmd=i=>({action:'legal_validate',case_id:cid,state_id:'TEST-LEGAL-JPL-'+i,operation_id:'TEST-OP-JPL-'+i,expected_revision:0});
 const make=body=>new Request('https://test.invalid/v2/memory',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 async function signed(body,e=candidate){const token=await issueD06(make(body),{principalSub:principal,envelope:e,memoryGrant:{principal_sub:principal,case_id:cid,permissions:['LEGAL_VALIDATE']},signingKey:key});const req=make(body);req.headers.set('x-fable-verification',JSON.stringify(token));return req}
 let deny=false;
 try{
  await writeFile(join(path,'jpl_fixture.py'),"def legal_source_verifier(c):\n    return c.get('source_text') == 'Synthetic fixture, not actual law'\ndef legal_semantic_verifier(c):\n    return c.get('proposition') == 'Synthetic proposition' or (c.get('review_scope') == 'JPL_PROCEDURAL_COMPETENCE' and c.get('request', {}).get('materia') == 'TRANSITO')\ndef receipt_verifier(*args, **kwargs):\n    return False\n");
  globalThis.fetch=async(target,init)=>{
   assert.equal(target,upstream);assert.equal(new Headers(init.headers).get('authorization'),'Bearer '+upstreamKey);
   const proc=spawnSync('python3',['-m','fable_runtime.mediation'],{cwd:'plugin-candidate/runtime',input:init.body,encoding:'utf8',env:{...process.env,PYTHONPATH:path,D06_HOST_PROVIDER_MODULE:deny?'missing_provider':'jpl_fixture',D06_SIGNING_KEY:key,D06_REVIEWER_KEY:reviewKey,PYTHONDONTWRITEBYTECODE:'1'}});
   assert.equal(proc.status,0,proc.stderr);const result=JSON.parse(proc.stdout);return Response.json(result,{status:result.status==='PASS'?200:403});
  };
  a=await proxy();
  const sql=(await readFile('src/memory-v2/schema.sql','utf8')).split('\n').filter(x=>!x.trimStart().startsWith('--')).join('\n');
  for(const s of sql.split(/;\s*\n/).map(s=>s.trim()).filter(Boolean))await a.env.DB.prepare(s.replace(/;$/,'')).run();
  await a.env.DB.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(cid).run();
  await a.env.DB.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(cid,principal).run();
  const positive=await authorizedRequest(await signed(cmd(1)),env(a),p);assert.equal(positive.status,200);const pos=await positive.json();
  const bad=structuredClone(candidate);bad.legal_citations[0].source_text='tampered fixture';
  const negative=await authorizedRequest(await signed(cmd(2),bad),env(a),p);assert.equal(negative.status,422);const neg=await negative.json();
  const tampered=await signed(cmd(3));const token=JSON.parse(tampered.headers.get('x-fable-verification'));token.payload.envelope.output_sha256='0'.repeat(64);tampered.headers.set('x-fable-verification',JSON.stringify(token));
  assert.equal((await authorizedRequest(tampered,env(a),p)).status,403);
  deny=true;assert.equal((await authorizedRequest(await signed(cmd(3)),env(a),p)).status,403);deny=false;
  await a.dispose();a=null;b=await proxy();
  for(const [i,expected] of [[1,pos],[2,neg]]){const record=await load(env(b),p,cid,cmd(i).state_id);assert.deepEqual(record.receipt,expected.receipt);assert.deepEqual(JSON.parse(record.value),{schema:'FABLE_LEGAL_DECISION_V1',...expected.legal_decision});}
  const replay=await authorizedRequest(await signed(cmd(1)),env(b),p);assert.equal(replay.status,200);assert.equal((await replay.json()).replayed,true);
  const requests=await Promise.all([signed(cmd(3)),signed({...cmd(3),operation_id:'TEST-OP-JPL-RACE'})]);
  const race=await Promise.all(requests.map(r=>authorizedRequest(r,env(b),p)));assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  assert.equal((await b.env.DB.prepare('SELECT COUNT(*) AS n FROM operations').first()).n,3);
  console.log('JPL_E2E_LOCAL_EVIDENCE',JSON.stringify({positive:pos.receipt.payload_sha256,negative:neg.receipt.payload_sha256,restart:true,replay:true,concurrency:true,tampering:true,providers:'SYNTHETIC'}));
 }finally{globalThis.fetch=original;if(a)await a.dispose();if(b)await b.dispose();await rm(path,{recursive:true,force:true})}
});
