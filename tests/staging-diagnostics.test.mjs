import test from "node:test";
import assert from "node:assert/strict";
import {diagnose,diagnosticConfig,diagnosticSecrets} from "../scripts/diagnose-staging.js";
import {RemoteError} from "../scripts/test-remote-e2e-drive.js";
import {D06_POLICY_SHA256,D06_VERIFIER_VERSION} from "../src/d06-context.mjs";
const env={STAGING_ACCESS_JWT:"synthetic-jwt",D06_SIGNING_KEY:"1".repeat(64),D06_TRANSPORT_TOKEN:"2".repeat(64),
 PYTHON_VERIFIER_URL:"https://synthetic.onrender.com/verify",GITHUB_RUN_ID:"123",GITHUB_SHA:"synthetic-sha"};
const valid={status:"PASS",verifier_version:D06_VERIFIER_VERSION,policy_sha256:D06_POLICY_SHA256};
test("diagnostics require only Access/Python secrets and never consume Google or Cloudflare credentials",async()=>{
 assert.equal(diagnosticSecrets.length,4);
 const c=diagnosticConfig({...env,GOOGLE_REFRESH_TOKEN:"must-not-use",CLOUDFLARE_API_TOKEN:"must-not-use"});
 assert.deepEqual(Object.keys(c),diagnosticSecrets);
 const report=await diagnose(env,{authorize:async(c,options)=>{assert.equal(options.minTTL,120);return "private-subject";},
  verify:async(c,actor)=>{assert.equal(actor,"private-subject");return valid;}});
 assert.equal(report.status,"PASS");assert.equal(report.google,"NOT_TESTED");assert.equal(report.drive_e2e,"NOT_TESTED");
 assert.equal(report.worker_service_binding,"NOT_TESTED");assert.equal(report.readyForCases,false);
 assert.ok(!JSON.stringify(report).includes("private-subject"));
});
test("failed Access or configuration blocks signed Python calls",async()=>{
 for(const name of diagnosticSecrets)assert.throws(()=>diagnosticConfig({...env,[name]:""}),new RegExp("MISSING_"+name));
 assert.throws(()=>diagnosticConfig({...env,PYTHON_VERIFIER_URL:"https://host/verify?token=private"}),/INVALID_PYTHON_URL/);
 assert.throws(()=>diagnosticConfig({...env,D06_TRANSPORT_TOKEN:env.D06_SIGNING_KEY}),/KEYS_MUST_DIFFER/);
 const verify=()=>assert.fail("Python must not be contacted");
 const report=await diagnose(env,{authorize:async()=>{throw new RemoteError("ACCESS_JWT_INVALID");},verify});
 assert.equal(report.checks.access.error,"ACCESS_JWT_INVALID");assert.equal(report.checks.python.status,"NOT_TESTED");
 assert.equal((await diagnose({...env,D06_SIGNING_KEY:""},{verify})).configuration.status,"FAIL");
});
test("Python failures, mismatched context and private provider errors cannot become a diagnostic PASS",async()=>{
 for(const result of [{status:"PASS"},{...valid,verifier_version:"old"},{...valid,policy_sha256:"wrong"}]){
  const report=await diagnose(env,{authorize:async()=>"owner",verify:async()=>result});
  assert.equal(report.status,"FAIL");assert.equal(report.checks.python.error,"PYTHON_CONTEXT_OR_LATENCY");
 }
 const report=await diagnose(env,{authorize:async()=>"owner",verify:async()=>{throw Error("private-provider-secret");}});
 assert.equal(report.status,"FAIL");assert.equal(report.checks.python.error,"DIAGNOSTIC_OPERATION_FAILED");
 assert.ok(!JSON.stringify(report).includes("private-provider-secret"));
});
