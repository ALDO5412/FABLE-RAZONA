#!/usr/bin/env node
// Offline, read-only contract verification. This does not certify Cloudflare state.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFileSync(resolve(root,p),'utf8');
export function inspectContract({toml,workflow,e2e}){
 const failures=[];
 const check=(ok,id)=>{if(!ok)failures.push(id);};
 const section=toml.split(/(?=^\[env\.(?:d06_bridge|d07_storage)\]$)/m);
 check(section.length===3,'NAMED_ENVIRONMENTS');
 const front=section[0]||'', d06=section[1]||'',d07=section[2]||'';
 const val=(text,key)=>text.match(new RegExp('^'+key+'\\s*=\\s*"([^"]+)"','m'))?.[1];
 const origin=val(front,'GOOGLE_OAUTH_ORIGIN');
 const team=val(front,'ACCESS_TEAM_DOMAIN');
 const aud=val(front,'ACCESS_AUD');
 check(val(front,'name')==='fable-razona-prod','FRONTEND_NAME');
 check(/^workers_dev\s*=\s*true\s*$/m.test(front),'FRONTEND_WORKERS_DEV');
 check(origin===`https://${val(front,'name')}.aldofloresp.workers.dev`,'OAUTH_ORIGIN_MATCH');
 check(Boolean(team)&&team.endsWith('.cloudflareaccess.com'),'ACCESS_TEAM_DOMAIN');
 check(Boolean(aud)&&/^[a-f0-9]{64}$/i.test(aud),'ACCESS_AUD_FORMAT');
 check(val(front,'READY_FOR_CASES')==='false','REAL_CASES_DISABLED');
 check(val(front,'D07_DRIVE_POLICY')==='PRODUCTION_SYNTHETIC_DRIVE_V1','SYNTHETIC_POLICY');
 check(val(front,'ENABLE_SYNTHETIC_TESTS')==='false','D1_SYNTHETIC_DISABLED');
 for(const [name,part] of [['D06',d06],['D07',d07]]){
  check(/^workers_dev\s*=\s*false\s*$/m.test(part),name+'_PRIVATE');
  check(/^preview_urls\s*=\s*false\s*$/m.test(part),name+'_PREVIEWS_DISABLED');
 }
 for(const [name,part] of [['FRONTEND',front],['D06',d06],['D07',d07]]){
  check(!/^\s*(routes?|custom_domain)\s*=/m.test(part),name+'_NO_ROUTES');
  check(/^preview_urls\s*=\s*false\s*$/m.test(part),name+'_PREVIEWS_DISABLED');
 }
 check(/workflow_dispatch:/.test(workflow),'MANUAL_TRIGGER');
 check(!/^\s+push:/m.test(workflow),'NO_PUSH_TRIGGER');
 check(/github\.ref == 'refs\/heads\/feature\/production-ready'/.test(workflow),'DEPLOY_BRANCH_GUARD');
 check(/environment:\s*production/.test(workflow),'PRODUCTION_ENVIRONMENT');
 check(/--env d06_bridge/.test(read('scripts/provision-prod-workers-no-routes.sh')),'D06_EXPLICIT_ENV');
 check(/--env d07_storage/.test(read('scripts/provision-prod-workers-no-routes.sh')),'D07_EXPLICIT_ENV');
 check(/--env=""/.test(read('scripts/provision-prod-workers-no-routes.sh')),'FRONTEND_EXPLICIT_ENV');
 check(e2e.includes("FABLE_FASE7_E2E_APPROVED")&&e2e.includes("SYNTHETIC_DRIVE_TEST_ONLY"),'E2E_APPROVAL');
 check(e2e.includes("at_rest_encryption_verified:false"),'E2E_ENCRYPTION_DISCLAIMER');
 return {status:failures.length?'FAIL':'PASS_OFFLINE_ONLY',failures,
  remote_access:'NOT_TESTED',deployed_commit:'NOT_TESTED',remote_e2e:'NOT_TESTED',
  encryption_at_rest:'NOT_CERTIFIED',real_cases:'DISABLED'};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const result=inspectContract({toml:read('wrangler.production.toml'),
  workflow:read('.github/workflows/provision-prod-workers-no-routes.yml'),
  e2e:read('scripts/run-e2e-automated.js')});
 console.log(JSON.stringify(result,null,2));
 if(result.failures.length)process.exitCode=1;
}
