import {sealAtRest,openAtRest} from "../src/at-rest.js";
import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";

// Bundle the actual TypeScript gateway and policy. Replace only the external
// credential/Drive boundaries; do not replace ACL or policy implementation.
const mockModules = {
  "./d07-google-drive.mjs": `
    export class DriveStorageError extends Error {constructor(){super("DRIVE_ERROR");this.code="DRIVE_ERROR";this.status=503;}}
    export const validDocsTabId = value => typeof value==="string" && /^[A-Za-z0-9_-]+$/.test(value);
    export class GoogleDriveTransport {
      constructor(options){this.options=options;}
    }
    export class GoogleDriveMemoryStorage {
      constructor(options){this.options=options;}
      async read(){
        globalThis.__d07AtRestCounts.remoteCalls++;
        await this.options.transport.options.accessToken();
        globalThis.__d07AtRestCounts.selectedKey=this.options.encryptionKey;
        return {
          state:{content:{ok:true},logical_revision:1},
          file_id:"synthetic-doc",native_revision:"rev-1",
          snapshot_sha256:"synthetic-sha",snapshot_representation:"synthetic",
          readback_at:"2026-11-05T00:00:00Z"
        };
      }
    }
  `,
  "./google-drive.js": `
    export async function getGoogleDriveAccessToken(){
      globalThis.__d07AtRestCounts.tokenReads++;
      return "synthetic-token";
    }
  `,
  "./d07-storage.js": `
    export class MemoryError extends Error {
      constructor(status,code){super(code);this.status=status;this.code=code;}
    }
    export async function boundedText(stream,limit){
      const value=await new Response(stream).text();
      if(value.length>limit)throw new MemoryError(413,"BODY_TOO_LARGE");
      return value;
    }
  `
};
const built=await build({
  entryPoints:["src/d07-drive-gateway.ts"],bundle:true,write:false,
  platform:"node",format:"esm",target:"es2022",
  plugins:[{
    name:"d07-external-boundaries",
    setup(build){
      build.onResolve({filter:/.*/},args=>
        Object.hasOwn(mockModules,args.path) ? {path:args.path,namespace:"d07-boundary"} : undefined);
      build.onLoad({filter:/.*/,namespace:"d07-boundary"},
        args=>({contents:mockModules[args.path],loader:"js"}));
    }
  }]
});
const {handleD07Drive}=await import("data:text/javascript;base64,"+
  Buffer.from(built.outputFiles[0].text).toString("base64"));

const principal="TEST-OWNER";
const origin="https://fable-razona-staging.aldofloresp.workers.dev";
const aclRow={
  case_id:"TEST-CASE",state_id:"TEST-STATE",storage_kind:"GOOGLE_DRIVE",
  file_id:"synthetic-doc",tab_id:"tab-1",principals:[principal]
};
const envFor=(row,subject=principal)=>({
  D07_STORAGE_KIND:"GOOGLE_DRIVE",
  D07_DRIVE_POLICY:"TEST_DRIVE_DOCS_V1",
  GOOGLE_OAUTH_ORIGIN:origin,
  D07_MEMORY_ENCRYPTION_KEY:"22".repeat(32),
  D07_ENCRYPTION_KEYRING:JSON.stringify({"synthetic-key":{status:"active",material:"33".repeat(32)},"synthetic-rotating":{status:"rotating",material:"44".repeat(32)}}),
  D07_RECEIPT_KEY:"synthetic-receipt-secret-at-least-32-bytes",
  GOOGLE_CLIENT_ID:"synthetic-client",GOOGLE_CLIENT_SECRET:"synthetic-secret",
  D07_GOOGLE_ACCESS_SUB:subject,
  FABLE_AUTH_KV:{get:async()=>null,put:async()=>{},delete:async()=>{}},
  D07_CASE_ACL:JSON.stringify([row])
});
async function invoke(row,subject=principal){
  globalThis.__d07AtRestCounts={tokenReads:0,remoteCalls:0};
  const url=origin+"/?case_id=TEST-CASE&state_id=TEST-STATE";
  const response=await handleD07Drive(new Request(url),envFor(row,subject),subject);
  return {status:response.status,body:await response.json(),
    counts:{...globalThis.__d07AtRestCounts}};
}

test("invalid at_rest metadata returns POLICY_VIOLATION without token or remote calls",async()=>{
  const invalid=[
    {at_rest:null},{at_rest:"true"},{at_rest:1},
    {at_rest:true},
    {at_rest:true,algorithm:"AES256",key_id:"key",status:"active"},
    {at_rest:true,algorithm:"A256GCM",status:"active"},
    {at_rest:true,algorithm:"A256GCM",key_id:"bad key",status:"active"},
    {at_rest:true,algorithm:"A256GCM",key_id:"key",status:"disabled"}
  ];
  for(const metadata of invalid){
    const result=await invoke({...aclRow,...metadata});
    assert.equal(result.status,403,JSON.stringify(metadata));
    assert.equal(result.body.error,"POLICY_VIOLATION");
    assert.deepEqual(result.counts,{tokenReads:0,remoteCalls:0});
  }
});

test("ACL denial takes precedence over at_rest policy",async()=>{
  const result=await invoke({...aclRow,at_rest:true,principals:["OTHER-OWNER"]});
  assert.equal(result.status,403);
  assert.equal(result.body.error,"CASE_ACCESS_DENIED");
  assert.equal(result.body.denial_gate,"ACL_PRINCIPAL");
  assert.deepEqual(result.counts,{tokenReads:0,remoteCalls:0});
});

test("at_rest absent, false and valid metadata continue to Drive boundary",async()=>{
  for(const metadata of [
    {},{at_rest:false},
    {at_rest:true,algorithm:"A256GCM",key_id:"synthetic-key",status:"active"},
    {at_rest:true,algorithm:"A256GCM",key_id:"synthetic-rotating",status:"rotating"}
  ]){
    const result=await invoke({...aclRow,...metadata});
    assert.equal(result.status,200,JSON.stringify(result));
    assert.equal(result.body.ok,true);
    assert.equal(result.counts.tokenReads,1);
    assert.equal(result.counts.remoteCalls,1);
  }
});

test("synthetic ACL rejects unauthorized principal and malformed or ambiguous bindings before credentials",async()=>{
  const cases=[
    {row:{...aclRow,principals:["TEST-OTHER"]},subject:principal,gate:"ACL_PRINCIPAL"},
    {row:{...aclRow,principals:[]},subject:principal,gate:"ACL_PRINCIPAL"},
    {row:{...aclRow,file_id:"invalid file"},subject:principal,gate:"ACL_FILE"},
    {row:{...aclRow,tab_id:"invalid tab"},subject:principal,gate:"ACL_TAB"},
    {row:{...aclRow,storage_kind:"LOCAL_SYNTHETIC"},subject:principal,gate:"ACL_STORAGE"}
  ];
  for(const {row,subject,gate} of cases){
    const result=await invoke(row,subject);
    assert.equal(result.status,403,gate);
    assert.equal(result.body.error,"CASE_ACCESS_DENIED",gate);
    assert.equal(result.body.denial_gate,gate);
    assert.deepEqual(result.counts,{tokenReads:0,remoteCalls:0},gate);
  }
});

test("synthetic authorized ACL permits only its configured principal",async()=>{
  const allowed=await invoke(aclRow,principal);
  assert.equal(allowed.status,200);
  assert.equal(allowed.body.ok,true);
  assert.equal(allowed.counts.tokenReads,1);
  assert.equal(allowed.counts.remoteCalls,1);
  const denied=await invoke(aclRow,"TEST-OTHER");
  assert.equal(denied.status,403);
  assert.equal(denied.body.error,"CASE_ACCESS_DENIED");
  assert.equal(denied.body.denial_gate,"ACL_PRINCIPAL");
  assert.deepEqual(denied.counts,{tokenReads:0,remoteCalls:0});
});

test("H02 integrated gateway resolves distinct key_id to distinct effective encryption keys",async()=>{
  const a=await invoke({...aclRow,at_rest:true,algorithm:"A256GCM",key_id:"synthetic-key",status:"active"});
  const b=await invoke({...aclRow,at_rest:true,algorithm:"A256GCM",key_id:"synthetic-rotating",status:"rotating"});
  assert.equal(a.status,200);assert.equal(b.status,200);
  assert.equal(a.counts.selectedKey,"33".repeat(32));
  assert.equal(b.counts.selectedKey,"44".repeat(32));
  assert.notEqual(a.counts.selectedKey,b.counts.selectedKey);
});
test("H02 gateway rejects unknown, inactive, swapped status and malformed keyring before token/remote",async()=>{
  for(const metadata of [
    {key_id:"unknown",status:"active"},
    {key_id:"synthetic-key",status:"disabled"},
    {key_id:"synthetic-key",status:"rotating"},
    {key_id:"synthetic-rotating",status:"active"}
  ]){
    const result=await invoke({...aclRow,at_rest:true,algorithm:"A256GCM",...metadata});
    assert.equal(result.status,403,JSON.stringify(metadata));
    assert.equal(result.body.error,"POLICY_VIOLATION");
    assert.equal(result.counts.tokenReads,0);assert.equal(result.counts.remoteCalls,0);
  }
});

test("H02 gateway-selected key performs authenticated encryption and decryption; wrong key fails",async()=>{
  const a=await invoke({...aclRow,at_rest:true,algorithm:"A256GCM",key_id:"synthetic-key",status:"active"});
  const b=await invoke({...aclRow,at_rest:true,algorithm:"A256GCM",key_id:"synthetic-rotating",status:"rotating"});
  assert.equal(a.status,200);assert.equal(b.status,200);
  const context="D07:TEST-CASE:TEST-STATE:synthetic-doc:tab-1";
  const payload={synthetic:true,marker:"H02_KEY_SELECTION"};
  const encryptedA=await sealAtRest(payload,a.counts.selectedKey,context);
  assert.deepEqual(await openAtRest(encryptedA,a.counts.selectedKey,context),payload);
  await assert.rejects(openAtRest(encryptedA,b.counts.selectedKey,context),/AT_REST_DENIED/);
  const encryptedB=await sealAtRest(payload,b.counts.selectedKey,context);
  assert.deepEqual(await openAtRest(encryptedB,b.counts.selectedKey,context),payload);
  await assert.rejects(openAtRest(encryptedB,a.counts.selectedKey,context),/AT_REST_DENIED/);
});
