import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {generateKeyPair,exportJWK,SignJWT} from 'jose';
import miniflare from 'miniflare';
import {FileMemoryGateway} from './fixtures/d07-file-store.mjs';
const {Miniflare,convertV4MiniflareOptions}=miniflare;
const config=await readFile('wrangler.staging.toml','utf8');
const field=(text,name)=>text.match(new RegExp('^'+name+'\\s*=\\s*"([^"\\n]+)"','m'))?.[1];
const services=config.split('[[services]]').slice(1).map(s=>({binding:field(s,'binding'),service:field(s,'service')}));
const entry=field(config,'main');

test('staging configuration integrates D06/D07 and keeps production resources isolated',()=>{
 assert.equal(field(config,'name'),'fable-razona-staging');
 assert.equal(entry,'src/d07-worker.ts');
 assert.deepEqual(services,[{binding:'D06_VERIFIER',service:'fable-razona-d06-staging'},{binding:'D07_STORAGE',service:'fable-razona-d07-storage-staging'}]);
 assert.equal(field(config,'database_id'),'879cea9f-e821-4128-a248-e40ca24512e6');
 assert.equal(field(config,'id'),'bb0e86b3f1044f049c3adf2bf158de5e');
 assert.equal(field(config,'ENABLE_SYNTHETIC_TESTS'),'false');
 assert.equal(field(config,'D07_STORAGE_KIND'),'GOOGLE_DRIVE');
 assert.equal(field(config,'D07_DRIVE_POLICY'),'TEST_DRIVE_DOCS_V1');
 assert.equal(field(config,'GOOGLE_OAUTH_ORIGIN'),'https://fable-razona-staging.aldofloresp.workers.dev');
 assert.equal(field(config,'ACCESS_AUD'),'2fa6ba23fcf7a22cede5d167e5b1f474c0ced3d9bee57589723da2b6b803a521');
 for(const production of ['c82cd05c-febf-4106-aace-aa5e82a65533','59bb1dfa554145a4b534d00517c57ae5','e82bd3b9c133aac421586cbdb14db55ab65fb3c7ce7429e7e8d5aa817a223749'])assert.ok(!config.includes(production));
 assert.ok(!/^DEEPSEEK_API_KEY\s*=/m.test(config));
 assert.ok(!/^D07_RECEIPT_KEY\s*=/m.test(config));
});

test('configured staging entry composes Access, D06, D07 and legacy routes without bypass or remote effects',async()=>{
 const root=await mkdtemp(resolve('.test-build','staging-integration-'));
 const storage=new FileMemoryGateway(root),subject='TEST-STAGING-OWNER';
 const ref={case_id:'FABLE-TEST-STAGING-2026',state_id:'TEST-STAGING-STATE'};
 const {privateKey,publicKey}=await generateKeyPair('RS256');
 const jwk={...await exportJWK(publicKey),kid:'staging-synthetic',alg:'RS256',use:'sig'};
 const domain=field(config,'ACCESS_TEAM_DOMAIN'),audience=field(config,'ACCESS_AUD');
 const token=await new SignJWT({sub:subject,email:'aldofloresp@gmail.com',iss:'https://'+domain,aud:audience,exp:Math.floor(Date.now()/1000)+300}).setProtectedHeader({alg:'RS256',kid:jwk.kid}).sign(privateKey);
 const source=(await build({entryPoints:[entry],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'})).outputFiles[0].text;
 let mode='pass';
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,cf:false,compatibilityDate:field(config,'compatibility_date'),script:source,
  bindings:{ACCESS_TEAM_DOMAIN:domain,ACCESS_AUD:audience,ENABLE_SYNTHETIC_TESTS:'false',
   D07_CASE_ACL:JSON.stringify([{...ref,file_id:'TEST-STAGING-FILE',principals:[subject]}]),D07_RECEIPT_KEY:'synthetic-staging-integration-only-secret-32'},
  serviceBindings:{D07_STORAGE:req=>storage.fetch(req),D06_VERIFIER:async req=>{
   const context=await req.json();
   if(mode==='down')return new Response('',{status:503});
   return Response.json({status:'PASS',...context,...(mode==='stale'?{policy_version:'old'}:{})});
  }},
  outboundService:async req=>{assert.equal(req.url,'https://'+domain+'/cdn-cgi/access/certs');return Response.json({keys:[jwk]});}
 }));
 const call=(path,{verify=true,body,identity=true}={})=>mf.dispatchFetch('https://staging.synthetic.invalid'+path,{
  method:body?'POST':'GET',headers:{...(identity?{'cf-access-jwt-assertion':token}:{}),...(verify?{'x-fable-verification':'synthetic-staging-attestation'}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 const input={...ref,operation_id:'TEST-STAGING-OPERATION-001',expected_revision:0,expected_native_revision:null,content:{objective:'synthetic:integration staging'}};
 try{
  assert.equal((await call('/healthz',{identity:false,verify:false})).status,200);
  assert.equal((await call('/api/d07/memory',{body:input,identity:false})).status,401);
  assert.equal((await call('/api/d07/memory',{body:input,verify:false})).status,403);
  for(const failure of ['down','stale']){mode=failure;assert.equal((await call('/api/d07/memory',{body:input})).status,403);}
  assert.equal(storage.calls,0);assert.equal(storage.writes,0);
  mode='pass';
  const written=await call('/api/d07/memory',{body:input}),saved=await written.json();
  assert.equal(written.status,200,JSON.stringify(saved));assert.equal(saved.receipt.payload.status,'PASS_READBACK');
  const read=await call('/api/d07/memory?'+new URLSearchParams(ref)),loaded=await read.json();
  assert.equal(read.status,200,JSON.stringify(loaded));assert.deepEqual(loaded.content,input.content);
  assert.equal(loaded.readback.sha256,saved.receipt.payload.post_sha256);
  const legacy=await call('/api/memory'),memory=await legacy.json();
  assert.equal(legacy.status,200);assert.equal(memory.status.caseMemory.enabled,false);
  assert.equal((await call('/api/memory',{verify:false})).status,403);
  assert.equal(storage.writes,1);
 }finally{await mf.dispose();await rm(root,{recursive:true,force:true});}
});
