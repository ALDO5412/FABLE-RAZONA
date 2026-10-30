// Read-only Access/Python probe. No Google grant, Cloudflare token or deployment.
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {human,preflightHost,RemoteError} from "./test-remote-e2e-drive.js";
import {D06_POLICY_SHA256,D06_VERIFIER_VERSION} from "../src/d06-context.mjs";

export const diagnosticSecrets=["STAGING_ACCESS_JWT","D06_SIGNING_KEY","D06_TRANSPORT_TOKEN","PYTHON_VERIFIER_URL"];
export function diagnosticConfig(env=process.env){
 for(const name of diagnosticSecrets)
  if(typeof env[name]!=="string"||!env[name].trim())throw new RemoteError("MISSING_"+name);
 for(const name of ["D06_SIGNING_KEY","D06_TRANSPORT_TOKEN"])
  if(!/^[a-f0-9]{64}$/.test(env[name]))throw new RemoteError("INVALID_"+name);
 if(env.D06_SIGNING_KEY===env.D06_TRANSPORT_TOKEN)throw new RemoteError("KEYS_MUST_DIFFER");
 let endpoint;
 try{endpoint=new URL(env.PYTHON_VERIFIER_URL);}catch{throw new RemoteError("INVALID_PYTHON_URL");}
 if(endpoint.protocol!=="https:"||endpoint.username||endpoint.password||endpoint.search||endpoint.hash||endpoint.pathname!=="/verify")
  throw new RemoteError("INVALID_PYTHON_URL");
 return Object.fromEntries(diagnosticSecrets.map(name=>[name,env[name]]));
}
const configurationErrorCodes=new Set([
 ...diagnosticSecrets.map(name=>"MISSING_"+name),
 "INVALID_D06_SIGNING_KEY","INVALID_D06_TRANSPORT_TOKEN","INVALID_PYTHON_URL","KEYS_MUST_DIFFER"
]);
export function safeError(error){
 return error instanceof RemoteError&&(configurationErrorCodes.has(error.code)||/^(?:ACCESS_(?:JWT_INVALID|JWT_NEAR_EXPIRY|OWNER_MISMATCH)|PYTHON_(?:HEALTH|CONTEXT_OR_LATENCY|VERIFY_HTTP_[0-9]{3}|VERIFY_INVALID_JSON|VERIFY_TOO_LARGE))$/.test(error.code))
  ?error.code:"DIAGNOSTIC_OPERATION_FAILED";
}
export async function diagnose(env=process.env,{authorize=human,verify=preflightHost}={}){
 const report={schema_version:1,status:"FAIL",scope:"READ_ONLY_ACCESS_AND_PYTHON_PREFLIGHT",
  run_id:env.GITHUB_RUN_ID||null,run_attempt:env.GITHUB_RUN_ATTEMPT||null,commit:env.GITHUB_SHA||null,
  observed_at:new Date().toISOString(),verifier_version:D06_VERIFIER_VERSION,policy_sha256:D06_POLICY_SHA256,
  checks:{access:{status:"NOT_TESTED"},python:{status:"NOT_TESTED"}},
  google:"NOT_TESTED",worker_service_binding:"NOT_TESTED",drive_e2e:"NOT_TESTED",readyForCases:false};
 let c,actor;
 try{c=diagnosticConfig(env);}catch(error){report.configuration={status:"FAIL",error:safeError(error),phase:"CONFIGURATION"};return report;}
 try{actor=await authorize(c,{minTTL:120});report.checks.access={status:"PASS"};}
 catch(error){report.checks.access={status:"FAIL",error:safeError(error),phase:"ACCESS_AUTHORIZATION"};return report;}
 try{
  const result=await verify(c,actor);
  if(result?.status!=="PASS"||result.verifier_version!==D06_VERIFIER_VERSION||result.policy_sha256!==D06_POLICY_SHA256)
   throw new RemoteError("PYTHON_CONTEXT_OR_LATENCY");
  report.checks.python={status:"PASS"};report.status="PASS";
 }catch(error){report.checks.python={status:"FAIL",error:safeError(error),phase:"PYTHON_VERIFICATION"};}
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.argv.includes("--execute"))console.log("PLAN ONLY: Access and signed Python preflight; no Google, storage or deployment.");
 else{
  const report=await diagnose();
  try{
   if(!process.env.REMOTE_PUBLIC_DIR)throw Error();
   await mkdir(process.env.REMOTE_PUBLIC_DIR,{recursive:true});
   await writeFile(resolve(process.env.REMOTE_PUBLIC_DIR,"access-python-diagnostics.json"),JSON.stringify(report),{flag:"wx",mode:0o600});
  }catch{console.error("DIAGNOSTIC_REPORT_UNAVAILABLE");process.exitCode=1;}
  console.log(JSON.stringify(report));
  if(report.status!=="PASS")process.exitCode=1;
 }
}
