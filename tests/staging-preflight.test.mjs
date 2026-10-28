import test from "node:test";
import assert from "node:assert/strict";
import {preflightStaging,googleSecrets} from "../scripts/preflight-staging.js";
import {RemoteError} from "../scripts/test-remote-e2e-drive.js";
const env={GOOGLE_CLIENT_ID:"synthetic-client",GOOGLE_CLIENT_SECRET:"synthetic-secret",GOOGLE_REFRESH_TOKEN:"synthetic-refresh",
 D06_SIGNING_KEY:"must-not-forward",CLOUDFLARE_API_TOKEN:"must-not-forward"};
const pass=()=>({status:"PASS",checks:{access:{status:"PASS"},python:{status:"PASS"}},
 google:"NOT_TESTED",worker_service_binding:"NOT_TESTED",drive_e2e:"NOT_TESTED",readyForCases:false});
test("read-only preflight checks the grant with least-privilege credentials and requires 20-minute Access TTL",async()=>{
 const report=await preflightStaging(env,{probe:async(e,{authorize})=>{assert.equal(e,env);await authorize({STAGING_ACCESS_JWT:"synthetic"});return pass();},
  authorize:async(c,options)=>{assert.equal(options.minTTL,1200);return "synthetic-owner";},
  grant:async c=>{assert.deepEqual(Object.keys(c),googleSecrets);assert.equal(c.GOOGLE_REFRESH_TOKEN,env.GOOGLE_REFRESH_TOKEN);return "private-access-token";}});
 assert.equal(report.status,"PASS");assert.equal(report.google,"PASS");assert.equal(report.checks.google.status,"PASS");
 assert.equal(report.drive_e2e,"NOT_TESTED");assert.equal(report.worker_service_binding,"NOT_TESTED");assert.equal(report.readyForCases,false);
 for(const value of [...Object.values(env),"private-access-token"])assert.ok(!JSON.stringify(report).includes(value));
});
test("failed Access or Python blocks the Google grant probe",async()=>{
 for(const stage of ["access","python"]){
  const report=await preflightStaging(env,{probe:async()=>({...pass(),status:"FAIL",checks:{[stage]:{status:"FAIL"}}}),
   grant:()=>assert.fail("Google must not be contacted")});
  assert.equal(report.status,"FAIL");assert.equal(report.google,"NOT_TESTED");assert.equal(report.checks.google.status,"NOT_TESTED");
 }
});
test("missing Google credentials and invalid grants produce safe failures without storage",async()=>{
 for(const name of googleSecrets){
  const report=await preflightStaging({...env,[name]:""},{probe:async()=>pass(),grant:()=>assert.fail("Google must not be contacted")});
  assert.equal(report.checks.google.error,"MISSING_"+name);assert.equal(report.status,"FAIL");
 }
 const report=await preflightStaging(env,{probe:async()=>pass(),grant:async()=>{throw new RemoteError("GOOGLE_REFRESH_HTTP_400_INVALID_GRANT");}});
 assert.equal(report.checks.google.error,"GOOGLE_REFRESH_HTTP_400_INVALID_GRANT");assert.equal(report.status,"FAIL");
});
test("provider exceptions and configuration-like secret suffixes are never disclosed",async()=>{
 for(const error of [Error("synthetic-private-provider-secret"),new RemoteError("GOOGLE_REFRESH_HTTP_400_PRIVATE_SECRET")]){
  const report=await preflightStaging(env,{probe:async()=>pass(),grant:async()=>{throw error;}});
  assert.equal(report.checks.google.error,"PREFLIGHT_OPERATION_FAILED");
  assert.ok(!JSON.stringify(report).includes(error.message));
 }
});
