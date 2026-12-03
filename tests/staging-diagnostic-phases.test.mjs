import test from "node:test";
import assert from "node:assert/strict";
import {diagnosticConfig,diagnose,safeError} from "../scripts/diagnose-staging.js";
import {RemoteError} from "../scripts/test-remote-e2e-drive.js";

const env=()=>({
 STAGING_ACCESS_JWT:"synthetic-test-jwt",
 D06_SIGNING_KEY:"a".repeat(64),
 D06_TRANSPORT_TOKEN:"b".repeat(64),
 PYTHON_VERIFIER_URL:"https://example.invalid/verify"
});

test("diagnostic configuration rejects missing secrets without printing values",()=>{
 const c=env();delete c.D06_SIGNING_KEY;
 assert.throws(()=>diagnosticConfig(c),{code:"MISSING_D06_SIGNING_KEY"});
});
test("diagnostic configuration rejects duplicate keys",()=>{
 const c=env();c.D06_TRANSPORT_TOKEN=c.D06_SIGNING_KEY;
 assert.throws(()=>diagnosticConfig(c),{code:"KEYS_MUST_DIFFER"});
});
test("diagnostic configuration rejects unsafe endpoint",()=>{
 const c=env();c.PYTHON_VERIFIER_URL="http://example.invalid/verify";
 assert.throws(()=>diagnosticConfig(c),{code:"INVALID_PYTHON_URL"});
});
test("unknown exceptions are sanitized",()=>{
 assert.equal(safeError(new Error("sensitive-value")),"DIAGNOSTIC_OPERATION_FAILED");
 assert.equal(safeError(new RemoteError("UNRECOGNIZED_SECRET_VALUE")),"DIAGNOSTIC_OPERATION_FAILED");
});
test("config failure stays fail-closed with phase and no secret exposure",async()=>{
 const c=env();c.D06_SIGNING_KEY="private-secret-value";
 const result=await diagnose(c,{authorize:async()=>{throw Error("must not run");}});
 assert.equal(result.status,"FAIL");
 assert.equal(result.configuration.phase,"CONFIGURATION");
 assert.equal(result.configuration.error,"INVALID_D06_SIGNING_KEY");
 assert.equal(result.checks.access.status,"NOT_TESTED");
 assert.equal(result.readyForCases,false);
 assert.ok(!JSON.stringify(result).includes("private-secret-value"));
});
test("Access failure prevents Python probe",async()=>{
 let called=false;
 const result=await diagnose(env(),{authorize:async()=>{throw new RemoteError("ACCESS_JWT_INVALID");},verify:async()=>{called=true;}});
 assert.equal(result.checks.access.phase,"ACCESS_AUTHORIZATION");
 assert.equal(result.checks.python.status,"NOT_TESTED");
 assert.equal(called,false);
});
test("Python 401 is classified and remains fail-closed",async()=>{
 const result=await diagnose(env(),{authorize:async()=>"test-actor",verify:async()=>{throw new RemoteError("PYTHON_VERIFY_HTTP_401");}});
 assert.equal(result.checks.access.status,"PASS");
 assert.equal(result.checks.python.error,"PYTHON_VERIFY_HTTP_401");
 assert.equal(result.checks.python.phase,"PYTHON_VERIFICATION");
 assert.equal(result.readyForCases,false);
});
