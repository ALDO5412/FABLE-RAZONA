import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair, SignJWT} from 'jose';
import {verifyAccessPrincipal} from '../.test-build/memory-v2/worker.js';
import {machineMayAccess, STAGING_D06_CASE} from '../src/memory-v2/access-principal.mjs';

const domain='example.cloudflareaccess.com';
const audience='staging-test-audience';
const client='a'.repeat(32)+'.access';
const env={ACCESS_TEAM_DOMAIN:domain,ACCESS_AUD:audience,ACCESS_ALLOWED_EMAIL:'analyst@example.com',
 MEMORY_V2_TEST_ONLY:'true',ACCESS_STAGING_MACHINE_ONLY:'true',ACCESS_STAGING_MACHINE_CLIENT_ID:client};
const key=await generateKeyPair('RS256');
const other=await generateKeyPair('RS256');
const resolver=async()=>key.publicKey;
const machine={type:'app',sub:'',common_name:client};
const human={type:'app',sub:'human',email:'analyst@example.com'};
const token=async (payload, {iss='https://'+domain, aud=audience, exp='1m', privateKey=key.privateKey}={})=>
 new SignJWT(payload).setProtectedHeader({alg:'RS256',kid:'staging'}).setIssuer(iss).setAudience(aud).setExpirationTime(exp).sign(privateKey);
test('Access staging machine assertion uses the signed client ID and a separate principal',async()=>{
 const jwt=await token(machine);
 assert.deepEqual(await verifyAccessPrincipal(jwt,env,resolver),{kind:'machine',sub:'cf-access-machine:'+client});
 for(const diff of [{ACCESS_STAGING_MACHINE_ONLY:'false'},{MEMORY_V2_TEST_ONLY:'false'},{ACCESS_STAGING_MACHINE_CLIENT_ID:'b'.repeat(32)+'.access'}]){
  assert.equal(await verifyAccessPrincipal(jwt,{...env,...diff},resolver),null);
 }
});
test('Access rejects expired, cross-tenant, wrong-audience, forged and mixed assertions',async()=>{
 for(const options of [{exp:'-1m'},{iss:'https://other.cloudflareaccess.com'},{aud:'production'},{privateKey:other.privateKey}])
  assert.equal(await verifyAccessPrincipal(await token(machine,options),env,resolver),null);
 for(const payload of [{...machine,email:human.email},{...machine,sub:human.sub},{...machine,type:'org'},{...human,sub:'cf-access-machine:'+client},{...human,email:'other@example.com'}])
  assert.equal(await verifyAccessPrincipal(await token(payload),env,resolver),null);
});
test('Access human session does not depend on staging credentials',async()=>{
 const {ACCESS_STAGING_MACHINE_ONLY,ACCESS_STAGING_MACHINE_CLIENT_ID,...humanEnv}=env;
 assert.deepEqual(await verifyAccessPrincipal(await token(human),humanEnv,resolver),{kind:'human',sub:'human'});
});
test('machine requests are limited to the one dedicated case and do not enable semantic processing',async()=>{
 const url='https://staging.example.com/v2/memory';
 const request=(body)=>new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal(await machineMayAccess(new Request(url+'?case_id='+STAGING_D06_CASE)),true);
 assert.equal(await machineMayAccess(request({case_id:STAGING_D06_CASE,action:'legal_validate'})),true);
 assert.equal(await machineMayAccess(new Request(url+'?case_id='+STAGING_D06_CASE+'&case_id=TEST-OTHER')),false);
 assert.equal(await machineMayAccess(new Request(url+'?case_id=TEST-OTHER')),false);
 assert.equal(await machineMayAccess(request({case_id:STAGING_D06_CASE,action:'semantic_embed'})),false);
 assert.equal(await machineMayAccess(request({case_id:STAGING_D06_CASE,value:'x'.repeat(33000)})),false);
});
