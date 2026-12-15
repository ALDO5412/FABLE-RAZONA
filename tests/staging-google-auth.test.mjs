import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {googleAuthMode,checkStagingGoogle,googleServiceAccount,serviceAccountFields,serviceAccountScope} from '../scripts/staging-google-auth.js';
import {preflightStaging} from '../scripts/preflight-staging.js';
const sa={GOOGLE_AUTH_MODE:'service_account',GOOGLE_SERVICE_ACCOUNT_KEY:'synthetic-key-json',
 GOOGLE_SERVICE_ACCOUNT_EMAIL:'fable-razona-staging@synthetic-project.iam.gserviceaccount.com',
 GOOGLE_SERVICE_ACCOUNT_TEST_FILE_ID:'synthetic-file',GOOGLE_SERVICE_ACCOUNT_TEST_FOLDER_ID:'synthetic-folder',
 GOOGLE_CLIENT_SECRET:'must-not-forward',GOOGLE_REFRESH_TOKEN:'must-not-forward',D06_SIGNING_KEY:'must-not-forward'};
const pass=()=>({status:'PASS',checks:{access:{status:'PASS'},python:{status:'PASS'}},readyForCases:false});
const childPass={status:'PASS',auth_mode:'service_account',scope:serviceAccountScope,read_only:true,
 expected_identity_verified:true,file_checked:true,folder_checked:true};

test('OAuth is the default and service-account mode never needs or forwards OAuth/D06 credentials',async()=>{
 assert.equal(googleAuthMode({}),'oauth_user');
 assert.throws(()=>googleAuthMode({GOOGLE_AUTH_MODE:'unknown'}),/GOOGLE_AUTH_MODE_INVALID/);
 let called=false;
 const result=await checkStagingGoogle(sa,{grant:()=>assert.fail('OAuth must not run'),serviceAccount:async c=>{
  assert.deepEqual(Object.keys(c),serviceAccountFields);assert.equal(c.GOOGLE_REFRESH_TOKEN,undefined);
  assert.equal(c.D06_SIGNING_KEY,undefined);called=true;return {mode:'service_account'};
 }});
 assert.ok(called);assert.equal(result.mode,'service_account');
});
test('Python receives credentials through stdin, preserves proxy trust and returns only safe checks',async()=>{
 const result=await googleServiceAccount(sa,{env:{HTTPS_PROXY:'synthetic-proxy',SSL_CERT_FILE:'synthetic-ca',
  GOOGLE_SERVICE_ACCOUNT_KEY:sa.GOOGLE_SERVICE_ACCOUNT_KEY,STAGING_ACCESS_JWT:'private-jwt',D06_SIGNING_KEY:'private-key',GH_TOKEN:'private-github'},
  run:(cmd,args,options)=>{
   assert.equal(cmd,'python3');assert.ok(args.includes('--execute'));assert.ok(!args.includes(sa.GOOGLE_SERVICE_ACCOUNT_KEY));
   assert.equal(JSON.parse(options.input).key_json,sa.GOOGLE_SERVICE_ACCOUNT_KEY);
   assert.equal(options.env.GOOGLE_SERVICE_ACCOUNT_KEY,undefined);assert.equal(options.env.STAGING_ACCESS_JWT,undefined);
   assert.equal(options.env.D06_SIGNING_KEY,undefined);assert.equal(options.env.HTTPS_PROXY,'synthetic-proxy');
   assert.equal(options.env.GH_TOKEN,undefined);
   assert.equal(options.env.SSL_CERT_FILE,'synthetic-ca');assert.equal(options.timeout,45000);
   return {status:0,stdout:JSON.stringify({...childPass,token:'private-token',email:'private-email'}),stderr:'private-stderr'};
  }});
 assert.equal(result.scope,serviceAccountScope);assert.ok(!JSON.stringify(result).includes('private'));
});
test('missing/ambiguous credentials, denied Drive access and broken child output fail closed',async()=>{
 const never=()=>assert.fail('child must not run');
 await assert.rejects(googleServiceAccount({...sa,GOOGLE_SERVICE_ACCOUNT_KEY:''},{run:never}),/GOOGLE_SERVICE_ACCOUNT_KEY_REQUIRED/);
 await assert.rejects(googleServiceAccount({...sa,GOOGLE_SERVICE_ACCOUNT_KEY_FILE:'also-present'},{run:never}),/GOOGLE_SERVICE_ACCOUNT_KEY_AMBIGUOUS/);
 for(const result of [{status:1,stdout:JSON.stringify({status:'FAIL',error:'GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_403'})},
  {status:0,stdout:'private-invalid-json'}, {status:0,stdout:JSON.stringify({...childPass,file_checked:false})},
  {status:1,stdout:JSON.stringify({status:'FAIL',error:'private-provider-value'})}]){
  await assert.rejects(googleServiceAccount(sa,{run:()=>result}),/GOOGLE_SERVICE_ACCOUNT_(?:DRIVE_HTTP_403|RUNNER_FAILED)/);
 }
});
test('the real Python subprocess rejects malformed JSON without returning key material',async()=>{
 await assert.rejects(googleServiceAccount({...sa,GOOGLE_SERVICE_ACCOUNT_KEY:'synthetic-private-not-json'}),
  {message:'GOOGLE_SERVICE_ACCOUNT_CREDENTIALS_INVALID'});
});
test('Service Account preflight still requires Access/Python and never falls back to user OAuth',async()=>{
 for(const stage of ['access','python']){
  const report=await preflightStaging(sa,{probe:async()=>({status:'FAIL',checks:{[stage]:{status:'FAIL'}}}),
   serviceAccount:()=>assert.fail('SA must not run'),grant:()=>assert.fail('OAuth must not run')});
  assert.equal(report.checks.google.status,'NOT_TESTED');
 }
 const report=await preflightStaging(sa,{probe:async()=>pass(),grant:()=>assert.fail('OAuth must not run'),
  serviceAccount:async()=>({mode:'service_account'})});
 assert.equal(report.status,'PASS');assert.equal(report.google_auth_mode,'service_account');assert.equal(report.readyForCases,false);
 const missing=await preflightStaging({...sa,GOOGLE_SERVICE_ACCOUNT_KEY:''},{probe:async()=>pass(),grant:()=>assert.fail('no fallback')});
 assert.equal(missing.status,'FAIL');assert.equal(missing.checks.google.error,'GOOGLE_SERVICE_ACCOUNT_KEY_REQUIRED');
 const invalid=await preflightStaging({...sa,GOOGLE_AUTH_MODE:'private-mode-value'},{probe:async()=>pass()});
 assert.equal(invalid.checks.google.error,'GOOGLE_AUTH_MODE_INVALID');assert.ok(!JSON.stringify(invalid).includes('private-mode-value'));
});
test('Service Account wiring is limited to PREFLIGHT_ONLY and CI uses only offline tests',async()=>{
 const workflow=await readFile('.github/workflows/staging-deploy.yml','utf8');
 const preflight=workflow.split('  preflight:')[1].split('\n  deploy:')[0];
 const deploy=workflow.split('\n  deploy:')[1];
 assert.ok(preflight.includes('vars.GOOGLE_AUTH_MODE'));assert.ok(preflight.includes('secrets.GOOGLE_SERVICE_ACCOUNT_KEY'));
 assert.ok(!deploy.includes('GOOGLE_SERVICE_ACCOUNT_KEY'));assert.ok(!deploy.includes('GOOGLE_AUTH_MODE'));
 assert.ok(workflow.includes('!inputs.preflight_only'));
});
