import {build} from "esbuild";
// Real Chromium navigation between two local HTTPS fixtures; no user account or external network.
import assert from "node:assert/strict";
import https from "node:https";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const tls={key:await readFile("/tmp/fable-test-key.pem"),cert:await readFile("/tmp/fable-test-cert.pem")};
const store=new Map();
const env={ENCRYPTION_MASTER_KEY:"11".repeat(32),GOOGLE_CLIENT_ID:"synthetic-client",GOOGLE_CLIENT_SECRET:"synthetic-browser-only-secret",
  FABLE_AUTH_KV:{get:async k=>store.get(k)??null,put:async(k,v)=>store.set(k,v),delete:async k=>store.delete(k)}};
let handler,appOrigin,providerOrigin,forceNoReferrer=false,observedOrigin,postStatus,accountsReached=false,fixtureError;
const provider=https.createServer(tls,(request,response)=>{
  const url=new URL(request.url,providerOrigin);
  if(url.pathname==="/attack") {
    response.writeHead(200,{"content-type":"text/html"});
    return response.end('<form method="post" action="'+appOrigin+'/oauth/google/start"><input name="_csrf" value="forged"><button>Submit</button></form>');
  }
  if(url.pathname==="/o/oauth2/v2/auth") {
    try {
      assert.equal(url.searchParams.get("code_challenge_method"),"S256");
      assert.equal(url.searchParams.get("scope"),"openid email https://www.googleapis.com/auth/drive.file");
      accountsReached=true;
      response.writeHead(200,{"content-type":"text/html"});
      return response.end("<h1>Synthetic authorization destination</h1>");
    } catch(error) {fixtureError=error.message;response.writeHead(500);return response.end("Fixture failure");}
  }
  response.writeHead(204);response.end();
});
const application=https.createServer(tls,async(incoming,outgoing)=>{
  try {
    const chunks=[];for await(const part of incoming)chunks.push(part);
    const body=Buffer.concat(chunks);
    const headers=new Headers();
    for(const [name,value] of Object.entries(incoming.headers))
      if(value!==undefined)headers.set(name,Array.isArray(value)?value.join("; "):value);
    const request=new Request(appOrigin+incoming.url,{method:incoming.method,headers,
      ...(incoming.method==="POST"?{body}:{})});
    if(incoming.method==="POST")observedOrigin=headers.get("origin");
    const response=await handler(request,env);
    if(incoming.method==="POST")postStatus=response.status;
    const result=Object.fromEntries(response.headers);
    if(forceNoReferrer && incoming.method==="GET" && incoming.url.startsWith("/oauth/google/start"))
      result["referrer-policy"]="no-referrer";
    outgoing.writeHead(response.status,result);
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch(error) {fixtureError=error.message;outgoing.writeHead(500);outgoing.end("Synthetic fixture failure");}
});
async function listen(server) {
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  return "https://127.0.0.1:"+server.address().port;
}
let browser;
try {
  appOrigin=await listen(application);providerOrigin=await listen(provider);
  // Only the fixture origins are substituted; production identities and keys are never used.
  const source=(await build({entryPoints:["src/google-drive.js"],bundle:true,write:false,format:"esm",platform:"browser",target:"es2022"})).outputFiles[0].text
    .replaceAll("https://fable-razona.aldofloresp.workers.dev",appOrigin)
    .replaceAll("https://accounts.google.com",providerOrigin);
  handler=(await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"))).handleGoogleDrive;
  browser=await chromium.launch({headless:true});
  for(const hiddenOrigin of [false,true]) {
    forceNoReferrer=hiddenOrigin;observedOrigin=undefined;postStatus=undefined;accountsReached=false;fixtureError=undefined;store.clear();
    // Self-signed certificate belongs only to these local synthetic fixture servers.
    const context=await browser.newContext({ignoreHTTPSErrors:true}),page=await context.newPage();
    await page.goto(appOrigin+"/oauth/google/start");
    await page.getByRole("button",{name:"Conectar mi Google Drive",exact:true}).click();
    try {await page.waitForURL(providerOrigin+"/o/oauth2/v2/auth**",{timeout:15000});}
    catch(error) {
      console.error(JSON.stringify({phase:"local-oauth-navigation",hiddenOrigin,postStatus,observedOrigin,fixtureError,accountsReached}));
      throw error;
    }
    assert.equal(fixtureError,undefined);assert.equal(postStatus,303);assert.equal(accountsReached,true);
    assert.equal(observedOrigin,hiddenOrigin?"null":appOrigin);assert.equal(store.size,1);
    console.log("PASS Chromium HTTPS form: "+(hiddenOrigin?"null Origin with verified form token":"same-origin")+"; PKCE navigation verified");
    await context.close();
  }
  forceNoReferrer=false;store.clear();postStatus=undefined;
  const context=await browser.newContext({ignoreHTTPSErrors:true}),page=await context.newPage();
  await page.goto(providerOrigin+"/attack");
  await page.getByRole("button",{name:"Submit",exact:true}).click();
  await page.waitForURL(appOrigin+"/oauth/google/start");
  assert.equal(postStatus,403);assert.equal(store.size,0);
  console.log("PASS Chromium foreign-origin form: rejected without OAuth state writes");
  await context.close();
} finally {
  if(browser)await browser.close();
  application.closeAllConnections();provider.closeAllConnections();
  await Promise.all([new Promise(resolve=>application.close(resolve)),new Promise(resolve=>provider.close(resolve))]);
}
