// Administrative TEST runner. No endpoint, no credential values in argv/logs.
import assert from "node:assert/strict";
import {createHash,createHmac,randomUUID,timingSafeEqual} from "node:crypto";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {resolve,dirname} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {spawnSync} from "node:child_process";
import {createRemoteJWKSet,jwtVerify} from "jose";
import {issueD06,canonical} from "./issue_d06.js";
import {D06_POLICY_VERSION,D06_POLICY_SHA256,D06_VERIFIER_VERSION} from "../src/d06-context.mjs";
import {sealAtRest,openAtRest,requireMasterKey} from "../src/at-rest.js";
import {validDocsTabId} from "../src/d07-google-drive.mjs";
import {ACCOUNT,STAGING_KV} from "./cloudflare-staging-client.js";

export const ORIGIN="https://fable-razona-staging.aldofloresp.workers.dev";
export const TEAM="odd-hat-efa1.cloudflareaccess.com";
export const AUD="2fa6ba23fcf7a22cede5d167e5b1f474c0ced3d9bee57589723da2b6b803a521";
export const secretNames=["CLOUDFLARE_API_TOKEN","D06_BRIDGE_TOKEN","D06_TRANSPORT_TOKEN","D06_SIGNING_KEY",
 "D07_STORAGE_TOKEN","D07_RECEIPT_KEY","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","GOOGLE_REFRESH_TOKEN",
 "STAGING_ACCESS_JWT","PYTHON_VERIFIER_URL","ENCRYPTION_MASTER_KEY","D07_MEMORY_ENCRYPTION_KEY"];
export class RemoteError extends Error {constructor(code){super(code);this.code=code;}}
const check=(ok,code)=>{if(!ok)throw new RemoteError(code);};
const sha=v=>createHash("sha256").update(v).digest("hex");
const json=v=>JSON.stringify(v);
const validId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,200}$/.test(v);
const wait=ms=>new Promise(r=>setTimeout(r,ms));

export function config(env=process.env){
 for(const name of secretNames)check(typeof env[name]==="string"&&env[name].trim().length>0,"MISSING_"+name);
 requireMasterKey(env.ENCRYPTION_MASTER_KEY);
 requireMasterKey(env.D07_MEMORY_ENCRYPTION_KEY);
 const keys=["D06_BRIDGE_TOKEN","D06_TRANSPORT_TOKEN","D06_SIGNING_KEY","D07_STORAGE_TOKEN","D07_RECEIPT_KEY"].map(n=>{
  check(/^[a-f0-9]{64}$/.test(env[n]),"INVALID_"+n);return env[n];
 });
 check(new Set(keys).size===keys.length,"KEYS_MUST_DIFFER");
 const endpoint=new URL(env.PYTHON_VERIFIER_URL);
 check(endpoint.protocol==="https:"&&!endpoint.username&&!endpoint.password&&!endpoint.search&&!endpoint.hash&&endpoint.pathname==="/verify","INVALID_PYTHON_URL");
 check(!["localhost","127.0.0.1"].includes(endpoint.hostname),"INVALID_PYTHON_URL");
 return {...Object.fromEntries(secretNames.map(n=>[n,env[n]])),CLOUDFLARE_ACCOUNT_ID:ACCOUNT};
}
export async function human(c,{key,fetcher=fetch,minTTL=1200}={}){
 const jwks=key||createRemoteJWKSet(new URL("https://"+TEAM+"/cdn-cgi/access/certs"),{timeoutDuration:5000});
 let result;try{result=await jwtVerify(c.STAGING_ACCESS_JWT,jwks,{issuer:"https://"+TEAM,audience:AUD,algorithms:["RS256"],requiredClaims:["sub","email","exp"]});}
 catch{throw new RemoteError("ACCESS_JWT_INVALID");}
 const p=result.payload;
 check(typeof p.sub==="string"&&p.sub.length>0&&p.email==="aldofloresp@gmail.com","ACCESS_OWNER_MISMATCH");
 check(p.exp>Date.now()/1000+minTTL,"ACCESS_JWT_NEAR_EXPIRY");
 return p.sub;
}
async function reply(response,code){
 check(response.ok,code+"_HTTP_"+response.status);
 const text=await response.text();check(Buffer.byteLength(text)<=2097152,code+"_TOO_LARGE");
 try{return JSON.parse(text);}catch{throw new RemoteError(code+"_INVALID_JSON");}
}
export async function google(c,fetcher=fetch){
 const r=await fetcher("https://oauth2.googleapis.com/token",{method:"POST",redirect:"manual",signal:AbortSignal.timeout(15000),
  headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({
   grant_type:"refresh_token",client_id:c.GOOGLE_CLIENT_ID,client_secret:c.GOOGLE_CLIENT_SECRET,refresh_token:c.GOOGLE_REFRESH_TOKEN})});
 // Only emit fixed OAuth error identifiers, never provider descriptions or token bodies.
 if(!r.ok){
  let oauth;
  try{
   const body=await r.text();
   if(Buffer.byteLength(body)<=16384)oauth=JSON.parse(body).error;
  }catch{}
  const safe=new Set(["invalid_client","invalid_grant","unauthorized_client","invalid_request","unsupported_grant_type","invalid_scope","access_denied"]);
  throw new RemoteError("GOOGLE_REFRESH_HTTP_"+r.status+(safe.has(oauth)?"_"+oauth.toUpperCase():""));
 }
 const token=await reply(r,"GOOGLE_REFRESH");
 const allowed=new Set(["openid","email","profile","https://www.googleapis.com/auth/userinfo.email","https://www.googleapis.com/auth/userinfo.profile","https://www.googleapis.com/auth/drive.file"]);
 const scopes=typeof token.scope==="string"?token.scope.split(" "):[];
 check(typeof token.access_token==="string"&&scopes.includes("https://www.googleapis.com/auth/drive.file")&&scopes.every(s=>allowed.has(s)),"GOOGLE_SCOPE_OR_TOKEN");
 const user=await reply(await fetcher("https://openidconnect.googleapis.com/v1/userinfo",{redirect:"manual",
  signal:AbortSignal.timeout(15000),headers:{authorization:"Bearer "+token.access_token}}),"GOOGLE_IDENTITY");
 check(user.email_verified===true&&user.email==="aldofloresp@gmail.com"&&typeof user.sub==="string"&&user.sub.length>0,"GOOGLE_OWNER_MISMATCH");
 return token.access_token;
}
async function googleRequest(access,url,init={},fetcher=fetch){
 check(/^https:\/\/(docs.googleapis.com\/v1\/documents|www.googleapis.com\/drive\/v3\/files)/.test(url),"GOOGLE_DESTINATION");
 return reply(await fetcher(url,{...init,redirect:"manual",signal:AbortSignal.timeout(15000),
  headers:{"content-type":"application/json",authorization:"Bearer "+access,...init.headers}}),"GOOGLE_API");
}
function envelope(request){
 const output={claims:[]};
 return {case_id:"FABLE-TEST-ACTIONS-2026",state_id:"TEST-ACTIONS-STATE",action_type:"ANALISIS",
  release_status:"CANDIDATE",product_hash:sha(request),output,output_sha256:sha(canonical(output))};
}
export async function preflightHost(c,actor,fetcher=fetch){
 const request=new Request(ORIGIN+"/api/d07/memory",{method:"POST",headers:{"content-type":"application/json"},body:'{"synthetic":true}'});
 const token=await issueD06(request,{principalSub:actor,signingKey:c.D06_SIGNING_KEY,envelope:envelope("synthetic:preflight")});
 const context={request_sha256:token.payload.request_sha256,principal_sub:actor,nonce:randomUUID(),
  policy_version:D06_POLICY_VERSION,policy_sha256:D06_POLICY_SHA256,verifier_version:D06_VERIFIER_VERSION};
 // A successful warmup is not accepted as verifier evidence.
 const health=new URL("/healthz",c.PYTHON_VERIFIER_URL);
 const warm=await fetcher(health,{redirect:"manual",signal:AbortSignal.timeout(30000)});check(warm.status===200,"PYTHON_HEALTH");
 const start=performance.now();
 const r=await fetcher(c.PYTHON_VERIFIER_URL,{method:"POST",redirect:"manual",signal:AbortSignal.timeout(1500),
  headers:{"content-type":"application/json",authorization:"Bearer "+c.D06_TRANSPORT_TOKEN},
  body:json({token:json(token),...context})});
 const verified=await reply(r,"PYTHON_VERIFY");
 check(verified.status==="PASS"&&Object.entries(context).every(([k,v])=>verified[k]===v)&&performance.now()-start<1500,"PYTHON_CONTEXT_OR_LATENCY");
 return {status:"PASS",verifier_version:D06_VERIFIER_VERSION,policy_sha256:D06_POLICY_SHA256};
}
export function docSnapshot(doc,binding){
 check(doc.documentId===binding.file_id&&typeof doc.revisionId==="string"&&doc.tabs?.length===1,"DOC_IDENTITY");
 const tab=doc.tabs[0];check(tab.tabProperties?.tabId===binding.tab_id&&!tab.childTabs?.length,"DOC_TAB");
 let text="",cursor=1;
 for(const block of tab.documentTab?.body?.content||[]){
  if(block.sectionBreak&&(block.startIndex??0)===0&&block.endIndex===1)continue;
  check(Array.isArray(block.paragraph?.elements),"DOC_SHAPE");
  for(const e of block.paragraph.elements){
   check(typeof e.textRun?.content==="string"&&e.startIndex===cursor&&e.endIndex===cursor+e.textRun.content.length,"DOC_PARTIAL");
   text+=e.textRun.content;cursor=e.endIndex;
  }
 }
 check(text.endsWith("\n"),"DOC_INCOMPLETE");return {text,revision:doc.revisionId};
}
async function cf(c,path,init={},fetcher=fetch,{missing=false}={}){
 check(path.startsWith("/storage/kv/namespaces/"+STAGING_KV+"/values/"),"KV_TARGET");
 const r=await fetcher("https://api.cloudflare.com/client/v4/accounts/"+ACCOUNT+path,{...init,redirect:"manual",
  signal:AbortSignal.timeout(30000),headers:{authorization:"Bearer "+c.CLOUDFLARE_API_TOKEN,...init.headers}});
 if(missing&&r.status===404)return null;
 check(r.ok,"KV_HTTP_"+r.status);return r;
}
export async function prepare(c,{actor,runId,privateDir,publicDir,bootstrap=false,fetcher=fetch}){
 check(/^TEST-ACTIONS-[A-Za-z0-9_-]+$/.test(runId),"TEST_NAMESPACE");
 await mkdir(privateDir,{recursive:true});
 const file=resolve(privateDir,"binding.json");
 // Refuse a second create in the same attempt; never retry ambiguous Docs creation.
 try{await readFile(file);throw new RemoteError("FIXTURE_ALREADY_PREPARED");}catch(e){if(e.code!=="ENOENT")throw e;}
 await writeFile(resolve(privateDir,"create-intent.json"),json({run_id:runId,created_at:new Date().toISOString()}),{flag:"wx",mode:0o600});
 const access=await google(c,fetcher);
 const created=await googleRequest(access,"https://docs.googleapis.com/v1/documents",{method:"POST",body:json({title:runId})},fetcher);
 check(validId(created.documentId),"DOC_CREATE_RESULT_UNKNOWN");
 if(publicDir){await mkdir(publicDir,{recursive:true});await writeFile(resolve(publicDir,"fixture.json"),json({status:"CREATED_NOT_VALIDATED",case_id:runId,file_id:created.documentId,commit:process.env.GITHUB_SHA||null}),{flag:"wx",mode:0o600});}
 const doc=await googleRequest(access,"https://docs.googleapis.com/v1/documents/"+created.documentId+"?includeTabsContent=true",{},fetcher);
 const binding={case_id:runId,state_id:"TEST-STATE",file_id:created.documentId,tab_id:doc.tabs?.[0]?.tabProperties?.tabId,actor_sub:actor};
 check(validDocsTabId(binding.tab_id),"DOC_BOOTSTRAP_TAB");
 const empty=docSnapshot(doc,binding);check(empty.text==="\n","DOC_BOOTSTRAP_NOT_EMPTY");
 const state={schema_version:2,case_id:binding.case_id,state_id:binding.state_id,logical_revision:0,
  operations:[],created_at:new Date().toISOString(),content:{}};
 await googleRequest(access,"https://docs.googleapis.com/v1/documents/"+binding.file_id+":batchUpdate",{
  method:"POST",body:json({writeControl:{requiredRevisionId:empty.revision},
   requests:[{insertText:{location:{tabId:binding.tab_id,index:1},text:await sealAtRest(state,c.D07_MEMORY_ENCRYPTION_KEY,`D07_GOOGLE_DOCS_V2:${binding.case_id}:${binding.state_id}:${binding.file_id}:${binding.tab_id}`)}}]})},fetcher);
 const after=docSnapshot(await googleRequest(access,"https://docs.googleapis.com/v1/documents/"+binding.file_id+"?includeTabsContent=true",{},fetcher),binding);
 assert.deepEqual(await openAtRest(after.text.trimEnd(),c.D07_MEMORY_ENCRYPTION_KEY,`D07_GOOGLE_DOCS_V2:${binding.case_id}:${binding.state_id}:${binding.file_id}:${binding.tab_id}`),state);
 check(after.revision!==empty.revision,"BOOTSTRAP_READBACK_REVISION");
 if(bootstrap){
  // Existing OAuth grant is checked with Google above. Never store plaintext refresh tokens.
  const sealed=await sealAtRest({refresh_token:c.GOOGLE_REFRESH_TOKEN,email:"aldofloresp@gmail.com",
   access_sub:actor,connectedAt:new Date().toISOString()},c.ENCRYPTION_MASTER_KEY,"KV:google-connection");
  const path="/storage/kv/namespaces/"+STAGING_KV+"/values/google-connection";
  // Preserve the previous encrypted connection before replacing a valid vault.
  // The backup stays in the same private staging namespace, never in artifacts.
  const previous=await cf(c,path,{},fetcher,{missing:true});
  if(previous){
   const encrypted=await previous.text();
   check(encrypted.length>0&&Buffer.byteLength(encrypted)<=65536,"VAULT_BACKUP_INVALID");
   const backup=path+"-backup-"+runId;
   check(await cf(c,backup,{},fetcher,{missing:true})===null,"VAULT_BACKUP_ALREADY_EXISTS");
   await cf(c,backup,{method:"PUT",headers:{"content-type":"text/plain"},body:encrypted},fetcher);
   check(await (await cf(c,backup,{},fetcher)).text()===encrypted,"VAULT_BACKUP_READBACK");
  }
  await cf(c,path,{method:"PUT",headers:{"content-type":"text/plain"},body:sealed},fetcher);
  const readback=await (await cf(c,path,{},fetcher)).text();check(readback===sealed,"VAULT_READBACK");
 }
 await writeFile(file,json(binding),{flag:"wx",mode:0o600});
 return binding;
}
export function workerSecrets(c,binding,{rotateReceipt=false}={}){
 check(binding.case_id?.startsWith("TEST-ACTIONS-")&&validId(binding.file_id)&&validDocsTabId(binding.tab_id)&&binding.actor_sub,"BINDING");
 return {
  d06_bridge:{D06_BRIDGE_TOKEN:c.D06_BRIDGE_TOKEN,PYTHON_VERIFIER_TOKEN:c.D06_TRANSPORT_TOKEN,PYTHON_VERIFIER_URL:c.PYTHON_VERIFIER_URL},
  d07_storage:{D07_STORAGE_TOKEN:c.D07_STORAGE_TOKEN},
  frontal:{ENCRYPTION_MASTER_KEY:c.ENCRYPTION_MASTER_KEY,D07_MEMORY_ENCRYPTION_KEY:c.D07_MEMORY_ENCRYPTION_KEY,D06_BRIDGE_TOKEN:c.D06_BRIDGE_TOKEN,D07_STORAGE_TOKEN:c.D07_STORAGE_TOKEN,GOOGLE_CLIENT_ID:c.GOOGLE_CLIENT_ID,
   GOOGLE_CLIENT_SECRET:c.GOOGLE_CLIENT_SECRET,D07_GOOGLE_ACCESS_SUB:binding.actor_sub,
   D07_CASE_ACL:json([{case_id:binding.case_id,state_id:binding.state_id,file_id:binding.file_id,tab_id:binding.tab_id,
    storage_kind:"GOOGLE_DRIVE",principals:[binding.actor_sub]}]),
   ...(rotateReceipt?{D07_RECEIPT_KEY:c.D07_RECEIPT_KEY}:{})}
 };
}
export function configureSecrets(c,binding,{rotateReceipt=false,run=spawnSync}={}){
 const child={...process.env,...c};for(const n of secretNames)if(n!=="CLOUDFLARE_API_TOKEN")delete child[n];
 for(const [target,values]of Object.entries(workerSecrets(c,binding,{rotateReceipt}))){
  const args=[fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js",import.meta.url)),"secret","bulk","--config","wrangler.staging.toml",...(target==="frontal"?[]:["--env",target])];
  const r=run(process.execPath,args,{input:json(values),encoding:"utf8",env:child,stdio:["pipe","pipe","pipe"]});
  check(!r.error&&r.status===0,"SECRET_INSTALL_"+target.toUpperCase());
 }
}
export async function front(c,actor,path,{body,verify=true,identity=true,chat="B",fetcher=fetch}={}){
 check(path.startsWith("/api/d07/memory")&&!path.startsWith("//"),"FRONTAL_PATH");
 const raw=body===undefined?undefined:json(body);
 const headers={"x-fable-chat":chat,...(raw===undefined?{}:{"content-type":"application/json"}),
  ...(identity?{cookie:"CF_Authorization="+c.STAGING_ACCESS_JWT,"cf-access-jwt-assertion":c.STAGING_ACCESS_JWT}:{})};
 const r=new Request(ORIGIN+path,{method:raw===undefined?"GET":"POST",headers,...(raw===undefined?{}:{body:raw})});
 if(verify)headers["x-fable-verification"]=json(await issueD06(r,{principalSub:actor,signingKey:c.D06_SIGNING_KEY,envelope:envelope(raw||path)}));
 return fetcher(r.url,{method:r.method,headers,body:raw,redirect:"manual",signal:AbortSignal.timeout(30000)});
}
export function verifyReceipt(receipt,c,binding){
 check(receipt&&/^[a-f0-9]{64}$/.test(receipt.signature||""),"RECEIPT_SIGNATURE_FORMAT");
 const signature=createHmac("sha256",c.D07_RECEIPT_KEY).update(json(receipt.payload)).digest();
 check(timingSafeEqual(signature,Buffer.from(receipt.signature,"hex")),"RECEIPT_SIGNATURE");
 const p=receipt.payload;
 check(p.schema_version===2&&p.snapshot_representation==="DOCS_SINGLE_TAB_TEXT_UTF8_V1"&&p.status==="PASS_READBACK"&&p.storage_kind==="GOOGLE_DRIVE"&&p.case_id===binding.case_id&&p.state_id===binding.state_id&&
  p.file_id===binding.file_id&&p.tab_id===binding.tab_id&&p.actor_sub===binding.actor_sub&&p.preserved_fields===true&&
  p.logical_revision===1&&typeof p.native_revision_before==="string"&&typeof p.native_revision_after==="string"&&p.saved_at&&p.readback_at,"RECEIPT_BINDING");
 return p;
}
export async function exerciseDrive(c,binding,{fetcher=fetch,waiter=wait}={}){
 const actor=binding.actor_sub,query="/api/d07/memory?"+new URLSearchParams({case_id:binding.case_id,state_id:binding.state_id});
 const denied=await front(c,actor,query,{verify:false,fetcher});check(denied.status===403,"D06_NEGATIVE");
 const anonymous=await front(c,actor,query,{identity:false,verify:false,fetcher});check([302,303,401,403].includes(anonymous.status),"ACCESS_NEGATIVE");
 let before;
 for(let attempt=0;attempt<6;attempt++){
  const r=await front(c,actor,query,{fetcher});
  if(r.status===200){before=await reply(r,"INITIAL_GET");break;}
  const safe=new Set(["D06_VERIFICATION_DENIED","CASE_ACCESS_DENIED","UNAUTHORIZED"]);
  let reason,gate;
  if(r.status!==503)try{const body=await r.text();if(Buffer.byteLength(body)<=8192){const parsed=JSON.parse(body);reason=parsed.error;
   const gates=new Set(["TEST_REFERENCE","ACL_PARSE","ACL_SHAPE","ACL_MATCH","ACL_STORAGE","ACL_FILE","ACL_TAB","ACL_PRINCIPAL","ACL_FILE_REUSED"]);
   if(reason==="CASE_ACCESS_DENIED"&&gates.has(parsed.denial_gate))gate=parsed.denial_gate;
  }}catch{}
  // A freshly injected TEST ACL may not yet be visible at this edge.
  // Retry only reads for this exact binding; never retry D06/authentication denial or any write.
  const pending=r.status===503 || (r.status===403&&reason==="CASE_ACCESS_DENIED");
  if(!pending || attempt>=5)throw new RemoteError("INITIAL_GET_HTTP_"+r.status+(safe.has(reason)?"_"+reason:"")+(gate?"_"+gate:""));
  await waiter(Math.min(2000*2**attempt,30000));
 }
 check(before?.readback?.logical_revision===0&&json(before.content)==="{}","FIXTURE_NOT_EMPTY");
 const body={case_id:binding.case_id,state_id:binding.state_id,storage_kind:"GOOGLE_DRIVE",
  operation_id:"TEST-OP-"+randomUUID(),expected_revision:0,expected_native_revision:before.readback.native_revision,
  content:{objective:"synthetic: remote Chat A",pending:["synthetic: verify Chat B"],run_id:binding.case_id}};
 const write=await reply(await front(c,actor,"/api/d07/memory",{body,chat:"A",fetcher}),"CHAT_A_POST");
 check(write.ok===true&&write.storage_kind==="GOOGLE_DRIVE","CHAT_A_RESULT");
 const p=verifyReceipt(write.receipt,c,binding);check(p.operation_id===body.operation_id,"OPERATION_BINDING");
 const loaded=await reply(await front(c,actor,query,{chat:"B",fetcher}),"CHAT_B_GET");
 assert.deepEqual(loaded.content,body.content);
 check(loaded.storage_kind==="GOOGLE_DRIVE"&&loaded.readback.native_revision===p.native_revision_after&&
  loaded.readback.logical_revision===1&&loaded.readback.snapshot_sha256===p.snapshot_sha256,"CHAT_B_READBACK");
 const access=await google(c,fetcher);
 const snapshot=docSnapshot(await googleRequest(access,"https://docs.googleapis.com/v1/documents/"+binding.file_id+"?includeTabsContent=true",{},fetcher),binding);
 const state=await openAtRest(snapshot.text.slice(0,-1),c.D07_MEMORY_ENCRYPTION_KEY,`D07_GOOGLE_DOCS_V2:${binding.case_id}:${binding.state_id}:${binding.file_id}:${binding.tab_id}`);
 assert.deepEqual(state.content,body.content);check(state.case_id===binding.case_id&&state.state_id===binding.state_id&&state.logical_revision===1,"DIRECT_STATE");
 check(sha(snapshot.text)===p.snapshot_sha256&&snapshot.revision===p.native_revision_after,"DIRECT_DOC_SNAPSHOT");
 check(state.operations.length===1&&state.operations[0].operation_id===body.operation_id&&state.operations[0].receipt_file_id===p.receipt_file_id,"DIRECT_LEDGER");
 check(validId(p.receipt_file_id),"RECEIPT_FILE");
 const canonicalReceipt=await googleRequest(access,"https://www.googleapis.com/drive/v3/files/"+p.receipt_file_id+"?alt=media",{},fetcher);
 verifyReceipt(canonicalReceipt,c,binding);assert.deepEqual(canonicalReceipt,write.receipt);
 // Same operation, body and expected revisions; new D06 attestation. Never change operation_id to conceal ambiguity.
 const replay=await reply(await front(c,actor,"/api/d07/memory",{body,chat:"A",fetcher}),"REPLAY");
 assert.deepEqual(replay.receipt,write.receipt);
 return {status:"PASS",scope:"TEST remote HTTP + independently retrieved Docs text and signed Drive receipt",
  case_id:binding.case_id,state_id:binding.state_id,file_id:binding.file_id,operation_id:body.operation_id,
  verifier_version:D06_VERIFIER_VERSION,policy_sha256:D06_POLICY_SHA256,snapshot_sha256:p.snapshot_sha256,
  checks:["access_missing_denied","d06_missing_denied","chat_a_post","chat_b_get","direct_docs","signed_receipt","idempotent_replay"],
  separate_human_logins:"NOT_TESTED",other_identity:"NOT_TESTED",recovery:"NOT_TESTED",readyForCases:false,
  commit:process.env.GITHUB_SHA||null,observed_at:new Date().toISOString()};
}
export async function stepReport({mode,error,env=process.env}={}){
 if(!env.REMOTE_PUBLIC_DIR)return;
 check(["--preflight","--prepare","--configure-secrets","--execute"].includes(mode),"INVALID_STEP");
 const codes=/^(?:MISSING_[A-Z_]+|INVALID_[A-Z_]+|ACCESS_[A-Z_]+|GOOGLE_[A-Z_0-9]+|PYTHON_[A-Z_0-9]+|VAULT_[A-Z_0-9]+|MAINTENANCE_NOT_CONFIRMED|REMOTE_STEP_FAILED_NO_PASS)$/;
 const code=error instanceof RemoteError&&codes.test(error.code)?error.code:"REMOTE_STEP_FAILED_NO_PASS";
 const report={status:error?"FAIL":"PASS",step:mode,run_id:env.GITHUB_RUN_ID||null,
  run_attempt:env.GITHUB_RUN_ATTEMPT||null,commit:env.GITHUB_SHA||null,observed_at:new Date().toISOString(),
  ...(error?{error:code}:{}),readyForCases:false};
 await mkdir(env.REMOTE_PUBLIC_DIR,{recursive:true});
 await writeFile(resolve(env.REMOTE_PUBLIC_DIR,"step-"+mode.slice(2)+".json"),json(report),{mode:0o600,flag:"wx"});
}
async function main(){
 const args=new Set(process.argv.slice(2)),mode=["--preflight","--prepare","--configure-secrets","--execute"].find(a=>args.has(a));
 if(!mode){console.log("PLAN ONLY: TEST staging; use documented GitHub Actions inputs. No network or mutation.");return;}
 const c=config(),privateDir=process.env.REMOTE_PRIVATE_DIR;
 check(privateDir,"PRIVATE_DIRECTORY_REQUIRED");
 if(mode==="--configure-secrets"){
  check(args.has("--maintenance-confirmed"),"MAINTENANCE_NOT_CONFIRMED");
  const binding=JSON.parse(await readFile(resolve(privateDir,"binding.json"),"utf8"));
  const actor=await human(c,{minTTL:120});check(binding.actor_sub===actor,"BINDING_PRINCIPAL");
  const rotate=args.has("--rotate-receipt-key");
  if(rotate)check(process.env.RECEIPT_PLAN==="D07_RECEIPTS_PLAN_CONFIRMED","RECEIPT_PLAN_REQUIRED");
  configureSecrets(c,binding,{rotateReceipt:rotate});console.log("PASS: worker secrets installed through stdin; no plaintext refresh/signing keys in Workers.");return;
 }
 const actor=await human(c,{minTTL:mode==="--preflight"?1200:120});
 if(mode==="--preflight"){await google(c);await preflightHost(c,actor);console.log("PASS: human Access, Google identity/scope and Python d06-2 preflight.");return;}
 check(args.has("--maintenance-confirmed"),"MAINTENANCE_NOT_CONFIRMED");
 if(mode==="--prepare"){
  await prepare(c,{actor,runId:"TEST-ACTIONS-"+process.env.GITHUB_RUN_ID+"-"+process.env.GITHUB_RUN_ATTEMPT,
   privateDir,publicDir:process.env.REMOTE_PUBLIC_DIR,bootstrap:args.has("--bootstrap-vault")});
  console.log("PASS: fresh TEST Doc initialized with CAS/readback; private binding saved.");return;
 }
 const binding=JSON.parse(await readFile(resolve(privateDir,"binding.json"),"utf8"));check(binding.actor_sub===actor,"BINDING_PRINCIPAL");
 const report=await exerciseDrive(c,binding);check(process.env.REMOTE_PUBLIC_DIR,"PUBLIC_DIRECTORY_REQUIRED");
 await mkdir(process.env.REMOTE_PUBLIC_DIR,{recursive:true});
 await writeFile(resolve(process.env.REMOTE_PUBLIC_DIR,"drive-e2e.json"),json(report),{mode:0o600,flag:"wx"});
 console.log("PASS: remote TEST Drive E2E and independent receipt/snapshot verification.");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const mode=["--preflight","--prepare","--configure-secrets","--execute"].find(a=>process.argv.includes(a));
 try{await main();if(mode)await stepReport({mode});}
 catch(e){
  console.error(e instanceof RemoteError?e.code:"REMOTE_STEP_FAILED_NO_PASS");process.exitCode=1;
  try{if(mode)await stepReport({mode,error:e});}catch{console.error("STEP_REPORT_UNAVAILABLE");}
 }
}
