import test from "node:test";
import assert from "node:assert/strict";
import {requestDigest,D06_VERIFIER_VERSION,D06_EXCLUDED_HEADERS} from "../src/d06-context.mjs";
import {issueD06} from "../scripts/issue_d06.js";
import {mediate} from "../.test-build/d06-mediation.js";
const url="https://fable-razona-staging.aldofloresp.workers.dev/api/d07/memory";
const request=(headers={},body='{"value":"synthetic:test"}',method="POST",target=url)=>new Request(target,{method,headers:{"content-type":"application/json",authorization:"Bearer synthetic-client",...headers},...(method==="POST"?{body}:{})});
test("D06 v2 ignores all Cloudflare/proxy fields, casing and ordering",async()=>{
 const original=await requestDigest(request());
 const injected={"CF-Connecting-IP":"192.0.2.1","cf-ipcountry":"CL","cf-ray":"different","cf-visitor":"https",
  "cf-ew-via":"42","cf-access-jwt-assertion":"other-jwt","x-forwarded-proto":"https",
  "x-forwarded-for":"198.51.100.1","x-forwarded-host":"proxy.invalid",forwarded:"for=unknown",
  via:"different","accept-encoding":"gzip","content-length":"900",host:"proxy.invalid"};
 for(const h of D06_EXCLUDED_HEADERS)injected[h]="transport-metadata";
 assert.equal(await requestDigest(request(injected)),original);
 assert.equal(await requestDigest(new Request(url,{method:"POST",headers:{"CF-Ray":"another","Content-Type":"application/json",authorization:"Bearer synthetic-client"},body:'{"value":"synthetic:test"}'})),original);
});
test("D06 v2 still binds body, URL/query, method, authorization, cookies, origin and effect headers",async()=>{
 const original=await requestDigest(request());
 for(const headers of [{"content-type":"text/plain"},{authorization:"Bearer changed"},{cookie:"session=changed"},
  {origin:"https://other.invalid"},{"sec-fetch-site":"cross-site"},{"x-fable-operation":"changed"},{"x-csrf-token":"changed"}])
  assert.notEqual(await requestDigest(request(headers)),original);
 assert.notEqual(await requestDigest(request({},"changed")),original);
 assert.notEqual(await requestDigest(request({},undefined,"GET")),original);
 assert.notEqual(await requestDigest(request({},undefined,"POST",url+"?case_id=OTHER")),original);
});
test("D06 issuer and Worker use the same digest across edge injection; changed request is denied",async()=>{
 const signingKey="synthetic-issuer-secret-at-least-32-bytes";
 const envelope={case_id:"TEST-CASE",state_id:"TEST-STATE",action_type:"ANALISIS"};
 const issued=await issueD06(request(),{principalSub:"owner",envelope,signingKey,permissions:["MEMORY_WRITE"]});
 assert.equal(issued.payload.verifier_version,D06_VERIFIER_VERSION);
 const edge=request({"cf-ray":"new-edge","x-forwarded-for":"192.0.2.1","x-fable-verification":JSON.stringify(issued)});
 const env={D06_VERIFIER:{fetch:async req=>{
  const c=await req.json(),token=JSON.parse(c.token);
  return Response.json({status:token.payload.request_sha256===c.request_sha256?"PASS":"FAIL",...c,memory_authorization:token.payload.memory_authorization});
 }}};
 assert.deepEqual(await mediate(edge,env,"owner"),{memory_authorization:issued.payload.memory_authorization});
 const changed=request({"x-fable-verification":JSON.stringify(issued)},"different");
 assert.equal((await mediate(changed,env,"owner")).status,403);
});
test("D06 issuer rejects missing keys and oversized body, digest leaves original body readable",async()=>{
 await assert.rejects(issueD06(request(),{principalSub:"owner",envelope:{},signingKey:"short"}));
 await assert.rejects(requestDigest(request({},"x".repeat(1048577))),/BODY_LIMIT/);
 const r=request();await requestDigest(r);assert.equal(await r.text(),'{"value":"synthetic:test"}');
});

test("D06 actual issuer token is accepted by Python FableGuard and old protocol is rejected",async()=>{
 const {spawnSync}=await import("node:child_process"),{createHash}=await import("node:crypto");
 const signingKey="synthetic-issuer-secret-at-least-32-bytes",output={claims:[]};
 const token=await issueD06(request(),{principalSub:"owner",signingKey,permissions:["MEMORY_WRITE"],envelope:{
  case_id:"TEST-D06-2026",state_id:"TEST-STATE",action_type:"ANALISIS",release_status:"CANDIDATE",
  product_hash:"a".repeat(64),output,output_sha256:createHash("sha256").update(JSON.stringify(output)).digest("hex")}});
 const verify=version=>{
  const result=spawnSync(process.env.D06_PYTHON||"python",["-m","fable_runtime.mediation"],{
   cwd:"plugin-candidate/runtime",encoding:"utf8",env:{...process.env,D06_SIGNING_KEY:signingKey},
   input:JSON.stringify({...token.payload,verifier_version:version,nonce:"synthetic-nonce",token:JSON.stringify(token)})});
  assert.equal(result.status,0,result.stderr);return JSON.parse(result.stdout);
 };
 assert.equal(verify(D06_VERIFIER_VERSION).status,"PASS");
 assert.equal(verify("d06-1").status,"FAIL");
});
