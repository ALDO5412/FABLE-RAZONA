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
  const env={ENCRYPTION_MASTER_KEY:"11".repeat(32),GOOGLE_CLIENT_ID:"synthetic-client", GOOGLE_CLIENT_SECRET:"synthetic-secret-not-a-real-credential",
    FABLE_AUTH_KV:{get:async key=>items.get(key)??null,put:async(key,value)=>{items.set(key,value);},delete:async key=>{items.delete(key);}}};
  let content;
  const fakeFetch=async(url,init={})=>{
    url=String(url); calls.push({url,init});
    assert.equal(init.redirect,"manual","Google calls must use the Workers-supported no-follow mode");
    if(url==="https://oauth2.googleapis.com/token") {
      if(options.tokenError) return Response.json({error:options.tokenError,error_description:"PRIVATE_DESCRIPTION_SYNTHETIC_TOKEN"},{status:400});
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
  return new Request(origin+path,{method,headers:{origin,...(method==="POST"?{"content-type":"application/x-www-form-urlencoded"}:{}),...(cookie?{cookie}:{})},...(method==="POST"?{body:body??""}:{})});
}
async function formRequest(env,path, originHeader=origin) {
  const form=await handleGoogleDrive(req(path),env);
  const html=await form.text();
  const token=html.match(/name="_csrf" value="([^"]+)"/)?.[1];
  assert.ok(token,"Form must contain an encrypted CSRF token");
  const cookie=form.headers.get("set-cookie").split(";")[0];
  const headers={"content-type":"application/x-www-form-urlencoded",cookie};
  if(originHeader!==null) headers.origin=originHeader;
  return new Request(origin+path,{method:"POST",headers,body:new URLSearchParams({_csrf:token})});
}
async function submit(env,path) {
  return handleGoogleDrive(await formRequest(env,path),env);
}
async function begin(env) {
  const response=await submit(env,"/oauth/google/start");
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
  assert.equal(missing.status,403);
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
    const result=await submit(f.env,"/api/drive/test");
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
    const result=await submit(f.env,"/api/drive/test");
    assert.equal(result.status,502);
    assert.equal((await result.json()).error,"READBACK_MISMATCH");
    assert.equal(f.items.has("last-synthetic-test"),false);
  });
});
test("Changing the vault secret or corrupting ciphertext fails closed",async()=>{
  const f=setup();
  await withFetch(f.fakeFetch,async()=>{
    await connect(f.env);
    f.env.ENCRYPTION_MASTER_KEY="22".repeat(32);
    const response=await handleGoogleDrive(req("/api/drive"),f.env);
    assert.equal(response.status,502);
    assert.equal((await response.json()).error,"DRIVE_OPERATION_FAILED");
  });
});
test("Dashboard bundle enforces a signed Access identity before OAuth and Drive routes",async()=>{
  const f=setup();
  const {privateKey,publicKey}=await generateKeyPair("RS256");
  const key=await exportJWK(publicKey);Object.assign(key,{kid:"synthetic-key",alg:"RS256",use:"sig"});
  const mock=async(url,init)=>{
    if(String(url)==="https://odd-hat-efa1.cloudflareaccess.com/cdn-cgi/access/certs") return Response.json({keys:[key]});
    return f.fakeFetch(url,init);
  };
  const sign=(email,expires=true)=>new SignJWT({email,...(expires?{exp:Math.floor(Date.now()/1000)+300}:{})}).setProtectedHeader({alg:"RS256",kid:"synthetic-key"})
    .setIssuer("https://odd-hat-efa1.cloudflareaccess.com")
    .setAudience("e82bd3b9c133aac421586cbdb14db55ab65fb3c7ce7429e7e8d5aa817a223749")
    .setSubject("synthetic-subject").setIssuedAt().sign(privateKey);
  await withFetch(mock,async()=>{
    assert.equal((await worker.fetch(req("/oauth/google/start"),f.env)).status,401);
    const wrong=new Request(origin+"/oauth/google/start",{headers:{"cf-access-jwt-assertion":await sign("other@example.test")}});
    assert.equal((await worker.fetch(wrong,f.env)).status,401);
    const correct=new Request(origin+"/oauth/google/start",{headers:{"cf-access-jwt-assertion":await sign(owner)}});
    assert.equal((await worker.fetch(correct,f.env)).status,403,"signed identity still needs D06");
    const noExpiry=new Request(origin+"/oauth/google/start",{headers:{"cf-access-jwt-assertion":await sign(owner,false)}});
    assert.equal((await worker.fetch(noExpiry,f.env)).status,401);
    f.env.D06_VERIFIER={fetch:async request=>Response.json({status:"PASS",...await request.json()})};
    correct.headers.set("x-fable-verification","synthetic-attestation");
    assert.equal((await worker.fetch(correct,f.env)).status,200);
  });
});


test("Forms identify the release and contain action-bound tokens without persisting credentials",async()=>{
  const f=setup();
  for(const path of ["/oauth/google/start","/api/drive/test"]) {
    const form=await handleGoogleDrive(req(path),f.env);
    assert.equal(form.headers.get("referrer-policy"),"same-origin");
    const html=await form.text();
    assert.match(html,/2026-10-20\.6/);assert.match(html,/name="_csrf"/);
    assert.ok(!html.includes(f.env.GOOGLE_CLIENT_SECRET));
    assert.match(form.headers.get("set-cookie"),/^__Host-fable_drive_form=.*Secure; HttpOnly; SameSite=Lax; Path=\//);
  }
  assert.equal(f.items.size,0);
});
test("Missing or null Origin still requires encrypted token, matching cookie and Access at caller",async()=>{
  for(const originHeader of ["null",null]) {
    const f=setup();
    const valid=await formRequest(f.env,"/oauth/google/start",originHeader);
    assert.equal((await handleGoogleDrive(valid,f.env)).status,303);
    const forged=new Request(origin+"/oauth/google/start",{method:"POST",headers:{
      ...(originHeader?{origin:originHeader}:{}),"content-type":"application/x-www-form-urlencoded",
      cookie:"__Host-fable_drive_form=forged"},body:"_csrf=forged"});
    assert.equal((await handleGoogleDrive(forged,f.env)).status,403);
  }
});
test("Explicit external Origin or cross-site fetch metadata fails even with a genuine token",async()=>{
  const f=setup();
  const external=await formRequest(f.env,"/oauth/google/start","https://other.test");
  const denied=await handleGoogleDrive(external,f.env);
  assert.equal(denied.status,403);assert.equal((await denied.json()).error,"ORIGIN_MISMATCH");
  const valid=await formRequest(f.env,"/oauth/google/start");
  const headers=new Headers(valid.headers);headers.set("sec-fetch-site","cross-site");
  const crossSite=new Request(valid,{headers});
  assert.equal((await handleGoogleDrive(crossSite,f.env)).status,403);
  assert.equal(f.items.size,0);
});
test("Tokens cannot be transplanted to another action or used without the host cookie",async()=>{
  const f=setup();
  const valid=await formRequest(f.env,"/oauth/google/start");
  const moved=new Request(origin+"/api/drive/test",{method:"POST",headers:valid.headers,body:await valid.text()});
  assert.equal((await handleGoogleDrive(moved,f.env)).status,403);
  const missing=await formRequest(f.env,"/oauth/google/start");
  const headers=new Headers(missing.headers);headers.delete("cookie");
  assert.equal((await handleGoogleDrive(new Request(missing,{headers}),f.env)).status,403);
});
test("Expired and tampered tokens fail closed; rejected forms have no state writes",async()=>{
  const f=setup(), valid=await formRequest(f.env,"/oauth/google/start");
  const original=Date.now;Date.now=()=>original()+600001;
  try {assert.equal((await handleGoogleDrive(valid,f.env)).status,403);}
  finally {Date.now=original;}
  const bad=await formRequest(f.env,"/oauth/google/start");
  const params=new URLSearchParams(await bad.text());const token=params.get("_csrf");
  const changed=token.slice(0,token.length-5)+"AAAAA";
  const headers=new Headers(bad.headers);headers.set("cookie","__Host-fable_drive_form="+changed);
  assert.equal((await handleGoogleDrive(new Request(bad.url,{method:"POST",headers,body:"_csrf="+changed}),f.env)).status,403);
  assert.equal(f.items.size,0);
});
test("Oversized posts and extra fields are rejected without writing or contacting Google",async()=>{
  const f=setup();
  const huge=new Request(origin+"/oauth/google/start",{method:"POST",headers:{origin,"content-type":"application/x-www-form-urlencoded"},body:"a".repeat(4097)});
  assert.equal((await handleGoogleDrive(huge,f.env)).status,413);
  const valid=await formRequest(f.env,"/oauth/google/start");
  const body=(await valid.text())+"&case=evidence";
  assert.equal((await handleGoogleDrive(new Request(valid.url,{method:"POST",headers:valid.headers,body}),f.env)).status,400);
  assert.equal(f.items.size,0);assert.equal(f.calls.length,0);
});

test("Diagnostics expose deployment version and configuration presence, never credentials",async()=>{
  const f=setup();
  const response=await handleGoogleDrive(req("/api/drive/diagnostics"),f.env);
  const data=await response.json();
  assert.equal(response.headers.get("x-fable-release"),"2026-10-20.6");
  assert.equal(data.release,"2026-10-20.6");assert.equal(data.configuration.vaultBound,true);
  assert.ok(!JSON.stringify(data).includes(f.env.GOOGLE_CLIENT_SECRET));
});

test("Only the OAuth start form permits redirects to Google's exact authorization host",async()=>{
  const f=setup();
  const start=await handleGoogleDrive(req("/oauth/google/start"),f.env);
  assert.equal(start.headers.get("content-security-policy"),"default-src 'none'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'");
  const storage=await handleGoogleDrive(req("/api/drive/test"),f.env);
  assert.equal(storage.headers.get("content-security-policy"),"default-src 'none'; form-action 'self'; frame-ancestors 'none'");
});

test("OAuth errors identify the failing step without exposing provider descriptions or credentials",async()=>{
  for(const reason of ["invalid_client","invalid_grant"]) {
    const f=setup({tokenError:reason});
    await withFetch(f.fakeFetch,async()=>{
      const {response}=await connect(f.env),body=await response.json();
      assert.equal(body.stage,"TOKEN_EXCHANGE");assert.equal(body.reason,reason);assert.equal(body.googleHttpStatus,400);
      assert.equal(body.release,"2026-10-20.6");
      assert.ok(!JSON.stringify(body).includes("PRIVATE_DESCRIPTION"));
      assert.ok(!JSON.stringify(body).includes(f.env.GOOGLE_CLIENT_SECRET));
      assert.equal(f.items.has("google-connection"),false);
    });
  }
});
test("Unknown provider messages are not reflected to the browser",async()=>{
  const f=setup({tokenError:"secret-value-must-never-appear"});
  await withFetch(f.fakeFetch,async()=>{
    const {response}=await connect(f.env),body=await response.json();
    assert.equal(body.reason,"GOOGLE_REQUEST_FAILED");
    assert.ok(!JSON.stringify(body).includes("secret-value"));
  });
});
test("KV failure is attributed without leaking the exception text",async()=>{
  const f=setup();f.env.FABLE_AUTH_KV.put=async()=>{throw new Error("PRIVATE_EXCEPTION_TOKEN");};
  const response=await submit(f.env,"/oauth/google/start"),body=await response.json();
  assert.equal(body.stage,"OAUTH_STATE_SAVE");assert.equal(body.reason,"AUTHORIZATION_STORAGE_FAILED");
  assert.ok(!JSON.stringify(body).includes("PRIVATE_EXCEPTION"));
});

async function reviewRequest(env, reference, originHeader=origin) {
  const request=await formRequest(env,"/api/drive/review-state",originHeader);
  const body=new URLSearchParams(await request.text());
  for(const [key,value] of Object.entries(reference)) body.set(key,value);
  return new Request(request.url,{method:"POST",headers:request.headers,body});
}
test("State review reads one authorized Google Doc without writes or payload disclosure",async()=>{
  const f=setup(),reference={case_id:"TEST-CASE-A",state_id:"TEST-STATE-A",file_id:"synthetic_state_A"};
  const source={documentId:reference.file_id,revisionId:"native-A",body:{content:[{paragraph:{elements:[{textRun:{content:
    "case_id: TEST-CASE-A\nstate_id: TEST-STATE-A\nlogical_revision: 1\nupdated_at: 2026-10-20\nOBJECTIVE\nPRIVATE_SOURCE_TEXT\nPENDING\nReview\nNEXT_STEP\nReview\n"
  }}]}}]}};
  await withFetch(async(url,init)=>{
    if(String(url).startsWith("https://docs.googleapis.com/")) {
      f.calls.push({url,init});assert.equal(init.redirect,"manual");assert.equal(init.method,undefined);
      return Response.json(source);
    }
    return f.fakeFetch(url,init);
  },async()=>{
    await connect(f.env);f.calls.length=0;
    const response=await handleGoogleDrive(await reviewRequest(f.env,reference),f.env);
    assert.equal(response.status,200);
    const r=await response.json();
    assert.equal(r.case_id,reference.case_id);assert.equal(r.native_revision,"native-A");assert.equal(r.saved,false);
    assert.equal(r.readyForCases,false);assert.ok(!JSON.stringify(r).includes("PRIVATE_SOURCE_TEXT"));
    assert.equal(f.calls.filter(c=>String(c.url).includes("docs.googleapis.com")).length,1);
    assert.ok(!f.calls.some(c=>String(c.url).includes("/upload/")));
  });
});
test("Review cannot bypass selection, CSRF or source identifier validation",async()=>{
  const f=setup(),reference={case_id:"TEST-CASE-A",state_id:"TEST-STATE-A",file_id:"synthetic_state_A"};
  await withFetch(async(url,init)=>{
    if(String(url).startsWith("https://docs.googleapis.com/")) return Response.json({error:{message:"PRIVATE_DETAIL"}},{status:403});
    return f.fakeFetch(url,init);
  },async()=>{
    await connect(f.env);
    assert.equal((await handleGoogleDrive(await reviewRequest(f.env,reference,"https://foreign.example"),f.env)).status,403);
    assert.equal((await handleGoogleDrive(await reviewRequest(f.env,{...reference,file_id:"../token"}),f.env)).status,400);
    const denied=await handleGoogleDrive(await reviewRequest(f.env,reference),f.env);
    assert.equal(denied.status,409);const r=await denied.json();assert.equal(r.error,"SOURCE_NOT_ACCESSIBLE");
    assert.ok(!JSON.stringify(r).includes("PRIVATE_DETAIL"));
  });
});

test("P1 KV: encrypted OAuth state survives handler restart and tampering fails closed",async()=>{
  const f=setup();
  const pending=await begin(f.env);
  const key="oauth-state:"+pending.state;
  const stored=f.items.get(key);
  assert.ok(stored);
  assert.equal(stored.includes(pending.state),false);
  // New request/handler invocation uses the same persisted KV namespace.
  const tampered=JSON.parse(stored);
  tampered.data=tampered.data.slice(0,-4)+"AAAA";
  f.items.set(key,JSON.stringify(tampered));
  const response=await handleGoogleDrive(req("/oauth/google/callback?state="+pending.state+"&code=synthetic-code","GET",pending.cookie),f.env);
  assert.notEqual(response.status,303);
  assert.equal(f.calls.length,0,"corrupted KV must never reach token exchange");
});

test("P1 KV: failed state persistence and missing state never authorize OAuth callback",async()=>{
  const f=setup();
  f.env.FABLE_AUTH_KV.put=async()=>{throw Error("synthetic KV unavailable");};
  const failed=await submit(f.env,"/oauth/google/start");
  assert.notEqual(failed.status,303);
  assert.equal(f.items.size,0);
  const other=setup();
  const pending=await begin(other.env);
  other.items.delete("oauth-state:"+pending.state);
  const response=await handleGoogleDrive(req("/oauth/google/callback?state="+pending.state+"&code=synthetic-code","GET",pending.cookie),other.env);
  assert.equal(response.status,400);
  assert.equal(other.calls.length,0);
});
