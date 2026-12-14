import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,SignJWT} from 'jose';
import {forwardStagingMemory,authorizeInternalStaging,STAGING_INGRESS_ORIGIN} from '../.test-build/memory-v2/staging-ingress.js';

const origin=STAGING_INGRESS_ORIGIN+'/v2/memory';
const testCase='TEST-D06-STAGING-CI';
const id='a'.repeat(32)+'.access';
const domain='test-tenant.cloudflareaccess.com';
const env={MEMORY_V2_TEST_ONLY:'true',D06_INTERNAL_STAGING_ENABLED:'true',ACCESS_STAGING_MACHINE_ONLY:'true',
 ACCESS_STAGING_MACHINE_CLIENT_ID:id,ACCESS_ALLOWED_EMAIL:'owner@example.org',
 ACCESS_TEAM_DOMAIN:domain,ACCESS_AUD:'canonical-human',D06_STAGING_INGRESS_AUD:'staging-machine'};
const {privateKey,publicKey}=await generateKeyPair('RS256');
const keyset=async()=>publicKey;
async function request({aud='staging-machine',claims={sub:'',type:'app',common_name:id},url=origin+'?case_id='+testCase,init={}}={}){
 const jwt=await new SignJWT(claims).setProtectedHeader({alg:'RS256'}).setIssuer('https://'+domain)
 .setAudience(aud).setExpirationTime('2m').sign(privateKey);
 return new Request(url,{...init,headers:{...init.headers,'cf-access-jwt-assertion':jwt}});
}
test('named entry accepts only the separate staging audience and signed machine',async()=>{
 const accepted=await authorizeInternalStaging(await request(),env,keyset);
 assert.deepEqual(accepted.principal,{kind:'machine',sub:'cf-access-machine:'+id});
 for(const params of [{aud:'canonical-human'},{claims:{sub:'owner',type:'app',email:'owner@example.org'}},
  {claims:{sub:'',type:'app',common_name:'b'.repeat(32)+'.access'}}]){
  assert.equal((await authorizeInternalStaging(await request(params),env,keyset)).denied.status,401);
 }
});
test('staging ingress cannot process other cases, semantic requests or a different host',async()=>{
 const other=await request({url:origin+'?case_id=TEST-OTHER'});
 assert.equal((await authorizeInternalStaging(other,env,keyset)).denied.status,403);
 const semantic=await request({url:origin,init:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({case_id:testCase,action:'semantic_embed'})}});
 assert.equal((await authorizeInternalStaging(semantic,env,keyset)).denied.status,403);
 const wrong=await request({url:'https://wrong.example/v2/memory?case_id='+testCase});
 assert.equal((await authorizeInternalStaging(wrong,env,keyset)).denied.status,404);
 for(const patch of [{D06_INTERNAL_STAGING_ENABLED:undefined},{MEMORY_V2_TEST_ONLY:'false'},
    {D06_STAGING_INGRESS_AUD:env.ACCESS_AUD}]){
  assert.equal((await authorizeInternalStaging(await request(),{...env,...patch},keyset)).denied.status,404);
 }
});
test('frontal gateway forwards only by binding and drops service credentials',async()=>{
 let received;
 const binding={fetch:async r=>{received=r;return new Response(null,{status:204})}};
 const req=await request({init:{headers:{'cf-access-client-id':'synthetic','cf-access-client-secret':'synthetic'}}});
 assert.equal((await forwardStagingMemory(req,{})).status,404);
 assert.equal((await forwardStagingMemory(req,{D06_STAGING_GATEWAY_ENABLED:'true'})).status,503);
 assert.equal((await forwardStagingMemory(req,{D06_STAGING_GATEWAY_ENABLED:'true',MEMORY_V2_CANONICAL_TEST:binding})).status,204);
 assert.equal(received.url,req.url);
 assert.equal(received.headers.get('cf-access-jwt-assertion'),req.headers.get('cf-access-jwt-assertion'));
 assert.equal(received.headers.has('cf-access-client-secret'),false);
 const cookie=await request({init:{headers:{cookie:'synthetic'}}});
 assert.equal((await forwardStagingMemory(cookie,{D06_STAGING_GATEWAY_ENABLED:'true',MEMORY_V2_CANONICAL_TEST:binding})).status,401);
});
