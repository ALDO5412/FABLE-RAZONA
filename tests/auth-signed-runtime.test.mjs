import {openAtRest} from "../src/at-rest.js";
// Native workerd with a local JWKS service. No live Cloudflare identity claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {generateKeyPair,exportJWK,SignJWT} from 'jose';
import miniflare from 'miniflare';
import {readFile,readdir} from 'node:fs/promises';
const {Miniflare,convertV4MiniflareOptions}=miniflare;
test('native Worker requires signed owner JWT, exp, subject, issuer and audience',async()=>{
 const {privateKey,publicKey}=await generateKeyPair('RS256');
 const jwk={...await exportJWK(publicKey),kid:'synthetic-signing-key',alg:'RS256',use:'sig'};
 const bundle=await build({entryPoints:['src/index.ts'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'});
 let verifierMode='pass';
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,compatibilityDate:'2026-10-01',cf:false,
  script:bundle.outputFiles[0].text,
  bindings:{ACCESS_TEAM_DOMAIN:'test.cloudflareaccess.com',ACCESS_AUD:'synthetic-audience',ENCRYPTION_MASTER_KEY:"11".repeat(32),ENABLE_SYNTHETIC_TESTS:'true'},d1Databases:{FABLE_DB:'local-auth-db'},
  serviceBindings:{D06_VERIFIER:async req=>{
   const context=await req.json();
   if(verifierMode==='down')return new Response('',{status:503});
   return Response.json({status:'PASS',...context,...(verifierMode==='stale'?{policy_version:'old'}:{})});
  }},
  outboundService:async req=>{
   assert.equal(req.url,'https://test.cloudflareaccess.com/cdn-cgi/access/certs');
   return new Response(JSON.stringify({keys:[jwk]}),{headers:{'content-type':'application/json'}});
  }
 }));
 try{
  const now=Math.floor(Date.now()/1000);
  const base={sub:'TEST-OWNER-SUB',email:'aldofloresp@gmail.com',iss:'https://test.cloudflareaccess.com',aud:'synthetic-audience',exp:now+300};
  const db=await mf.getD1Database('FABLE_DB');
  for(const name of (await readdir('migrations')).filter(x=>x.endsWith('.sql')).sort())await db.exec((await readFile('migrations/'+name,'utf8')).replace(/--[^\n]*/g,'').replace(/\n/g,' '));
  await db.prepare("INSERT INTO cases(case_id) VALUES('TEST-AUTH-CASE')").run();
  for(const [changes,expected] of [[{},200],[{exp:now-60},401],[{exp:undefined},401],[{sub:undefined},401],[{email:'other@example.invalid'},401],[{aud:'other'},401],[{iss:'https://wrong.invalid'},401]]){
   const token=await new SignJWT({...base,...changes}).setProtectedHeader({alg:'RS256',kid:jwk.kid}).sign(privateKey);
   const body=JSON.stringify({operation_id:'TEST-AUTH-OPERATION',case_id:'TEST-AUTH-CASE',state_id:'TEST-AUTH-STATE',value:'synthetic:authenticated',expected_version:0,actor_sub:'FORGED-SUBJECT'});
   const denied=await mf.dispatchFetch('https://synthetic.invalid/api/tests/synthetic-memory',{method:'POST',headers:{'cf-access-jwt-assertion':token},body});
   assert.equal(denied.status,expected===200?403:401);
   assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit_events').first()).n,expected===200?0:1);
   if(expected===200)for(const mode of ['stale','down']){
    verifierMode=mode;
    const blocked=await mf.dispatchFetch('https://synthetic.invalid/api/tests/synthetic-memory',{method:'POST',headers:{'cf-access-jwt-assertion':token,'x-fable-verification':'synthetic-attestation'},body});
    assert.equal(blocked.status,403);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit_events').first()).n,0);
   }
   verifierMode='pass';
   const response=await mf.dispatchFetch('https://synthetic.invalid/api/memory',{headers:{'cf-access-jwt-assertion':token,'x-fable-verification':'synthetic-attestation'}});
   assert.equal(response.status,expected,JSON.stringify(changes));
   const write=await mf.dispatchFetch('https://synthetic.invalid/api/tests/synthetic-memory',{method:'POST',headers:{'cf-access-jwt-assertion':token,'x-fable-verification':'synthetic-attestation'},body});
   assert.equal(write.status,expected);
   assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit_events').first()).n,1);
   assert.equal(await openAtRest((await db.prepare('SELECT actor_sub FROM audit_events').first()).actor_sub,"11".repeat(32),"D1:actor:TEST-AUTH-OPERATION"),'TEST-OWNER-SUB');
  }
 }finally{await mf.dispose();}
});
