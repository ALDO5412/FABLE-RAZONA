import {build} from "esbuild";
// Actual workerd runtime with synthetic Google replies and no real network or credentials.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile,mkdtemp,rm} from "node:fs/promises";
import {resolve} from "node:path";
import miniflare from "miniflare";
const {Miniflare,convertV4MiniflareOptions}=miniflare;
const origin="https://fable-razona.aldofloresp.workers.dev";
const scope="https://www.googleapis.com/auth/drive.file";
const production=await readFile(new URL("../src/google-drive.js",import.meta.url),"utf8");
async function runtime(source,{redirect=false}={}) {
  // Explicit local persistence avoids the Windows ephemeral KV backend's PUT 500.
  const root=await mkdtemp(resolve('.test-build','oauth-kv-'));
  const outboundService=async(request)=>{
    if(request.url==="https://oauth2.googleapis.com/token" && request.method==="POST") {
      return redirect
        ? new Response("",{status:302,headers:{location:"https://untrusted.example/capture"}})
        : Response.json({access_token:"synthetic-access",refresh_token:"synthetic-refresh",scope});
    }
    if(request.url==="https://openidconnect.googleapis.com/v1/userinfo" && request.method==="GET")
      return Response.json({email:"aldofloresp@gmail.com",email_verified:true});
    throw new Error("Unexpected outbound destination in isolated runtime test");
  };
  const mf=new Miniflare(convertV4MiniflareOptions({modules:true,compatibilityDate:"2026-10-01",cf:false,resourcePersistencePath:root,
    script:(await build({stdin:{contents:source+"\nexport default {fetch:(request,env)=>handleGoogleDrive(request,env)};",resolveDir:resolve("src"),sourcefile:"google-drive.js"},bundle:true,write:false,format:"esm",platform:"browser",target:"es2022"})).outputFiles[0].text,
    bindings:{ENCRYPTION_MASTER_KEY:"11".repeat(32),GOOGLE_CLIENT_ID:"synthetic-client",GOOGLE_CLIENT_SECRET:"synthetic-runtime-only-secret"},
    kvNamespaces:["FABLE_AUTH_KV"],outboundService}));
  return {mf,mock:{close:async()=>{await rm(root,{recursive:true,force:true});}}};
}
async function connect(mf) {
  const form=await mf.dispatchFetch(origin+"/oauth/google/start");
  assert.equal(form.status,200);
  const html=await form.text(),token=html.match(/name="_csrf" value="([^"]+)"/)?.[1];
  assert.ok(token);
  const formCookie=form.headers.get("set-cookie").split(";")[0];
  const start=await mf.dispatchFetch(origin+"/oauth/google/start",{method:"POST",redirect:"manual",headers:{
    origin,cookie:formCookie,"content-type":"application/x-www-form-urlencoded"
  },body:new URLSearchParams({_csrf:token}).toString()});
  assert.equal(start.status,303,start.status===303?'':await start.text());
  const state=new URL(start.headers.get("location")).searchParams.get("state");
  const cookie=start.headers.get("set-cookie").split(";")[0];
  return mf.dispatchFetch(origin+"/oauth/google/callback?state="+state+"&code=synthetic-code",{redirect:"manual",headers:{cookie}});
}
test("Native Workers reproduces the former unsupported redirect mode failure",async()=>{
  const old=production.replace('redirect:"manual",signal:AbortSignal.timeout(15000)','redirect:"error",signal:AbortSignal.timeout(15000)');
  assert.notEqual(old,production);
  const {mf,mock}=await runtime(old);
  try {
    const response=await connect(mf),body=await response.json();
    assert.equal(response.status,502);
    assert.equal(body.stage,"TOKEN_EXCHANGE");assert.equal(body.reason,"GOOGLE_NETWORK_FAILED");
  } finally {await mf.dispose();await mock.close();}
});
test("Native Workers exchanges and refreshes synthetic authorization with manual redirects",async()=>{
  const {mf,mock}=await runtime(production);
  try {
    const response=await connect(mf);
    assert.equal(response.status,303);
    const status=await mf.dispatchFetch(origin+"/api/drive"),body=await status.json();
    assert.equal(status.status,200);assert.equal(body.connected,true);
    assert.equal(body.release,"2026-10-20.6");assert.equal(body.readyForCases,false);
    assert.ok(!JSON.stringify(body).includes("synthetic-refresh"));
  } finally {await mf.dispose();await mock.close();}
});
test("Native Workers refuses to follow token redirects to another host",async()=>{
  const {mf,mock}=await runtime(production,{redirect:true});
  try {
    const response=await connect(mf),body=await response.json();
    assert.equal(response.status,502);assert.equal(body.stage,"TOKEN_EXCHANGE");
    assert.equal(body.reason,"GOOGLE_REQUEST_FAILED");assert.equal(body.googleHttpStatus,302);
  } finally {await mf.dispose();await mock.close();}
});
