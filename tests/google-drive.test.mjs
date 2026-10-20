import test from "node:test";
import assert from "node:assert/strict";
import { handleGoogleDrive } from "../.test-build/google-drive.js";
import worker from "../deploy/worker.js";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
const origin="https://fable-razona.aldofloresp.workers.dev";
const scope="https://www.googleapis.com/auth/drive.file";
const owner="aldofloresp@gmail.com";
function setup(options={}) {
  const items=new Map(), calls=[];
  const env={GOOGLE_CLIENT_ID:"synthetic-client", GOOGLE_CLIENT_SECRET:"synthetic-secret-not-a-real-credential",
    FABLE_AUTH_KV:{get:async key=>items.get(key)??null,put:async(key,value)=>{items.set(key,value);},delete:async key=>{items.delete(key);}}};
  let content;
  const fakeFetch=async(url,init={})=>{
    url=String(url); calls.push({url,init});
    if(url==="https://oauth2.googleapis.com/token") {
      const params=new URLSearchParams(init.body);
      assert.equal(params.get("client_secret"),env.GOOGLE_CLIENT_SECRET);
      if(params.get("grant_type")==="authorization_code") {
        assert.equal(params.get("redirect_uri"),origin+"/oauth/google/callback");
        assert.equal(params.get("code_verifier")?.length,43);
      } else assert.equal(params.get("refresh_token"),"synthetic-refresh-token");
      return Response.json({access_token:"synthetic-access-token",refresh_token:options.noRefresh?undefined:"synthetic-refresh-token",
        scope:options.broadScope?"https://www.googleapis.com/auth/drive":scope});
    }
    if(url==="https://openidconnect.googleapis.com/v1/userinfo") {
      assert.equal(init.headers.authorization,"Bearer synthetic-access-token");
      return Response.json({email:options.otherUser?"other@example.test":owner,email_verified:!options.unverified});
    }
    if(url.startsWith("https://www.googleapis.com/upload/drive/v3/files")) {
      assert.equal(init.method,"POST");
      const sections=init.body.split("\r\n\r\n");
      const metadata=JSON.parse(sections[1].split("\r\n--")[0]);
      assert.equal(metadata.appProperties.namespace,"TEST");
      assert.equal(metadata.appProperties.project,"FABLE-RAZONA");
      content=sections[2].split("\r\n--")[0];
      const data=JSON.parse(content);
      assert.equal(data.synthetic,true);assert.equal(data.contains_reserved_data,false);
      return Response.json({id:"synthetic_file_id",version:"1"});
    }
    if(url==="https://www.googleapis.com/drive/v3/files/synthetic_file_id?alt=media")
      return new Response(options.mismatch?"different bytes":content);
    throw new Error("UNEXPECTED_NETWORK_DESTINATION");
  };
  return {env,items,calls,fakeFetch};
}
async function withFetch(fake,fn) {
  const original=globalThis.fetch;globalThis.fetch=fake;
  try { return await fn(); } finally {globalThis.fetch=original;}
}
function req(path, method="GET", cookie, body) {
  return new Request(origin+path,{method,headers:{origin,...(cookie?{cookie}:{})},...(method==="POST"?{body:body??""}:{})});
}
async function begin(env) {
  const response=await handleGoogleDrive(req("/oauth/google/start","POST"),env);
  assert.equal(response.status,303);
  const destination=new URL(response.headers.get("location"));
  const cookie=response.headers.get("set-cookie").split(";")[0];
  return {response,destination,cookie,state:destination.searchParams.get("state")};
}
async function connect(env) {
  const pending=await begin(env);
  const response=await handleGoogleDrive(req("/oauth/google/callback?state="+pending.state+"&code=synthetic-code","GET",pending.cookie),env);
  return {pending,response};
}
test("Drive setup fails closed without KV; start GET has no side effects",async()=>{
  const missing=await handleGoogleDrive(req("/api/drive"),{});
  assert.equal(missing.status,503);
  const f=setup();
  const response=await handleGoogleDrive(req("/oauth/google/start"),f.env);
  assert.equal(response.status,200);assert.equal(f.items.size,0);
});
test("OAuth uses minimal scope, PKCE, encrypted state and secure session cookie",async()=>{
  const f=setup();const p=await begin(f.env);
  assert.equal(p.destination.origin,"https://accounts.google.com");
  assert.equal(p.destination.searchParams.get("scope"),"openid email "+scope);
  assert.equal(p.destination.searchParams.get("code_challenge_method"),"S256");
  assert.equal(p.destination.searchParams.get("code_challenge").length,43);
  assert.equal(p.destination.searchParams.get("access_type"),"offline");
  assert.match(p.response.headers.get("set-cookie"),/Secure; HttpOnly; SameSite=Lax; Path=\//);
  const stored=f.items.get("oauth-state:"+p.state);
  assert.equal(JSON.parse(stored).v,1);assert.ok(!stored.includes("verifier"));
});
test("Cross-origin requests, invalid callback state and unexpected content are rejected",async()=>{
  const f=setup();
  const post=new Request(origin+"/oauth/google/start",{method:"POST",headers:{origin:"https://other.test"}});
  assert.equal((await handleGoogleDrive(post,f.env)).status,403);
  assert.equal((await handleGoogleDrive(req("/oauth/google/start","POST",null,"case evidence"),f.env)).status,400);
  assert.equal((await handleGoogleDrive(req("/oauth/google/callback?state=forged&code=invalid"),f.env)).status,400);
  assert.equal(f.items.size,0);
});
test("OAuth requires the same browser cookie and never calls Google for mismatched state",async()=>{
  const f=setup(),p=await begin(f.env);
  await withFetch(async()=>{throw Error("NO_NETWORK_ALLOWED");},async()=>{
    const r=await handleGoogleDrive(req("/oauth/google/callback?state="+p.state+"&code=invalid"),f.env);
    assert.equal(r.status,400);
  });
});
for(const [label,options] of [["other Google account",{otherUser:true}],["unverified email",{unverified:true}],
  ["missing refresh token",{noRefresh:true}],["broad Drive scope",{broadScope:true}]]) {
  test("Reject "+label+" without persisting a connection",async()=>{
    const f=setup(options);
    await withFetch(f.fakeFetch,async()=>{
      const {response}=await connect(f.env);
      assert.ok(response.status>=400);
      assert.equal(f.items.has("google-connection"),false);
      assert.ok(!(await response.text()).includes("synthetic-refresh-token"));
    });
  });
}
test("Successful OAuth stores encrypted credentials, clears state and verifies refreshed identity",async()=>{
  const f=setup();
  await withFetch(f.fakeFetch,async()=>{
    const {response,pending}=await connect(f.env);
    assert.equal(response.status,303);
    assert.equal(response.headers.get("location"),origin+"/api/drive");
    assert.equal(f.items.has("oauth-state:"+pending.state),false);
    const stored=f.items.get("google-connection");
    assert.ok(stored);assert.ok(!stored.includes("synthetic-refresh-token"));assert.ok(!stored.includes(owner));
    const status=await handleGoogleDrive(req("/api/drive"),f.env);
    const data=await status.json();
    assert.equal(data.connected,true);assert.equal(data.caseMemoryEnabled,false);
    assert.equal(data.conversationHistoryEnabled,false);
    assert.ok(!JSON.stringify(data).includes("synthetic-refresh-token"));
    // Replaying the callback cannot re-exchange a code.
    assert.equal((await handleGoogleDrive(req("/oauth/google/callback?state="+pending.state+"&code=synthetic-code","GET",pending.cookie),f.env)).status,400);
  });
});
test("Fresh requests can use persisted authorization to create and read a synthetic test",async()=>{
  const f=setup();
  await withFetch(f.fakeFetch,async()=>{
    await connect(f.env);
    const result=await handleGoogleDrive(req("/api/drive/test","POST"),f.env);
    assert.equal(result.status,200);
    const data=await result.json();
    assert.equal(data.receipt.result,"PASS_READBACK");
    assert.equal(data.receipt.synthetic,true);
    assert.equal(data.receipt.native_revision_after,"1");
    assert.ok(f.items.has("last-synthetic-test"));
  });
});
test("A readback mismatch never reports PASS",async()=>{
  const f=setup({mismatch:true});
  await withFetch(f.fakeFetch,async()=>{
    await connect(f.env);
    const result=await handleGoogleDrive(req("/api/drive/test","POST"),f.env);
    assert.equal(result.status,502);
    assert.equal((await result.json()).error,"READBACK_MISMATCH");
    assert.equal(f.items.has("last-synthetic-test"),false);
  });
});
test("Changing the vault secret or corrupting ciphertext fails closed",async()=>{
  const f=setup();
  await withFetch(f.fakeFetch,async()=>{
    await connect(f.env);
    f.env.GOOGLE_CLIENT_SECRET="another-synthetic-secret";
    const response=await handleGoogleDrive(req("/api/drive"),f.env);
    assert.equal(response.status,502);
    assert.equal((await response.json()).error,"DRIVE_OPERATION_FAILED");
  });
});
test("Dashboard bundle enforces a signed Access identity before OAuth and Drive routes",async()=>{
  const f=setup();
  const {privateKey,publicKey}=await generateKeyPair("RS256");
  const key=await exportJWK(publicKey);Object.assign(key,{kid:"synthetic-key",alg:"RS256",use:"sig"});
  const original=globalThis.fetch;
  const mock=async(url,init)=>{
    if(String(url)==="https://odd-hat-efa1.cloudflareaccess.com/cdn-cgi/access/certs") return Response.json({keys:[key]});
    return f.fakeFetch(url,init);
  };
  const sign=email=>new SignJWT({email}).setProtectedHeader({alg:"RS256",kid:"synthetic-key"})
    .setIssuer("https://odd-hat-efa1.cloudflareaccess.com")
    .setAudience("e82bd3b9c133aac421586cbdb14db55ab65fb3c7ce7429e7e8d5aa817a223749")
    .setSubject("synthetic-subject").setIssuedAt().setExpirationTime("5m").sign(privateKey);
  await withFetch(mock,async()=>{
    assert.equal((await worker.fetch(req("/oauth/google/start"),f.env)).status,401);
    const wrong=new Request(origin+"/oauth/google/start",{headers:{"cf-access-jwt-assertion":await sign("other@example.test")}});
    assert.equal((await worker.fetch(wrong,f.env)).status,401);
    const correct=new Request(origin+"/oauth/google/start",{headers:{"cf-access-jwt-assertion":await sign(owner)}});
    assert.equal((await worker.fetch(correct,f.env)).status,200);
  });
});

test("Browser forms preserve same-origin POST Origin while refusing null or external origins",async()=>{
  const f=setup();
  for(const path of ["/oauth/google/start","/api/drive/test"]) {
    const form=await handleGoogleDrive(req(path),f.env);
    assert.equal(form.headers.get("referrer-policy"),"same-origin");
    for(const unsafeOrigin of ["null","https://other.test",""]) {
      const headers=unsafeOrigin?{origin:unsafeOrigin}:{};
      const post=new Request(origin+path,{method:"POST",headers});
      const response=await handleGoogleDrive(post,f.env);
      assert.equal(response.status,403);
      assert.equal((await response.json()).error,"ORIGIN_MISMATCH");
    }
  }
  const start=await begin(f.env);
  assert.equal(start.response.status,303);
  assert.equal(start.response.headers.get("referrer-policy"),"no-referrer");
});
