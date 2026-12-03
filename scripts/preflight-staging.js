// Read-only staging preflight: Access, signed Python and Google grant/identity.
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {probeGoogleApis} from "./google-api-probe.mjs";
import {oauthCredentialHints} from "./oauth-credential-hints.mjs";
import {diagnose} from "./diagnose-staging.js";
import {human,google,RemoteError} from "./test-remote-e2e-drive.js";
import {checkStagingGoogle,googleAuthMode,googleSecrets,googleServiceAccount,serviceAccountErrorCodes} from "./staging-google-auth.js";

export {googleSecrets};
function googleError(error){
 const fixed=new Set([...googleSecrets.map(name=>"MISSING_"+name),"GOOGLE_SCOPE_OR_TOKEN","GOOGLE_OWNER_MISMATCH",
  "GOOGLE_AUTH_MODE_INVALID",...serviceAccountErrorCodes]);
 return error instanceof RemoteError&&(fixed.has(error.code)||
  /^GOOGLE_(?:REFRESH|IDENTITY)_(?:HTTP_[0-9]{3}|INVALID_JSON|TOO_LARGE)$/.test(error.code)||
  /^GOOGLE_REFRESH_HTTP_[0-9]{3}_(?:INVALID_CLIENT|INVALID_GRANT|UNAUTHORIZED_CLIENT|INVALID_REQUEST|UNSUPPORTED_GRANT_TYPE|INVALID_SCOPE|ACCESS_DENIED)$/.test(error.code))
  ?error.code:"PREFLIGHT_OPERATION_FAILED";
}
export async function preflightStaging(env=process.env,{probe=diagnose,authorize=human,grant=google,serviceAccount=googleServiceAccount,apiProbe=null}={}){
 const report=await probe(env,{authorize:c=>authorize(c,{minTTL:1200})});
 report.scope="READ_ONLY_ACCESS_PYTHON_GOOGLE_PREFLIGHT";
 report.PROMOTE=false;
 report.release_status="VALIDATION_PENDING";
 report.checks.google={status:"NOT_TESTED"};
 if(report.status!=="PASS")return report;
 report.status="FAIL";
 try{
  report.google_auth_mode=googleAuthMode(env);
  const checked=await checkStagingGoogle(env,{grant:async config=>{
   const access=await grant(config);
   if(apiProbe)report.google_api_readiness=await apiProbe(access);
   return access;
  },serviceAccount});
  report.google_auth_mode=checked.mode;
  report.checks.google={status:"PASS"};
  report.google="PASS";report.status="PASS";
 }catch(error){
  report.google="FAIL";report.checks.google={status:"FAIL",error:googleError(error)};
  if(report.google_auth_mode==="oauth_user")report.google_credential_hints=oauthCredentialHints(env);
 }
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.argv.includes("--execute"))console.log("PLAN ONLY: read-only Access/Python/Google preflight; no storage or deployment.");
 else{
  const report=await preflightStaging(process.env,{apiProbe:probeGoogleApis});
  try{
   if(!process.env.REMOTE_PUBLIC_DIR)throw Error();
   await mkdir(process.env.REMOTE_PUBLIC_DIR,{recursive:true});
   await writeFile(resolve(process.env.REMOTE_PUBLIC_DIR,"staging-preflight.json"),JSON.stringify(report),{flag:"wx",mode:0o600});
  }catch{console.error("PREFLIGHT_REPORT_UNAVAILABLE");process.exitCode=1;}
  console.log(JSON.stringify(report));
  if(report.status!=="PASS")process.exitCode=1;
 }
}
