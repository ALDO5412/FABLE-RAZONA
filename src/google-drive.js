import {sealAtRest,openAtRest,requireMasterKey} from "./at-rest.js";
// Google Drive bridge. All callers must first validate the owner's Cloudflare Access JWT.
// No case data, free-form content, or credentials are accepted from request bodies.
const GD_RELEASE = "2026-10-20.6";
const GD_ORIGIN = "https://fable-razona.aldofloresp.workers.dev";
function gdOrigin(env) {
 const origin=env.GOOGLE_OAUTH_ORIGIN || GD_ORIGIN;
 if(![GD_ORIGIN,"https://fable-razona-staging.aldofloresp.workers.dev","https://fable-razona-prod.aldofloresp.workers.dev"].includes(origin))throw Error("INVALID_OAUTH_ORIGIN");
 return origin;
}
const GD_SCOPE = "https://www.googleapis.com/auth/drive.file";
const GD_OWNER = "aldofloresp@gmail.com";
const GD_COOKIE = "__Host-fable_google_oauth";
const gdHeaders = {
  "cache-control": "no-store", "referrer-policy": "no-referrer", "x-fable-release":GD_RELEASE,
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; form-action 'self'; frame-ancestors 'none'",
};
function gdJson(value, status = 200, extra = {}) {
  return new Response(JSON.stringify({release:GD_RELEASE,...value}), {status, headers: {...gdHeaders, "content-type":"application/json; charset=utf-8", ...extra}});
}
const GD_FORM_COOKIE = "__Host-fable_drive_form";
const GD_FORM_TTL = 600000;
function gdCookieValue(request, name) {
  return (request.headers.get("cookie") || "").split(";").map(v=>v.trim())
    .find(v=>v.startsWith(name+"="))?.slice(name.length+1);
}
async function gdForm(action, label, notice, env, fields = "") {
  const token=gdB64(new TextEncoder().encode(await gdSeal({
    purpose:"drive-form", action, nonce:gdRandom(), createdAt:Date.now()
  },env.GOOGLE_CLIENT_SECRET)));
  const html='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>FABLE RAZONA — Drive</title><main><h1>FABLE RAZONA</h1><h2>Conexión con Google Drive</h2><p>'+notice+
    '</p><form method="post" action="'+action+'"><input type="hidden" name="_csrf" value="'+token+'">'+fields+'<button type="submit">'+label+
    '</button></form><p><a href="/">Volver al inicio</a></p><small>Versión '+GD_RELEASE+'</small></main></html>';
  return new Response(html,{headers:{...gdHeaders,"referrer-policy":"same-origin","content-type":"text/html; charset=utf-8",
    "content-security-policy": action==="/oauth/google/start"
      ? "default-src 'none'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'"
      : gdHeaders["content-security-policy"],
    "set-cookie":GD_FORM_COOKIE+"="+token+"; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=600"}});
}
async function gdValidateForm(request, env, action) {
  const origin=request.headers.get("origin");
  if((origin && origin!=="null" && origin!==gdOrigin(env)) || request.headers.get("sec-fetch-site")==="cross-site")
    return {status:403,error:"ORIGIN_MISMATCH"};
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/x-www-form-urlencoded"))
    return {status:400,error:"FORM_REQUIRED"};
  // Bound reads before parsing; no free-form data or large uploads are accepted.
  if(Number(request.headers.get("content-length")||0)>4096) return {status:413,error:"FORM_TOO_LARGE"};
  const reader=request.body?.getReader(), chunks=[];let length=0;
  if(reader) {
    for(;;) {
      const part=await reader.read();if(part.done)break;
      length+=part.value.byteLength;
      if(length>4096) {await reader.cancel();return {status:413,error:"FORM_TOO_LARGE"};}
      chunks.push(part.value);
    }
  }
  const bytes=new Uint8Array(length);let offset=0;
  for(const chunk of chunks) {bytes.set(chunk,offset);offset+=chunk.length;}
  const params=new URLSearchParams(new TextDecoder().decode(bytes));
  const allowedFields=action==="/api/drive/review-state" ? ["_csrf","case_id","state_id","file_id"] : ["_csrf"];
  if([...params.keys()].some(key=>!allowedFields.includes(key)) || allowedFields.some(key=>params.getAll(key).length>1))
    return {status:400,error:"BODY_NOT_ALLOWED"};
  const token=params.get("_csrf"), cookie=gdCookieValue(request,GD_FORM_COOKIE);
  if(!token || token.length>2048 || !cookie || token!==cookie) return {status:403,error:"FORM_SESSION_INVALID"};
  try {
    const payload=await gdOpen(new TextDecoder().decode(gdUnb64(token)),env.GOOGLE_CLIENT_SECRET);
    if(payload.purpose!=="drive-form" || payload.action!==action || typeof payload.createdAt!=="number" ||
       !/^[A-Za-z0-9_-]{43}$/.test(payload.nonce) || Date.now()-payload.createdAt>GD_FORM_TTL || payload.createdAt>Date.now())
      return {status:403,error:"FORM_SESSION_EXPIRED"};
  } catch {return {status:403,error:"FORM_SESSION_INVALID"};}
  // Null/missing Origin is accepted only after authenticated Access plus a verified,
  // action-bound encrypted form token that also matches a host-only browser cookie.
  return action==="/api/drive/review-state" ? {fields:Object.fromEntries(params)} : null;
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
  return raw ? openAtRest(raw,env.ENCRYPTION_MASTER_KEY,"KV:"+key) : null;
}
async function gdPut(env,key,value,options) {
  await env.FABLE_AUTH_KV.put(key,await sealAtRest(value,env.ENCRYPTION_MASTER_KEY,"KV:"+key),options);
}
function gdConfig(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.FABLE_AUTH_KV?.get && env.FABLE_AUTH_KV?.put && env.FABLE_AUTH_KV?.delete);
}
async function gdGoogle(url, init) {
  let response;
  try {response=await fetch(url,{...init,redirect:"manual",signal:AbortSignal.timeout(15000)});}
  catch {const failure=new Error("GOOGLE_NETWORK_FAILED");failure.safeReason="GOOGLE_NETWORK_FAILED";throw failure;}
  if(!response.ok) {
    const failure=new Error("GOOGLE_REQUEST_FAILED");
    failure.safeReason="GOOGLE_REQUEST_FAILED";failure.googleHttpStatus=response.status;
    // Whitelist machine codes only. Never expose error descriptions or provider response bodies.
    const allowed=new Set(["invalid_client","invalid_grant","access_denied","unauthorized_client","invalid_scope","redirect_uri_mismatch"]);
    try {const payload=await response.json();if(typeof payload.error==="string" && allowed.has(payload.error))failure.safeReason=payload.error;}
    catch {}
    throw failure;
  }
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
// Pure validation only. No network, persistence, evidence conclusions or model calls.
export function inspectCaseState(document, expected) {
  const fail = error => ({ok:false,error,readyForCases:false});
  if (!expected || !/^[A-Za-z0-9_-]{1,160}$/.test(expected.case_id || "") ||
      !/^[A-Za-z0-9_-]{1,160}$/.test(expected.state_id || "") ||
      !/^[A-Za-z0-9_-]{10,160}$/.test(expected.file_id || "")) return fail("INVALID_CASE_REFERENCE");
  if (document?.documentId !== expected.file_id) return fail("SOURCE_ID_MISMATCH");
  if (typeof document.revisionId !== "string" || !document.revisionId) return fail("NATIVE_REVISION_MISSING");
  // Include all document tabs rather than silently importing the first tab only.
  const chunks = [];
  function elements(items) {
    for (const item of items || []) {
      for (const e of item.paragraph?.elements || []) if (typeof e.textRun?.content === "string") chunks.push(e.textRun.content);
      for (const row of item.table?.tableRows || []) for (const cell of row.tableCells || []) elements(cell.content);
    }
  }
  function tabs(items) {
    for (const tab of items || []) {
      elements(tab.documentTab?.body?.content);
      tabs(tab.childTabs);
    }
  }
  if (document.tabs?.length) tabs(document.tabs); else elements(document.body?.content);
  const text = chunks.join("").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!text || text.length > 200000) return fail("STATE_CONTENT_UNAVAILABLE_OR_TOO_LARGE");
  function fields(key) {
    return text.split("\n").filter(line => line.startsWith(key+":")).map(line => line.slice(key.length+1).trim());
  }
  for (const key of ["case_id","state_id"]) {
    const values=fields(key);
    if (values.length!==1 || values[0]!==expected[key]) return fail("CASE_IDENTITY_MISMATCH");
  }
  const logical = fields("logical_revision");
  const logicalRevision = logical.length===1 && /^[1-9][0-9]*$/.test(logical[0]) && Number.isSafeInteger(Number(logical[0]))
    ? Number(logical[0]) : null;
  const counts = {};
  for (const name of ["OBJECTIVE","PENDING","NEXT_STEP"]) {
    counts[name] = text.split("\n").filter(line=>line.trim()===name).length;
  }
  const issues=[];
  if (logicalRevision===null) issues.push("LOGICAL_REVISION_UNRESOLVED");
  if (fields("updated_at").length!==1 || !/^\d{4}-\d{2}-\d{2}/.test(fields("updated_at")[0] || "")) issues.push("UPDATED_AT_UNRESOLVED");
  for (const [name,count] of Object.entries(counts)) if(count!==1) issues.push(name+"_NOT_UNIQUE");
  if (/^historical_aliases:|ALIAS_IDENTITY_VERIFIED|NEXT_STEP_ALIAS_HISTORY/m.test(text)) issues.push("ALIAS_RECONCILIATION_REQUIRED");
  return {ok:true,status:"SOURCE_IDENTITY_READ",case_id:expected.case_id,state_id:expected.state_id,
    file_id:document.documentId,native_revision:document.revisionId,logical_revision:logicalRevision,
    section_counts:counts,issues,readyForCases:false,caseMemoryEnabled:false,mutation:"NOT_EXECUTED",
    evidenceValidation:"NOT_EXECUTED"};
}

/** @param {Request} request @param {any} env @param {string} [principalSub] */
export async function handleGoogleDrive(request, env, principalSub = undefined) {
  const GD_ORIGIN=gdOrigin(env), GD_CALLBACK=GD_ORIGIN+"/oauth/google/callback";
  let stage="REQUEST";
  const url=new URL(request.url);
  let reviewFields;
  if(url.origin!==GD_ORIGIN) return gdJson({ok:false,error:"WRONG_ORIGIN"},400);
  if(url.pathname==="/api/drive/diagnostics" && request.method==="GET") {
    return gdJson({ok:true,configuration:{
      clientIdPresent:Boolean(env.GOOGLE_CLIENT_ID),
      clientSecretPresent:Boolean(env.GOOGLE_CLIENT_SECRET),
      vaultBound:Boolean(env.FABLE_AUTH_KV?.get && env.FABLE_AUTH_KV?.put && env.FABLE_AUTH_KV?.delete)
    },readyForCases:false});
  }
  try {requireMasterKey(env.ENCRYPTION_MASTER_KEY);}catch{return gdJson({ok:false,error:"AT_REST_KEY_REQUIRED",readyForCases:false},403);}
  if(!gdConfig(env)) return gdJson({ok:false,error:"DRIVE_SETUP_REQUIRED",required:["GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","FABLE_AUTH_KV"],readyForCases:false},503);
  try {
    if(request.method==="POST") {
      stage="FORM_VALIDATION";
      const failure=await gdValidateForm(request,env,url.pathname);
      if(failure?.fields) reviewFields=failure.fields;
      if(failure?.error) return gdJson({ok:false,error:failure.error,notice:"Abre de nuevo la pantalla de conexión y pulsa su botón.",retry:GD_ORIGIN+(url.pathname==="/api/drive/test"?"/api/drive/test":"/oauth/google/start")},failure.status);
    }
    if(url.pathname==="/oauth/google/start" && request.method==="GET") {
      stage="FORM_RENDER";
      return await gdForm("/oauth/google/start","Conectar mi Google Drive",
        "Autoriza únicamente tu cuenta aldofloresp@gmail.com. Se solicitará acceso a archivos creados o seleccionados para esta aplicación. Los expedientes y el historial siguen deshabilitados.", env);
    }
    if(url.pathname==="/oauth/google/start" && request.method==="POST") {
      const state=gdRandom(), verifier=gdRandom();
      stage="OAUTH_STATE_SAVE";
      await gdPut(env,"oauth-state:"+state,{verifier,access_sub:principalSub,createdAt:Date.now()},{expirationTtl:600});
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
      stage="OAUTH_STATE_READ";
      const pending=await gdGet(env,"oauth-state:"+state);
      if(!pending || pending.access_sub!==principalSub || Date.now()-pending.createdAt>600000 || Date.now()<pending.createdAt) return gdJson({ok:false,error:"EXPIRED_OAUTH_STATE"},400,gdClear);
      stage="OAUTH_STATE_CONSUME";
      await env.FABLE_AUTH_KV.delete("oauth-state:"+state);
      if(url.searchParams.has("error")) return gdJson({ok:false,error:"CONSENT_NOT_GRANTED"},400,gdClear);
      const code=url.searchParams.get("code");
      if(!code) return gdJson({ok:false,error:"OAUTH_CODE_MISSING"},400,gdClear);
      stage="TOKEN_EXCHANGE";
      const token=await gdToken(env,{grant_type:"authorization_code",code,redirect_uri:GD_CALLBACK,code_verifier:pending.verifier});
      stage="GOOGLE_IDENTITY";
      const email=await gdIdentity(token.access_token);
      if(typeof token.scope!=="string" || !token.scope.split(" ").includes(GD_SCOPE) || token.scope.split(" ").includes("https://www.googleapis.com/auth/drive"))
        return gdJson({ok:false,error:"UNEXPECTED_DRIVE_SCOPE"},400,gdClear);
      if(typeof token.refresh_token!=="string" || !token.refresh_token) return gdJson({ok:false,error:"OFFLINE_CONSENT_REQUIRED"},400,gdClear);
      // Store only encrypted refresh credentials. Access tokens are never persisted or returned.
      stage="VAULT_SAVE";
      await gdPut(env,"google-connection",{refresh_token:token.refresh_token,email,access_sub:principalSub,connectedAt:new Date().toISOString()});
      return new Response(null,{status:303,headers:{...gdHeaders,...gdClear,location:GD_ORIGIN+"/api/drive"}});
    }
    if(url.pathname==="/api/drive" && request.method==="GET") {
      stage="VAULT_READ";
      const connection=await gdGet(env,"google-connection");
      if(!connection) return gdJson({ok:true,connected:false,status:"CONSENT_REQUIRED",start:GD_ORIGIN+"/oauth/google/start",readyForCases:false});
      stage="TOKEN_REFRESH";
      await gdRefresh(env,connection);
      return gdJson({ok:true,connected:true,account:connection.email,status:"GOOGLE_IDENTITY_VERIFIED",
        scope:GD_SCOPE,connectedAt:connection.connectedAt,storageTest:"NOT_EXECUTED_BY_STATUS",
        test:GD_ORIGIN+"/api/drive/test",readyForCases:false,caseMemoryEnabled:false,conversationHistoryEnabled:false});
    }
    if(url.pathname==="/api/drive/review-state" && request.method==="GET") {
      return await gdForm("/api/drive/review-state","Revisar identidad del estado",
        "Lectura de un único CASE STATE previamente seleccionado para esta aplicación. No guarda ni modifica expedientes. No envía datos a DeepSeek.",env,
        '<p><label>CASE_ID <input required name="case_id" maxlength="160" pattern="[A-Za-z0-9_-]+"></label></p>'+
        '<p><label>STATE_ID <input required name="state_id" maxlength="160" pattern="[A-Za-z0-9_-]+"></label></p>'+
        '<p><label>ID del Google Doc <input required name="file_id" maxlength="160" pattern="[A-Za-z0-9_-]+"></label></p>');
    }
    if(url.pathname==="/api/drive/review-state" && request.method==="POST") {
      const reference={case_id:reviewFields?.case_id,state_id:reviewFields?.state_id,file_id:reviewFields?.file_id};
      if(!/^[A-Za-z0-9_-]{10,160}$/.test(reference.file_id || "") ||
         !/^[A-Za-z0-9_-]{1,160}$/.test(reference.case_id || "") ||
         !/^[A-Za-z0-9_-]{1,160}$/.test(reference.state_id || ""))
        return gdJson({ok:false,error:"INVALID_CASE_REFERENCE",readyForCases:false},400);
      stage="VAULT_READ";
      const connection=await gdGet(env,"google-connection");
      if(!connection) return gdJson({ok:false,error:"CONSENT_REQUIRED",readyForCases:false},409);
      stage="TOKEN_REFRESH";
      const access=await gdRefresh(env,connection);
      stage="CASE_STATE_READ";
      let response;
      try {
        response=await gdGoogle("https://docs.googleapis.com/v1/documents/"+reference.file_id+"?includeTabsContent=true",{
          headers:{authorization:"Bearer "+access}
        });
      } catch(error) {
        if([403,404].includes(error?.googleHttpStatus))
          return gdJson({ok:false,error:"SOURCE_NOT_ACCESSIBLE",notice:"Google rechazó la lectura. Comprueba que Google Docs API esté habilitada y que el archivo esté seleccionado para esta aplicación. ChatGPT y el Worker tienen autorizaciones independientes; no se ampliaron los permisos de Drive.",readyForCases:false},409);
        throw error;
      }
      // Limit provider data before parsing. Never log document bodies.
      const reader=response.body.getReader(),chunks=[];let length=0;
      for(;;) {
        const part=await reader.read();if(part.done)break;
        length+=part.value.byteLength;
        if(length>1000000) {await reader.cancel();return gdJson({ok:false,error:"SOURCE_TOO_LARGE",readyForCases:false},413);}
        chunks.push(part.value);
      }
      const bytes=new Uint8Array(length);let offset=0;
      for(const chunk of chunks) {bytes.set(chunk,offset);offset+=chunk.length;}
      const result=inspectCaseState(JSON.parse(new TextDecoder().decode(bytes)),reference);
      return gdJson({...result,read_at:new Date().toISOString(),saved:false},result.ok?200:409);
    }
    if(url.pathname==="/api/drive/test" && request.method==="GET") {
      stage="FORM_RENDER";
      return await gdForm("/api/drive/test","Guardar y releer prueba sintética",
        "Se creará un archivo JSON de prueba en Mi unidad. No se leerán ni importarán expedientes.", env);
    }
    if(url.pathname==="/api/drive/test" && request.method==="POST") {
      stage="VAULT_READ";
      const connection=await gdGet(env,"google-connection");
      if(!connection) return gdJson({ok:false,error:"CONSENT_REQUIRED"},409);
      stage="TOKEN_REFRESH";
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
      stage="SYNTHETIC_UPLOAD";
      const created=await (await gdGoogle("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,version,modifiedTime",{
        method:"POST",headers:{authorization:"Bearer "+access,"content-type":"multipart/related; boundary="+boundary},body})).json();
      if(typeof created.id!=="string" || !/^[A-Za-z0-9_-]+$/.test(created.id)) throw new Error("FILE_ID_MISSING");
      const fileUrl="https://www.googleapis.com/drive/v3/files/"+created.id;
      stage="SYNTHETIC_READBACK";
      const readback=await (await gdGoogle(fileUrl+"?alt=media",{headers:{authorization:"Bearer "+access}})).text();
      if(readback!==content) return gdJson({ok:false,error:"READBACK_MISMATCH",fileId:created.id,operationId},502);
      const receipt={operation_id:operationId,file_id:created.id,case_id:data.case_id,state_id:data.state_id,
        revision_before:null,logical_revision_after:1,native_revision_after:created.version??null,
        saved_at:savedAt,readback_at:new Date().toISOString(),preserved_fields:"EXACT_BYTES_MATCH",
        result:"PASS_READBACK",synthetic:true,readyForCases:false};
      // A receipt contains no case evidence or credentials.
      stage="RECEIPT_SAVE";
      await gdPut(env,"last-synthetic-test",receipt);
      return gdJson({ok:true,receipt});
    }
    return gdJson({ok:false,error:"METHOD_OR_ROUTE_NOT_ALLOWED"},405);
  } catch(error) {
    // Report only a controlled stage, whitelisted reason and numeric HTTP status.
    const allowed=new Set(["invalid_client","invalid_grant","access_denied","unauthorized_client","invalid_scope","redirect_uri_mismatch","GOOGLE_REQUEST_FAILED","GOOGLE_NETWORK_FAILED"]);
    const reason=allowed.has(error?.safeReason)?error.safeReason:
      (["VAULT_READ","VAULT_SAVE","OAUTH_STATE_READ","OAUTH_STATE_SAVE","OAUTH_STATE_CONSUME","RECEIPT_SAVE"].includes(stage)?"AUTHORIZATION_STORAGE_FAILED":"INTERNAL_OPERATION_FAILED");
    const messages={
      invalid_client:"Google rechazó el ID o secreto del cliente. Comprueba que ambos pertenecen al cliente FABLE RAZONA - Drive.",
      invalid_grant:"La autorización venció, fue revocada o el código ya fue usado. Abre la conexión de nuevo.",
      redirect_uri_mismatch:"La dirección de retorno debe coincidir exactamente con la configurada en Google.",
      access_denied:"Google no concedió el permiso. Inicia la conexión de nuevo con tu cuenta autorizada.",
      GOOGLE_NETWORK_FAILED:"No se pudo contactar con Google. No se reintentó ninguna escritura.",
      AUTHORIZATION_STORAGE_FAILED:"No se pudo leer o guardar la autorización. Comprueba la vinculación KV y si cambió el secreto.",
    };
    return gdJson({ok:false,error:"DRIVE_OPERATION_FAILED",stage,reason,
      ...(Number.isInteger(error?.googleHttpStatus)?{googleHttpStatus:error.googleHttpStatus}:{}),
      notice:messages[reason]||"Falló el paso indicado. No se mostraron credenciales ni se reintentaron escrituras.",
      retry:GD_ORIGIN+"/oauth/google/start",readyForCases:false},502,gdClear);
  }
}

/** Private gateway capability. Called only after Access, D06 and server ACL.
 * Refresh credentials stay encrypted in staging KV; never accepted in JSON. */
export async function getGoogleDriveAccessToken(env, principalSub) {
 if(!gdConfig(env) || !principalSub || env.D07_GOOGLE_ACCESS_SUB!==principalSub ||
    gdOrigin(env)!=="https://fable-razona-staging.aldofloresp.workers.dev")
  throw Error("GOOGLE_SETUP_REQUIRED");
 const connection=await gdGet(env,"google-connection");
 if(!connection || connection.email!==GD_OWNER || connection.access_sub!==principalSub)
  throw Error("GOOGLE_CONSENT_REQUIRED");
 return gdRefresh(env,connection);
}

// Pure encryption helper for the authenticated administrative staging bootstrap.
export {gdSeal as sealGoogleConnection};
