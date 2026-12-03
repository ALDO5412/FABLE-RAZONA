// Staging preflight only. OAuth remains the default; never fallback after a failure.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {google,RemoteError} from './test-remote-e2e-drive.js';

export const googleSecrets=['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_REFRESH_TOKEN'];
export const serviceAccountFields=['GOOGLE_SERVICE_ACCOUNT_KEY','GOOGLE_SERVICE_ACCOUNT_KEY_FILE',
 'GOOGLE_SERVICE_ACCOUNT_EMAIL','GOOGLE_SERVICE_ACCOUNT_TEST_FILE_ID','GOOGLE_SERVICE_ACCOUNT_TEST_FOLDER_ID'];
export const serviceAccountScope='https://www.googleapis.com/auth/drive.readonly';
export const serviceAccountErrorCodes=new Set([
 'GOOGLE_SERVICE_ACCOUNT_KEY_REQUIRED','GOOGLE_SERVICE_ACCOUNT_KEY_AMBIGUOUS',
 'GOOGLE_SERVICE_ACCOUNT_EMAIL_REQUIRED','GOOGLE_SERVICE_ACCOUNT_FILE_REQUIRED',
 'GOOGLE_SERVICE_ACCOUNT_CONFIGURATION_INVALID','GOOGLE_SERVICE_ACCOUNT_CREDENTIALS_INVALID',
 'GOOGLE_SERVICE_ACCOUNT_KEY_FILE_UNSAFE','GOOGLE_SERVICE_ACCOUNT_IDENTITY_MISMATCH',
 'GOOGLE_SERVICE_ACCOUNT_AUTH_FAILED','GOOGLE_SERVICE_ACCOUNT_DRIVE_UNAVAILABLE',
 'GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_400','GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_401',
 'GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_403','GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_404',
 'GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_429','GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_500',
 'GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_502','GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_503',
 'GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_504','GOOGLE_SERVICE_ACCOUNT_FILE_MISMATCH',
 'GOOGLE_SERVICE_ACCOUNT_FOLDER_MISMATCH','GOOGLE_SERVICE_ACCOUNT_DEPENDENCY_MISSING',
 'GOOGLE_SERVICE_ACCOUNT_RUNNER_FAILED'
]);
export function googleAuthMode(env=process.env){
 const mode=env.GOOGLE_AUTH_MODE||'oauth_user';
 if(!['oauth_user','service_account'].includes(mode))throw new RemoteError('GOOGLE_AUTH_MODE_INVALID');
 return mode;
}
export async function googleServiceAccount(config,{run=spawnSync,env=process.env}={}){
 const key=config.GOOGLE_SERVICE_ACCOUNT_KEY,file=config.GOOGLE_SERVICE_ACCOUNT_KEY_FILE;
 if(!key&&!file)throw new RemoteError('GOOGLE_SERVICE_ACCOUNT_KEY_REQUIRED');
 if(key&&file)throw new RemoteError('GOOGLE_SERVICE_ACCOUNT_KEY_AMBIGUOUS');
 if(!config.GOOGLE_SERVICE_ACCOUNT_EMAIL)throw new RemoteError('GOOGLE_SERVICE_ACCOUNT_EMAIL_REQUIRED');
 if(!config.GOOGLE_SERVICE_ACCOUNT_TEST_FILE_ID)throw new RemoteError('GOOGLE_SERVICE_ACCOUNT_FILE_REQUIRED');
 const childEnv={...env,PYTHONDONTWRITEBYTECODE:'1'};
 // Preserve proxy/CA trust. No OAuth, Access, D06 or Cloudflare secrets in the child environment.
 for(const name of Object.keys(childEnv))if(/^(?:GOOGLE_|STAGING_|D06_|D07_|CLOUDFLARE_)/.test(name))delete childEnv[name];
 delete childEnv.GH_TOKEN;
 delete childEnv.GITHUB_TOKEN;
 const result=run('python3',[fileURLToPath(new URL('./staging-service-account.py',import.meta.url)),'--execute'],{
  input:JSON.stringify({key_json:key||null,key_file:file||null,expected_email:config.GOOGLE_SERVICE_ACCOUNT_EMAIL,
   test_file_id:config.GOOGLE_SERVICE_ACCOUNT_TEST_FILE_ID,test_folder_id:config.GOOGLE_SERVICE_ACCOUNT_TEST_FOLDER_ID||null}),
  encoding:'utf8',env:childEnv,stdio:['pipe','pipe','pipe'],timeout:45000,maxBuffer:16384,shell:false});
 let report;
 try{report=JSON.parse(result.stdout);}catch{throw new RemoteError('GOOGLE_SERVICE_ACCOUNT_RUNNER_FAILED');}
 if(result.error||result.status!==0||report.status!=='PASS')
  throw new RemoteError(serviceAccountErrorCodes.has(report.error)?report.error:'GOOGLE_SERVICE_ACCOUNT_RUNNER_FAILED');
 if(report.auth_mode!=='service_account'||report.scope!==serviceAccountScope||report.read_only!==true||
   report.expected_identity_verified!==true||report.file_checked!==true||
   (config.GOOGLE_SERVICE_ACCOUNT_TEST_FOLDER_ID&&report.folder_checked!==true))
  throw new RemoteError('GOOGLE_SERVICE_ACCOUNT_RUNNER_FAILED');
 // Do not reflect child stderr, credentials, tokens, email or file content into artifacts.
 return {mode:'service_account',scope:serviceAccountScope,read_only:true,file_checked:true,
  folder_checked:Boolean(config.GOOGLE_SERVICE_ACCOUNT_TEST_FOLDER_ID)};
}
export async function checkStagingGoogle(env=process.env,{grant=google,serviceAccount=googleServiceAccount}={}){
 const mode=googleAuthMode(env);
 if(mode==='oauth_user'){
  for(const name of googleSecrets)if(typeof env[name]!=='string'||!env[name].trim())throw new RemoteError('MISSING_'+name);
  await grant(Object.fromEntries(googleSecrets.map(name=>[name,env[name]])));
  return {mode};
 }
 return serviceAccount(Object.fromEntries(serviceAccountFields.map(name=>[name,env[name]])));
}
