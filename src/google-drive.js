// Google Drive bridge. All callers must first validate the owner's Cloudflare Access JWT.
// No case data, free-form content, or credentials are accepted from request bodies.
const GD_ORIGIN = "https://fable-razona.aldofloresp.workers.dev";
const GD_CALLBACK = GD_ORIGIN + "/oauth/google/callback";
const GD_SCOPE = "https://www.googleapis.com/auth/drive.file";
const GD_OWNER = "aldofloresp@gmail.com";
const GD_COOKIE = "__Host-fable_google_oauth";
const gdHeaders = {
  "cache-control": "no-store", "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; form-action 'self'; frame-ancestors 'none'",
};
function gdJson(value, status = 200, extra = {}) {
  return new Response(JSON.stringify(value), {status, headers: {...gdHeaders, "content-type":"application/json; charset=utf-8", ...extra}});
}
function gdForm(action, label, notice) {
  return new Response('<!doctype html><html lang="es"><meta charset="utf-8"><title>FABLE RAZONA — Drive</title><h1>FABLE RAZONA — Drive</h1><p>' + notice + '</p><form method="post" action="' + action + '"><button type="submit">' + label + '</button></form></html>',
    {headers:{...gdHeaders, "referrer-policy":"same-origin", "content-type":"text/html; charset=utf-8"}});
}
function gdB64(bytes) { return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
function gdUnb64(s) { return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")), c=>c.charCodeAt(0)); }
function gdRandom() { return gdB64(crypto.getRandomValues(new Uint8Array(32))); }
async function gdKey(secret) {
  const enc = new TextEncoder();
  const input = await crypto.subtle.importKey("raw", enc.encode(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name:"HKDF", hash:"SHA-256", salt:enc.encode("FABLE-RAZONA-DRIVE-v1"), info:enc.encode("oauth-vault")},
    input, {name:"AES-GCM",length:256}, false, ["encrypt","decrypt"]);
}
async function gdSeal(value, secret) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv},await gdKey(secret),new TextEncoder().encode(JSON.stringify(value)));
  return JSON.stringify({v:1,iv:gdB64(iv),data:gdB64(new Uint8Array(bytes))});
}
async function gdOpen(value, secret) {
  const envelope=JSON.parse(value);
  if(envelope.v!==1) throw new Error("VAULT_FORMAT");
  const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:gdUnb64(envelope.iv)},await gdKey(secret),gdUnb64(envelope.data));
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function gdGet(env,key) {
  const raw=await env.FABLE_AUTH_KV.get(key);
  return raw ? gdOpen(raw,env.GOOGLE_CLIENT_SECRET) : null;
}
async function gdPut(env,key,value,options) {
  await env.FABLE_AUTH_KV.put(key,await gdSeal(value,env.GOOGLE_CLIENT_SECRET),options);
}
function gdConfig(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.FABLE_AUTH_KV?.get && env.FABLE_AUTH_KV?.put && env.FABLE_AUTH_KV?.delete);
}
async function gdGoogle(url, init) {
  const response=await fetch(url,{...init,redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!response.ok) throw new Error("GOOGLE_REQUEST_FAILED");
  return response;
}
async function gdToken(env, params) {
  const response=await gdGoogle("https://oauth2.googleapis.com/token",{
    method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,...params}),
  });
  const data=await response.json();
  if(typeof data.access_token!=="string" || !data.access_token) throw new Error("TOKEN_MISSING");
  return data;
}
async function gdIdentity(token) {
  const response=await gdGoogle("https://openidconnect.googleapis.com/v1/userinfo",{headers:{authorization:"Bearer "+token}});
  const user=await response.json();
  if(user.email_verified!==true || typeof user.email!=="string" || user.email.toLowerCase()!==GD_OWNER) throw new Error("WRONG_GOOGLE_ACCOUNT");
  return user.email.toLowerCase();
}
async function gdRefresh(env, connection) {
  const token=await gdToken(env,{grant_type:"refresh_token",refresh_token:connection.refresh_token});
  await gdIdentity(token.access_token);
  return token.access_token;
}
const gdClear = {"set-cookie":GD_COOKIE+"=; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"};
export async function handleGoogleDrive(request, env) {
  const url=new URL(request.url);
  if(url.origin!==GD_ORIGIN) return gdJson({ok:false,error:"WRONG_ORIGIN"},400);
  if(!gdConfig(env)) return gdJson({ok:false,error:"DRIVE_SETUP_REQUIRED",required:["GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","FABLE_AUTH_KV"],readyForCases:false},503);
  if(request.method==="POST" && request.headers.get("origin")!==GD_ORIGIN) return gdJson({ok:false,error:"ORIGIN_MISMATCH"},403);
  try {
    if(url.pathname==="/oauth/google/start" && request.method==="GET") {
      return gdForm("/oauth/google/start","Conectar mi Google Drive",
        "Autoriza únicamente tu cuenta aldofloresp@gmail.com. Se solicitará acceso a archivos creados o seleccionados para esta aplicación. Los expedientes y el historial siguen deshabilitados.");
    }
    if(url.pathname==="/oauth/google/start" && request.method==="POST") {
      if((await request.text()).length>0) return gdJson({ok:false,error:"BODY_NOT_ALLOWED"},400);
      const state=gdRandom(), verifier=gdRandom();
      await gdPut(env,"oauth-state:"+state,{verifier,createdAt:Date.now()},{expirationTtl:600});
      const challenge=gdB64(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
      const destination=new URL("https://accounts.google.com/o/oauth2/v2/auth");
      destination.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:GD_CALLBACK,
        response_type:"code",scope:"openid email "+GD_SCOPE,access_type:"offline",prompt:"consent",
        login_hint:GD_OWNER,state,code_challenge:challenge,code_challenge_method:"S256"}).toString();
      return new Response(null,{status:303,headers:{...gdHeaders,location:destination.href,
        "set-cookie":GD_COOKIE+"="+state+"; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=600"}});
    }
    if(url.pathname==="/oauth/google/callback" && request.method==="GET") {
      const state=url.searchParams.get("state");
      const cookie=(request.headers.get("cookie")||"").split(";").map(v=>v.trim()).find(v=>v.startsWith(GD_COOKIE+"="))?.slice(GD_COOKIE.length+1);
      if(!state || !/^[A-Za-z0-9_-]{43}$/.test(state) || cookie!==state) return gdJson({ok:false,error:"INVALID_OAUTH_STATE"},400,gdClear);
      const pending=await gdGet(env,"oauth-state:"+state);
      if(!pending || Date.now()-pending.createdAt>600000 || Date.now()<pending.createdAt) return gdJson({ok:false,error:"EXPIRED_OAUTH_STATE"},400,gdClear);
      await env.FABLE_AUTH_KV.delete("oauth-state:"+state);
      if(url.searchParams.has("error")) return gdJson({ok:false,error:"CONSENT_NOT_GRANTED"},400,gdClear);
      const code=url.searchParams.get("code");
      if(!code) return gdJson({ok:false,error:"OAUTH_CODE_MISSING"},400,gdClear);
      const token=await gdToken(env,{grant_type:"authorization_code",code,redirect_uri:GD_CALLBACK,code_verifier:pending.verifier});
      const email=await gdIdentity(token.access_token);
      if(typeof token.scope!=="string" || !token.scope.split(" ").includes(GD_SCOPE) || token.scope.split(" ").includes("https://www.googleapis.com/auth/drive"))
        return gdJson({ok:false,error:"UNEXPECTED_DRIVE_SCOPE"},400,gdClear);
      if(typeof token.refresh_token!=="string" || !token.refresh_token) return gdJson({ok:false,error:"OFFLINE_CONSENT_REQUIRED"},400,gdClear);
      // Store only encrypted refresh credentials. Access tokens are never persisted or returned.
      await gdPut(env,"google-connection",{refresh_token:token.refresh_token,email,connectedAt:new Date().toISOString()});
      return new Response(null,{status:303,headers:{...gdHeaders,...gdClear,location:GD_ORIGIN+"/api/drive"}});
    }
    if(url.pathname==="/api/drive" && request.method==="GET") {
      const connection=await gdGet(env,"google-connection");
      if(!connection) return gdJson({ok:true,connected:false,status:"CONSENT_REQUIRED",start:GD_ORIGIN+"/oauth/google/start",readyForCases:false});
      await gdRefresh(env,connection);
      return gdJson({ok:true,connected:true,account:connection.email,status:"GOOGLE_IDENTITY_VERIFIED",
        scope:GD_SCOPE,connectedAt:connection.connectedAt,storageTest:"NOT_EXECUTED_BY_STATUS",
        test:GD_ORIGIN+"/api/drive/test",readyForCases:false,caseMemoryEnabled:false,conversationHistoryEnabled:false});
    }
    if(url.pathname==="/api/drive/test" && request.method==="GET") {
      return gdForm("/api/drive/test","Guardar y releer prueba sintética",
        "Se creará un archivo JSON de prueba en Mi unidad. No se leerán ni importarán expedientes.");
    }
    if(url.pathname==="/api/drive/test" && request.method==="POST") {
      if((await request.text()).length>0) return gdJson({ok:false,error:"BODY_NOT_ALLOWED"},400);
      const connection=await gdGet(env,"google-connection");
      if(!connection) return gdJson({ok:false,error:"CONSENT_REQUIRED"},409);
      const access=await gdRefresh(env,connection);
      const operationId=crypto.randomUUID(), savedAt=new Date().toISOString();
      const data={schema_version:1,case_id:"TEST-FABLE-RAZONA-CONEXION",state_id:"TEST-"+operationId,
        logical_revision:1,operation_id:operationId,synthetic:true,contains_reserved_data:false,
        objective:"Prueba de guardado y lectura desde Cloudflare Worker",created_at:savedAt};
      const content=JSON.stringify(data);
      const metadata={name:"FABLE-RAZONA-TEST-"+operationId+".json",mimeType:"application/json",
        appProperties:{project:"FABLE-RAZONA",namespace:"TEST",operation_id:operationId}};
      const boundary="fable_"+operationId;
      const body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify(metadata)+
        "\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+content+"\r\n--"+boundary+"--";
      const created=await (await gdGoogle("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,version,modifiedTime",{
        method:"POST",headers:{authorization:"Bearer "+access,"content-type":"multipart/related; boundary="+boundary},body})).json();
      if(typeof created.id!=="string" || !/^[A-Za-z0-9_-]+$/.test(created.id)) throw new Error("FILE_ID_MISSING");
      const fileUrl="https://www.googleapis.com/drive/v3/files/"+created.id;
      const readback=await (await gdGoogle(fileUrl+"?alt=media",{headers:{authorization:"Bearer "+access}})).text();
      if(readback!==content) return gdJson({ok:false,error:"READBACK_MISMATCH",fileId:created.id,operationId},502);
      const receipt={operation_id:operationId,file_id:created.id,case_id:data.case_id,state_id:data.state_id,
        revision_before:null,logical_revision_after:1,native_revision_after:created.version??null,
        saved_at:savedAt,readback_at:new Date().toISOString(),preserved_fields:"EXACT_BYTES_MATCH",
        result:"PASS_READBACK",synthetic:true,readyForCases:false};
      // A receipt contains no case evidence or credentials.
      await env.FABLE_AUTH_KV.put("last-synthetic-test",JSON.stringify(receipt));
      return gdJson({ok:true,receipt});
    }
    return gdJson({ok:false,error:"METHOD_OR_ROUTE_NOT_ALLOWED"},405);
  } catch {
    // Never return Google response bodies, code parameters, client secrets or tokens.
    return gdJson({ok:false,error:"DRIVE_OPERATION_FAILED",notice:"Revisa la configuración o vuelve a autorizar Google. No se reintentó ninguna escritura automáticamente.",readyForCases:false},502,gdClear);
  }
}
