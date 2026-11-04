import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {generateKeyPair,SignJWT} from "jose";
import {createHmac} from "node:crypto";
import {config,human,google,preflightHost,workerSecrets,configureSecrets,prepare,exerciseDrive,verifyReceipt,
 secretNames,ORIGIN,TEAM,AUD,stepReport,RemoteError} from "../scripts/test-remote-e2e-drive.js";
import {issueD06 as alias} from "../scripts/issue_d06_v2.js";
import {issueD06,canonical} from "../scripts/issue_d06.js";
import {requestDigest} from "../src/d06-context.mjs";
import {MockGoogle} from "./fixtures/google-drive-api.mjs";
import {openAtRest} from "../src/at-rest.js";
import {GoogleDriveMemoryStorage,GoogleDriveTransport,validDocsTabId} from "../src/d07-google-drive.mjs";

const values=Object.fromEntries(secretNames.map(n=>[n,"synthetic:"+n]));
for(const [i,n]of ["D06_BRIDGE_TOKEN","D06_TRANSPORT_TOKEN","D06_SIGNING_KEY","D07_STORAGE_TOKEN","D07_RECEIPT_KEY"].entries())values[n]=String(i+1).repeat(64);
values.PYTHON_VERIFIER_URL="https://synthetic-host.onrender.com/verify";
values.ENCRYPTION_MASTER_KEY="66".repeat(32);
values.D07_MEMORY_ENCRYPTION_KEY="77".repeat(32);
const c=config(values),binding={case_id:"TEST-ACTIONS-1-1",state_id:"TEST-STATE",file_id:"doc1",tab_id:"t1",actor_sub:"owner"};
const key=await crypto.subtle.importKey("raw",Buffer.from(c.D07_RECEIPT_KEY),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
function googleStub(g=new MockGoogle()){
 const calls=[],vaults=new Map();let empty=false,stored;
 g.encryptionKey=c.D07_MEMORY_ENCRYPTION_KEY;
 g.encryptionContext=`D07_GOOGLE_DOCS_V2:${binding.case_id}:${binding.state_id}:doc1:${g.tabId||'t1'}`;
 const fetcher=async(url,init={})=>{
  url=String(url);calls.push({url,init});assert.equal(init.redirect,"manual");
  if(url==="https://oauth2.googleapis.com/token")return Response.json({access_token:"synthetic-access",scope:"openid https://www.googleapis.com/auth/drive.file"});
  if(url==="https://openidconnect.googleapis.com/v1/userinfo")return Response.json({email:"aldofloresp@gmail.com",email_verified:true,sub:"google-owner"});
  if(url==="https://docs.googleapis.com/v1/documents"){empty=true;return Response.json({documentId:"doc1"});}
  if(url.includes("api.cloudflare.com")){
   if(init.method==="PUT"){vaults.set(url,init.body);stored=init.body;return Response.json({success:true});}
   return vaults.has(url)?new Response(vaults.get(url)):new Response("",{status:404});
  }
  if(empty&&url.includes("/documents/doc1?")){
   return Response.json({documentId:"doc1",revisionId:"r1",tabs:[{tabProperties:{tabId:g.tabId||"t1"},documentTab:{body:{content:[
    {endIndex:1,sectionBreak:{}},{paragraph:{elements:[{startIndex:1,endIndex:2,textRun:{content:"\n"}}]}}]}}}]});
  }
  if(empty&&url.endsWith("/documents/doc1:batchUpdate")){
   const b=JSON.parse(init.body);assert.equal(b.writeControl.requiredRevisionId,"r1");
   g.state=await openAtRest(b.requests[0].insertText.text,g.encryptionKey,g.encryptionContext);
   g.cachedPlain=JSON.stringify(g.state);g.cachedCipher=b.requests[0].insertText.text;
   g.revision=2;empty=false;return Response.json({});
  }
  return g.fetch(url,init);
 };
 return {fetcher,calls,g,vault:()=>stored};
}
test("remote deployment config requires every secret, distinct keys and exact HTTPS verifier path",()=>{
 assert.equal(secretNames.length,13);
 for(const name of secretNames)assert.throws(()=>config({...values,[name]:""}),new RegExp("MISSING_"+name));
 for(const url of ["http://synthetic-host/verify","https://synthetic-host/other","https://synthetic-host/verify?leak=yes"])
  assert.throws(()=>config({...values,PYTHON_VERIFIER_URL:url}));
 assert.throws(()=>config({...values,D07_RECEIPT_KEY:c.D06_SIGNING_KEY}),/KEYS_MUST_DIFFER/);
 assert.equal(alias,issueD06);
});
test("Access principal is derived from verified human JWT, never a machine label",async()=>{
 const {privateKey,publicKey}=await generateKeyPair("RS256");
 const token=async changes=>new SignJWT({sub:"owner",email:"aldofloresp@gmail.com",iss:"https://"+TEAM,aud:AUD,exp:Math.floor(Date.now()/1000)+3600,...changes})
  .setProtectedHeader({alg:"RS256"}).sign(privateKey);
 assert.equal(await human({...c,STAGING_ACCESS_JWT:await token({})},{key:publicKey}),"owner");
 for(const change of [{email:"other@example.invalid"},{aud:"other"},{sub:undefined},{exp:Math.floor(Date.now()/1000)+60}])
  await assert.rejects(human({...c,STAGING_ACCESS_JWT:await token(change)},{key:publicKey}));
});
test("remote Google consent requires the owner's verified identity and narrow scopes",async()=>{
 assert.equal(await google(c,googleStub().fetcher),"synthetic-access");
 for(const response of [{access_token:"token",scope:"https://www.googleapis.com/auth/drive"},{scope:"openid"}])
  await assert.rejects(google(c,async()=>Response.json(response)),/GOOGLE_SCOPE_OR_TOKEN/);
 await assert.rejects(google(c,async url=>String(url).includes("token")?
  Response.json({access_token:"token",scope:"https://www.googleapis.com/auth/drive.file"}):Response.json({email:"other",email_verified:true,sub:"other"})),/GOOGLE_OWNER_MISMATCH/);
});
test("Render preflight verifies d06-2 signed context and does not accept health alone",async()=>{
 const fake=async(url,init={})=>{
  if(String(url).endsWith("/healthz"))return Response.json({ok:true});
  assert.equal(init.headers.authorization,"Bearer "+c.D06_TRANSPORT_TOKEN);
  const input=JSON.parse(init.body),token=JSON.parse(input.token);
  assert.equal(token.payload.verifier_version,"d06-2");
  assert.equal(token.signature,createHmac("sha256",c.D06_SIGNING_KEY).update(canonical(token.payload)).digest("hex"));
  return Response.json({status:"PASS",...input});
 };
 assert.equal((await preflightHost(c,"owner",fake)).status,"PASS");
 await assert.rejects(preflightHost(c,"owner",async url=>String(url).endsWith("/healthz")?Response.json({ok:true}):Response.json({status:"PASS"})),/PYTHON_CONTEXT_OR_LATENCY/);
});
test("Worker secret injection uses stdin and never deploys signing, refresh or human JWT secrets",()=>{
 const groups=workerSecrets(c,binding,{rotateReceipt:true});
 assert.equal(groups.d06_bridge.PYTHON_VERIFIER_URL,c.PYTHON_VERIFIER_URL);
 assert.equal(groups.d06_bridge.PYTHON_VERIFIER_TOKEN,c.D06_TRANSPORT_TOKEN);
 assert.equal(groups.frontal.D07_RECEIPT_KEY,c.D07_RECEIPT_KEY);
 assert.equal(workerSecrets(c,binding).frontal.D07_RECEIPT_KEY,undefined);
 for(const group of Object.values(groups))for(const n of ["GOOGLE_REFRESH_TOKEN","STAGING_ACCESS_JWT","D06_SIGNING_KEY"])
  assert.equal(group[n],undefined);
 let calls=0;
 configureSecrets(c,binding,{rotateReceipt:true,run:(cmd,args,opts)=>{
  calls++;assert.ok(!args.some(arg=>Object.values(c).includes(arg)));
  for(const n of secretNames)if(n!=="CLOUDFLARE_API_TOKEN")assert.equal(opts.env[n],undefined);
  assert.ok(JSON.parse(opts.input));return {status:0};
 }});
 assert.equal(calls,3);
});
test("TEST Doc bootstrap uses native CAS and encrypted vault; duplicate preparation refuses a new create",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"fable-prepare-")),mock=googleStub();
 try{
  const b=await prepare(c,{actor:"owner",runId:binding.case_id,privateDir:dir,bootstrap:true,fetcher:mock.fetcher});
  assert.equal(b.case_id,binding.case_id);assert.equal(b.actor_sub,"owner");
  assert.ok(!mock.vault().includes(c.GOOGLE_REFRESH_TOKEN));assert.ok(!mock.vault().includes("owner"));
  const count=mock.calls.filter(x=>x.url==="https://docs.googleapis.com/v1/documents").length;
  await assert.rejects(prepare(c,{actor:"owner",runId:binding.case_id,privateDir:dir,fetcher:mock.fetcher}),/FIXTURE_ALREADY_PREPARED/);
  assert.equal(mock.calls.filter(x=>x.url==="https://docs.googleapis.com/v1/documents").length,count);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test("vault replacement preserves and verifies the old ciphertext before changing the active connection",async()=>{
 for(const brokenBackup of [false,true]){
  const dir=await mkdtemp(join(tmpdir(),"fable-vault-backup-")),mock=googleStub(),events=[];
  const original="synthetic-encrypted-old-vault";let active=original,backup;
  const fetcher=async(url,init={})=>{
   if(!String(url).includes("api.cloudflare.com"))return mock.fetcher(url,init);
   const isBackup=String(url).includes("google-connection-backup-");
   events.push([isBackup?"backup":"active",init.method||"GET"]);
   if(init.method==="PUT"){if(isBackup)backup=init.body;else active=init.body;return Response.json({success:true});}
   if(isBackup)return backup===undefined?new Response("",{status:404}):new Response(brokenBackup?"corrupted":backup);
   return new Response(active);
  };
  try{
   const work=prepare(c,{actor:"owner",runId:binding.case_id,privateDir:dir,bootstrap:true,fetcher});
   if(brokenBackup){await assert.rejects(work,/VAULT_BACKUP_READBACK/);assert.equal(active,original);}
   else{await work;assert.equal(backup,original);assert.notEqual(active,original);
    assert.ok(events.findIndex(x=>x[0]==="backup"&&x[1]==="PUT")<events.findIndex(x=>x[0]==="active"&&x[1]==="PUT"));}
  }finally{await rm(dir,{recursive:true,force:true});}
 }
});
test("step evidence records safe failure, run and commit without serializing provider messages",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"fable-step-report-"));
 const env={REMOTE_PUBLIC_DIR:dir,GITHUB_RUN_ID:"123",GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:"synthetic-sha"};
 try{
  await stepReport({mode:"--preflight",env,error:new RemoteError("GOOGLE_REFRESH_HTTP_400_INVALID_GRANT")});
  const report=JSON.parse(await readFile(join(dir,"step-preflight.json"),"utf8"));
  assert.equal(report.status,"FAIL");assert.equal(report.error,"GOOGLE_REFRESH_HTTP_400_INVALID_GRANT");assert.equal(report.run_id,"123");
  await stepReport({mode:"--prepare",env,error:new Error("private-provider-token")});
  assert.ok(!(await readFile(join(dir,"step-prepare.json"),"utf8")).includes("private-provider-token"));
  await assert.rejects(stepReport({mode:"../../escape",env}),/INVALID_STEP/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
function e2e(corrupt=false){
 const mock=googleStub(),g=mock.g;g.state.case_id=binding.case_id;g.state.state_id=binding.state_id;
 const provider=new GoogleDriveMemoryStorage({transport:new GoogleDriveTransport({accessToken:async()=>"synthetic-access",fetcher:mock.fetcher}),binding,receiptKey:key,encryptionKey:c.D07_MEMORY_ENCRYPTION_KEY});
 const fetcher=async(url,init={})=>{
  if(!String(url).startsWith(ORIGIN))return mock.fetcher(url,init);
  const request=new Request(url,init),identity=request.headers.get("cf-access-jwt-assertion"),raw=request.headers.get("x-fable-verification");
  if(!identity)return new Response("",{status:302});
  if(!raw)return Response.json({ok:false},{status:403});
  const t=JSON.parse(raw);assert.equal(t.payload.request_sha256,await requestDigest(request));
  assert.equal(t.signature,createHmac("sha256",c.D06_SIGNING_KEY).update(canonical(t.payload)).digest("hex"));
  if(request.method==="GET"){
   const s=await provider.read();
   return Response.json({ok:true,storage_kind:"GOOGLE_DRIVE",content:s.state.content,readback:{
    logical_revision:s.state.logical_revision,native_revision:s.native_revision,snapshot_sha256:s.snapshot_sha256}});
  }
  const body=JSON.parse(init.body);
  const receipt=await provider.write({operation_id:body.operation_id,expected_native_revision:body.expected_native_revision,
   expected_logical_revision:body.expected_revision,content:body.content});
  if(corrupt)receipt.signature="0".repeat(64);
  return Response.json({ok:true,storage_kind:"GOOGLE_DRIVE",receipt});
 };
 return {fetcher,g};
}
test("remote E2E signs each request, retrieves actual Docs/receipt and checks idempotent replay",async()=>{
 const f=e2e();const result=await exerciseDrive(c,binding,{fetcher:f.fetcher});
 assert.equal(result.status,"PASS");assert.equal(f.g.writes,1);
 assert.equal(result.separate_human_logins,"NOT_TESTED");
 assert.equal(result.readyForCases,false);
 assert.ok(!JSON.stringify(result).includes(c.GOOGLE_REFRESH_TOKEN));
});
test("remote E2E refuses a forged receipt and emits no PASS",async()=>{
 const f=e2e(true);await assert.rejects(exerciseDrive(c,binding,{fetcher:f.fetcher}),/RECEIPT_SIGNATURE/);
 assert.throws(()=>verifyReceipt({signature:"0".repeat(64),payload:{}},c,binding));
});

test("Render Python health check is public/minimal while verify remains authenticated",async()=>{
 const {pythonHost}=await import("./fixtures/d06-python-host.mjs");
 const host=await pythonHost();
 try{
  const health=await fetch(new URL("/healthz",host.url));assert.equal(health.status,200);assert.deepEqual(await health.json(),{ok:true});
  assert.equal((await fetch(host.url)).status,404);
  assert.equal((await fetch(host.url,{method:"POST",body:"{}"})).status,401);
 }finally{await host.close();}
});

test("OAuth diagnostics expose only allowlisted codes and never provider secrets",async()=>{
 for(const code of ["invalid_client","invalid_grant","invalid_scope"]){
  await assert.rejects(google(c,async()=>Response.json({error:code,error_description:"synthetic-sensitive-value"},{status:400})),
   {message:"GOOGLE_REFRESH_HTTP_400_"+code.toUpperCase()});
 }
 for(const body of [JSON.stringify({error:"synthetic-sensitive-value",error_description:"private"}),"not-json", "x".repeat(17000)]){
  await assert.rejects(google(c,async()=>new Response(body,{status:400})),{message:"GOOGLE_REFRESH_HTTP_400"});
 }
});

test("real Docs dotted tab ID survives TEST bootstrap, secret binding and provider writes",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"fable-dotted-tab-")),g=new MockGoogle();g.tabId="t.0";
 const mock=googleStub(g);
 try{
  const b=await prepare(c,{actor:"owner",runId:binding.case_id,privateDir:dir,fetcher:mock.fetcher});
  assert.equal(b.tab_id,"t.0");
  assert.equal(JSON.parse(workerSecrets(c,b).frontal.D07_CASE_ACL)[0].tab_id,"t.0");
  const provider=new GoogleDriveMemoryStorage({transport:new GoogleDriveTransport({accessToken:async()=>"synthetic-access",fetcher:mock.fetcher}),binding:b,receiptKey:key,encryptionKey:c.D07_MEMORY_ENCRYPTION_KEY});
  const before=await provider.read();
  const receipt=await provider.write({operation_id:"TEST-DOTTED",expected_native_revision:before.native_revision,expected_logical_revision:0,content:{synthetic:true}});
  assert.equal(receipt.payload.tab_id,"t.0");assert.equal(g.writes,1);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test("dotted Docs tab validation remains bounded and rejects path/query injection",()=>{
 for(const id of ["t.0","t.synthetic_1","legacy_tab"])assert.equal(validDocsTabId(id),true);
 for(const id of ["","t..0",".t","t.","t/0","t?x=1","t#0","t%2E0","x".repeat(201),null])assert.equal(validDocsTabId(id),false);
 assert.throws(()=>workerSecrets(c,{...binding,file_id:"doc.1"}),/BINDING/);
});

test("initial remote read reports only allowlisted denial gates without provider secrets",async()=>{
 for(const [error,suffix] of [["D06_VERIFICATION_DENIED","_D06_VERIFICATION_DENIED"],["CASE_ACCESS_DENIED","_CASE_ACCESS_DENIED"],["private-sensitive-error",""]]){
  const f=e2e();let calls=0;
  const fetcher=async(url,init)=>{
   if(String(url).startsWith(ORIGIN)&&++calls>=3)return Response.json({error,message:"private-provider-detail"},{status:403});
   return f.fetcher(url,init);
  };
  await assert.rejects(exerciseDrive(c,binding,{fetcher,waiter:async()=>{}}),{message:"INITIAL_GET_HTTP_403"+suffix});
 }
});

test("fresh TEST ACL readiness retries only exact signed reads before one successful write",async()=>{
 const f=e2e();let signedReads=0,writesBeforeReady=0,ready=false,waits=0;
 const fetcher=async(url,init)=>{
  if(String(url).startsWith(ORIGIN)&&init.method==="GET"&&init.headers["x-fable-verification"]&&init.headers["cf-access-jwt-assertion"]){
   if(++signedReads<3)return Response.json({error:"CASE_ACCESS_DENIED"},{status:403});
   ready=true;
  }
  if(String(url).startsWith(ORIGIN)&&init.method==="POST"&&!ready)writesBeforeReady++;
  return f.fetcher(url,init);
 };
 const result=await exerciseDrive(c,binding,{fetcher,waiter:async()=>{waits++;}});
 assert.equal(result.status,"PASS");assert.equal(waits,2);assert.equal(writesBeforeReady,0);assert.equal(f.g.writes,1);
});
test("persistent ACL denial is bounded and never permits a write",async()=>{
 const f=e2e();let reads=0;
 const fetcher=async(url,init)=>{
  if(String(url).startsWith(ORIGIN)&&init.method==="POST")assert.fail("write forbidden before ACL readiness");
  if(String(url).startsWith(ORIGIN)&&init.headers["x-fable-verification"]&&init.headers["cf-access-jwt-assertion"]){reads++;return Response.json({error:"CASE_ACCESS_DENIED"},{status:403});}
  return f.fetcher(url,init);
 };
 await assert.rejects(exerciseDrive(c,binding,{fetcher,waiter:async()=>{}}),{message:"INITIAL_GET_HTTP_403_CASE_ACCESS_DENIED"});
 assert.equal(reads,6);assert.equal(f.g.writes,0);
});
