import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createHmac} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {resolve} from "node:path";
import {generateKeyPair,exportJWK,SignJWT} from "jose";
import miniflare from "miniflare";
import {MockGoogle} from "./fixtures/google-drive-api.mjs";
import {issueD06,canonical} from "../scripts/issue_d06.js";
import {D06_VERIFIER_VERSION} from "../src/d06-context.mjs";
const {Miniflare,convertV4MiniflareOptions}=miniflare;
const origin="https://fable-razona-staging.aldofloresp.workers.dev",sub="TEST-OWNER";
const secret="synthetic-d06-issuer-at-least-32-bytes";
const ref={case_id:"TEST-CASE",state_id:"TEST-STATE"};
const source=(await build({entryPoints:["src/d07-worker.ts"],bundle:true,write:false,format:"esm",platform:"browser",target:"es2022"})).outputFiles[0].text;
const {privateKey,publicKey}=await generateKeyPair("RS256");
const jwk={...await exportJWK(publicKey),kid:"drive-v2-local",alg:"RS256",use:"sig"};
async function fixture(overrides={}){
 const root=await mkdtemp(resolve(".test-build","drive-v2-")),g=new MockGoogle();let legacy=0,googleCalls=0;
 // All cases below use synthetic Docs. The current ACL schema has no historical
 // or at_rest/algorithm/key_id/status metadata; enforcement occurs at Docs read.
 // No receipt, CAS or idempotency implementation is replaced by these fixtures.

 const env={ACCESS_TEAM_DOMAIN:"test.cloudflareaccess.com",ACCESS_AUD:"drive-v2-test",
  D07_STORAGE_KIND:"GOOGLE_DRIVE",D07_DRIVE_POLICY:"TEST_DRIVE_DOCS_V1",GOOGLE_OAUTH_ORIGIN:origin,
  ENCRYPTION_MASTER_KEY:"11".repeat(32),D07_MEMORY_ENCRYPTION_KEY:"22".repeat(32),GOOGLE_CLIENT_ID:"synthetic-staging-client",GOOGLE_CLIENT_SECRET:"synthetic-staging-oauth-secret",
  D07_GOOGLE_ACCESS_SUB:sub,D07_RECEIPT_KEY:"synthetic-receipt-key-at-least-32-bytes",
  D07_CASE_ACL:JSON.stringify([{...ref,file_id:"doc1",tab_id:"t1",storage_kind:"GOOGLE_DRIVE",principals:[sub]}]),...overrides};
 g.encryptionKey=env.D07_MEMORY_ENCRYPTION_KEY;
 // The fixture must not parse an intentionally malformed ACL before the Worker rejects it.
 // Use a valid tab identifier only for mock encryption context; ACL validation remains in D07.
 let fixtureTabId="t1";
 try {
  const entries=JSON.parse(env.D07_CASE_ACL);
  if(Array.isArray(entries)&&typeof entries[0]?.tab_id==="string")fixtureTabId=entries[0].tab_id;
 } catch { /* Deliberately malformed ACL: exercise the Worker's ACL_PARSE denial. */ }
 g.encryptionContext=`D07_GOOGLE_DOCS_V2:${ref.case_id}:${ref.state_id}:doc1:${fixtureTabId}`;
 let mf;
 const open=async()=>{
  mf=new Miniflare(convertV4MiniflareOptions({modules:true,cf:false,compatibilityDate:"2026-10-01",script:source,
   resourcePersistencePath:root,bindings:env,kvNamespaces:["FABLE_AUTH_KV"],
   serviceBindings:{D07_STORAGE:()=>{legacy++;throw Error("No synthetic fallback allowed");},D06_VERIFIER:async req=>{
    const c=await req.json();let valid=false;
    try{const t=JSON.parse(c.token),p=t.payload;valid=t.signature===createHmac("sha256",secret).update(canonical(p)).digest("hex") &&
     ["request_sha256","principal_sub","policy_version","policy_sha256","verifier_version"].every(k=>p[k]===c[k]) &&
     p.verifier_version===D06_VERIFIER_VERSION && p.expires_at>Date.now()/1000;}catch{}
    return Response.json({status:valid?"PASS":"FAIL",...c});
   }},
   outboundService:async req=>{
    if(req.url==="https://test.cloudflareaccess.com/cdn-cgi/access/certs")return Response.json({keys:[jwk]});
    googleCalls++;
    if(req.url==="https://oauth2.googleapis.com/token"){
     const p=new URLSearchParams(await req.text());
     assert.equal(p.get("client_id"),env.GOOGLE_CLIENT_ID);
     assert.equal(p.get("client_secret"),env.GOOGLE_CLIENT_SECRET);
     if(p.get("grant_type")==="authorization_code")assert.equal(p.get("redirect_uri"),origin+"/oauth/google/callback");
     return Response.json({access_token:"synthetic-access",refresh_token:"synthetic-refresh",scope:"https://www.googleapis.com/auth/drive.file"});
    }
    if(req.url==="https://openidconnect.googleapis.com/v1/userinfo")return Response.json({email:"aldofloresp@gmail.com",email_verified:true});
    assert.equal(req.headers.get("authorization"),"Bearer synthetic-access");
    if(g.redirect)return new Response("",{status:302,headers:{location:"https://untrusted.invalid/capture"}});
    return g.fetch(req.url,{method:req.method,redirect:"manual",headers:Object.fromEntries(req.headers),
      ...(req.method==="POST"?{body:await req.text()}:{})});
   }}));
 };
 await open();
 const call=async(path,{body,headers={},identity=true,verification=true,tamper=false,actor=sub,method=body===undefined?"GET":"POST"}={})=>{
  const h={...(body===undefined?{}:{"content-type":"application/json"}),...headers};
  const raw=body===undefined?undefined:typeof body==="string"?body:JSON.stringify(body);
  const r=new Request(origin+path,{method,headers:h,...(raw===undefined?{}:{body:raw})});
  const output={claims:[]};
  const token=await issueD06(r,{principalSub:actor,signingKey:secret,envelope:{
   case_id:ref.case_id,state_id:ref.state_id,action_type:"ANALISIS",release_status:"CANDIDATE",output}});
  if(identity)h["cf-access-jwt-assertion"]=await new SignJWT({sub:actor,email:"aldofloresp@gmail.com",
   iss:"https://test.cloudflareaccess.com",aud:"drive-v2-test",exp:Math.floor(Date.now()/1000)+300})
   .setProtectedHeader({alg:"RS256",kid:jwk.kid}).sign(privateKey);
  if(verification)h["x-fable-verification"]=JSON.stringify(token);
  // Added after signing: reproduces the edge-only metadata that blocked D06.
  h["cf-ray"]="edge-added";h["x-forwarded-for"]="192.0.2.1";
  return mf.dispatchFetch(origin+path,{method,redirect:"manual",headers:h,
   ...(raw===undefined?{}:{body:tamper?raw+" ":raw})});
 };
 const connect=async()=>{
  const form=await call("/oauth/google/start"),html=await form.text();
  assert.equal(form.status,200,html);
  const csrf=html.match(/name="_csrf" value="([^"]+)"/)[1],cookie=form.headers.get("set-cookie").split(";")[0];
  const start=await call("/oauth/google/start",{body:new URLSearchParams({_csrf:csrf}).toString(),
   headers:{"content-type":"application/x-www-form-urlencoded",origin,cookie}});
  assert.equal(start.status,303,await start.clone().text());
  const destination=new URL(start.headers.get("location"));
  assert.equal(destination.searchParams.get("redirect_uri"),origin+"/oauth/google/callback");
  const response=await call("/oauth/google/callback?state="+destination.searchParams.get("state")+"&code=synthetic",
   {headers:{cookie:start.headers.get("set-cookie").split(";")[0]}});
  assert.equal(response.status,303,await response.clone().text());
 };
 return {g,call,connect,restart:async()=>{await mf.dispose();await open();},
  counts:()=>({legacy,googleCalls}),close:async()=>{await mf.dispose();await rm(root,{recursive:true,force:true});}};
}
const write=(extra={})=>({...ref,storage_kind:"GOOGLE_DRIVE",operation_id:"TEST-OPERATION-001",
 expected_revision:0,expected_native_revision:"r1",content:{objective:"synthetic: Drive frontend"},...extra});
const route="/api/d07/memory";
test("Drive v2 frontal uses staging OAuth, signed D06, Docs CAS, durable receipt and fresh session replay",async()=>{
 const f=await fixture();
 try{
  await f.connect();const r=await f.call(route,{body:write()}),saved=await r.json();
  assert.equal(r.status,200,JSON.stringify(saved));
  assert.equal(saved.storage_kind,"GOOGLE_DRIVE");assert.equal(saved.receipt.payload.storage_kind,"GOOGLE_DRIVE");
  assert.equal(saved.receipt.payload.actor_sub,sub);assert.equal(saved.receipt.payload.status,"PASS_READBACK");
  await f.restart();
  const read=await f.call(route+"?"+new URLSearchParams(ref)),loaded=await read.json();
  assert.equal(read.status,200,JSON.stringify(loaded));assert.deepEqual(loaded.content,write().content);
  assert.equal(loaded.readback.snapshot_sha256,saved.receipt.payload.snapshot_sha256);
  const replay=await f.call(route,{body:write()});assert.equal(replay.status,200);
  assert.deepEqual((await replay.json()).receipt,saved.receipt);assert.equal(f.g.writes,1);
  assert.equal(f.counts().legacy,0);assert.equal(saved.readyForCases,false);
 }finally{await f.close();}
});
test("Drive frontal refuses missing Access, missing D06 and altered signed bytes before Google",async()=>{
 const f=await fixture();
 try{
  for(const [options,status]of [[{identity:false},401],[{verification:false},403],[{tamper:true},403]])
   assert.equal((await f.call(route,{body:write(),...options})).status,status);
  assert.equal(f.counts().googleCalls,0);assert.equal(f.counts().legacy,0);
 }finally{await f.close();}
});
test("Drive frontal rejects cross-case/state, forged destinations, actor and storage selection before network",async()=>{
 const f=await fixture();
 try{
  for(const extra of [{case_id:"RE1010"},{state_id:"TEST-OTHER"},{file_id:"attacker"},{actor_sub:"forged"},
    {storage_kind:"LOCAL_SYNTHETIC"},{expected_native_revision:null},{expected_revision:1.5}]){
   const response=await f.call(route,{body:write(extra)});assert.ok([400,403].includes(response.status),await response.text());
  }
  assert.equal(f.counts().googleCalls,0);assert.equal(f.counts().legacy,0);
 }finally{await f.close();}
});
test("Drive missing consent/configuration and unknown storage kind never fall back to v1",async()=>{
 for(const overrides of [{},{GOOGLE_CLIENT_SECRET:""},{D07_DRIVE_POLICY:"unapproved"},{D07_STORAGE_KIND:"UNKNOWN"}]){
  const f=await fixture(overrides);
  try{
   const response=await f.call(route,{body:write()});assert.equal(response.status,503);
   assert.equal(f.g.writes,0);assert.equal(f.counts().legacy,0);
  }finally{await f.close();}
 }
});
test("Drive frontal preserves conflicts, permission revocation and readback failure as failures",async()=>{
 for(const flag of ["externalRace","denied","corruptReadback","receiptUnavailable","redirect"]){
  const f=await fixture();
  try{
   await f.connect();f.g[flag]=true;
   const response=await f.call(route,{body:write()}),payload=await response.json();
   assert.ok(response.status>=400,JSON.stringify(payload));assert.equal(payload.ok,false);
   assert.equal(payload.error,({externalRace:"GOOGLE_CONFLICT",denied:"GOOGLE_ACCESS_DENIED",corruptReadback:"STATE_READBACK_MISMATCH",receiptUnavailable:"RECEIPT_PENDING",redirect:"GOOGLE_UNAVAILABLE"})[flag]);
   assert.equal(f.counts().legacy,0);
   assert.ok(!JSON.stringify(payload).includes("synthetic-access"));
  }finally{await f.close();}
 }
});

test("Drive frontal accepts exact dotted Docs tab ACL through signed write and readback",async()=>{
 const f=await fixture({D07_CASE_ACL:JSON.stringify([{...ref,file_id:"doc1",tab_id:"t.0",storage_kind:"GOOGLE_DRIVE",principals:[sub]}])});
 f.g.tabId="t.0";
 try{
  await f.connect();const response=await f.call(route,{body:write()}),saved=await response.json();
  assert.equal(response.status,200,JSON.stringify(saved));assert.equal(saved.receipt.payload.tab_id,"t.0");
  const read=await f.call(route+"?"+new URLSearchParams(ref));assert.equal(read.status,200);
  assert.deepEqual((await read.json()).content,write().content);
 }finally{await f.close();}
});

test("authenticated TEST ACL denial exposes only a fixed gate and never configured values",async()=>{
 for(const [acl,gate] of [["private-malformed-acl","ACL_PARSE"],["{}","ACL_SHAPE"],["[]","ACL_MATCH"],[JSON.stringify([{...ref,file_id:"doc1",tab_id:"t..0",storage_kind:"GOOGLE_DRIVE",principals:[sub]}]),"ACL_TAB"]]){
  const f=await fixture({D07_CASE_ACL:acl});
  try{
   const response=await f.call(route+"?"+new URLSearchParams(ref)),body=await response.json();
   assert.equal(response.status,403);assert.equal(body.error,"CASE_ACCESS_DENIED");assert.equal(body.denial_gate,gate);
   assert.ok(!JSON.stringify(body).includes(acl));assert.equal(f.counts().googleCalls,0);
  }finally{await f.close();}
 }
});

const historicalAcl=principals=>JSON.stringify([{...ref,file_id:"doc1",tab_id:"t1",storage_kind:"GOOGLE_DRIVE",principals}]);
const historicalEncryptionMetadata=Object.freeze({at_rest:true,algorithm:"A256GCM",key_id:"synthetic-test-only",status:"encrypted"});
// Documentary fixture metadata, NOT ACL fields: the current Worker ignores these
// attributes. Effective protection is AES-GCM authenticated decryption in D07.
test("synthetic historical encrypted document allows authorized read",async()=>{
 const f=await fixture({D07_CASE_ACL:historicalAcl([sub])});
 try{
  assert.equal(historicalEncryptionMetadata.algorithm,"A256GCM");
  await f.connect();
  const response=await f.call(route+"?"+new URLSearchParams(ref));
  assert.equal(response.status,200,await response.clone().text());
  assert.equal((await response.json()).ok,true);
  assert.equal(f.g.writes,0);
 }finally{await f.close();}
});
test("synthetic historical plaintext is quarantined, never migrated or exposed",async()=>{
 const f=await fixture({D07_CASE_ACL:historicalAcl([sub])});
 try{
  await f.connect();
  // Legacy v2 state is deliberately stored without its AES-GCM envelope.
  f.g.rawDocumentText=JSON.stringify(f.g.state);
  const response=await f.call(route+"?"+new URLSearchParams(ref)),body=await response.json();
  assert.equal(response.status,409);assert.equal(body.error,"LEGACY_PLAINTEXT_DOC");
  assert.equal(f.g.writes,0);assert.ok(!JSON.stringify(body).includes("preserve"));
 }finally{await f.close();}
});
test("synthetic historical incomplete encryption envelope is rejected",async()=>{
 const f=await fixture({D07_CASE_ACL:historicalAcl([sub])});
 try{
  await f.connect();
  f.g.rawDocumentText=JSON.stringify({v:1,alg:"A256GCM",iv:"",data:""});
  const response=await f.call(route+"?"+new URLSearchParams(ref)),body=await response.json();
  assert.equal(response.status,503);assert.equal(body.error,"MEMORY_DECRYPTION_FAILED");
  assert.equal(f.g.writes,0);
 }finally{await f.close();}
});
test("synthetic historical encrypted document denies unauthorized ACL principal before Google",async()=>{
 const f=await fixture({D07_CASE_ACL:historicalAcl(["OTHER-SYNTHETIC-PRINCIPAL"])});
 try{
  const response=await f.call(route+"?"+new URLSearchParams(ref)),body=await response.json();
  assert.equal(response.status,403);assert.equal(body.error,"CASE_ACCESS_DENIED");
  assert.equal(body.denial_gate,"ACL_PRINCIPAL");
  assert.equal(f.counts().googleCalls,0);assert.equal(f.g.writes,0);
 }finally{await f.close();}
});
