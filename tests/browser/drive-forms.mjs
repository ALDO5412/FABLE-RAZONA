// Browser-only synthetic regression: all app and Google URLs are intercepted.
// It does not contact Cloudflare, Google accounts, or the user's Drive.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { handleGoogleDrive } from "../../.test-build/google-drive.js";
const origin="https://fable-razona.aldofloresp.workers.dev";
const browser=await chromium.launch({headless:true});
try {
  for(const forceNoReferrer of [false,true]) {
    const context=await browser.newContext();
    const page=await context.newPage(), store=new Map();
    const env={GOOGLE_CLIENT_ID:"synthetic-client",GOOGLE_CLIENT_SECRET:"synthetic-browser-only-secret",
      FABLE_AUTH_KV:{get:async k=>store.get(k)??null,put:async(k,v)=>store.set(k,v),delete:async k=>store.delete(k)}};
    let observedOrigin,postStatus,accountsReached=false,routeFailure;
    await page.route(origin+"/**",async route=>{
      try {
        const incoming=route.request();
        const headers=await incoming.allHeaders();
        if(incoming.method()==="POST") observedOrigin=headers.origin??null;
        const request=new Request(incoming.url(),{method:incoming.method(),headers,
          ...(incoming.method()==="POST"?{body:incoming.postData()??""}:{})});
        const response=await handleGoogleDrive(request,env);
        if(incoming.method()==="POST") postStatus=response.status;
        const outgoing=Object.fromEntries(response.headers);
        if(forceNoReferrer && incoming.method()==="GET") outgoing["referrer-policy"]="no-referrer";
        await route.fulfill({status:response.status,headers:outgoing,body:await response.text()});
      } catch(error) {
        routeFailure=error.message;
        await route.fulfill({status:500,body:"Synthetic test fixture failed"});
      }
    });
    await page.route("https://accounts.google.com/**",async route=>{
      if(route.request().resourceType()!=="document") return route.fulfill({status:204});
      const url=new URL(route.request().url());
      assert.equal(url.searchParams.get("code_challenge_method"),"S256");
      assert.equal(url.searchParams.get("scope"),"openid email https://www.googleapis.com/auth/drive.file");
      accountsReached=true;
      await route.fulfill({status:200,contentType:"text/html",body:"<h1>Synthetic authorization destination</h1>"});
    });
    await page.goto(origin+"/oauth/google/start");
    await page.getByRole("button",{name:"Conectar mi Google Drive",exact:true}).click();
    try {await page.waitForURL("https://accounts.google.com/**",{timeout:15000});}
    catch(error) {
      console.error(JSON.stringify({phase:"oauth-navigation",forceNoReferrer,postStatus,observedOrigin,routeFailure,
        currentOrigin:new URL(page.url()).origin,accountsReached}));
      throw error;
    }
    assert.equal(routeFailure,undefined);
    assert.equal(postStatus,303);assert.equal(accountsReached,true);
    assert.equal(observedOrigin,forceNoReferrer?"null":origin);
    assert.equal(store.size,1);
    console.log("PASS browser form navigation: "+(forceNoReferrer?"null Origin with valid token and host cookie":"same-origin")+"; PKCE redirect verified");
    await context.close();
  }
  const context=await browser.newContext(),page=await context.newPage(),store=new Map();
  const env={GOOGLE_CLIENT_ID:"synthetic-client",GOOGLE_CLIENT_SECRET:"synthetic-browser-only-secret",
    FABLE_AUTH_KV:{get:async k=>store.get(k)??null,put:async(k,v)=>store.set(k,v),delete:async k=>store.delete(k)}};
  let rejected;
  await page.route(origin+"/**",async route=>{
    const incoming=route.request();
    const response=await handleGoogleDrive(new Request(incoming.url(),{method:incoming.method(),
      headers:await incoming.allHeaders(),...(incoming.method()==="POST"?{body:incoming.postData()??""}:{})}),env);
    rejected=response.status;
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
  });
  await page.route("https://attacker.example/**",route=>route.fulfill({
    status:200,contentType:"text/html",body:'<form method="post" action="'+origin+'/oauth/google/start"><input name="_csrf" value="forged"><button>Submit</button></form>'
  }));
  await page.goto("https://attacker.example/");
  await page.getByRole("button",{name:"Submit",exact:true}).click();
  await page.waitForURL(origin+"/oauth/google/start");
  assert.equal(rejected,403);assert.equal(store.size,0);
  console.log("PASS browser cross-site form: rejected without OAuth state writes");
  await context.close();
} finally {
  await browser.close();
}
