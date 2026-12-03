// Private in-process Drive gateway: only the authenticated frontal imports it.
// No public storage RPC, client-selected destination, credential or principal.
import {GoogleDriveMemoryStorage,GoogleDriveTransport,DriveStorageError,validDocsTabId} from "./d07-google-drive.mjs";
import {enforceAtRestPolicy,AtRestPolicyError} from "./d07-at-rest-policy.js";
import {getGoogleDriveAccessToken} from "./google-drive.js";
import {boundedText,MemoryError} from "./d07-storage.js";
import {assertSafeDerivedPdfState} from "./pdf-derived-record-policy.js";
export interface DriveEnv {
 D07_STORAGE_KIND?:string; D07_CASE_ACL?:string; D07_RECEIPT_KEY?:string; D07_MEMORY_ENCRYPTION_KEY?:string; D07_ENCRYPTION_KEYRING?:string;
 D07_DRIVE_POLICY?:string; D07_GOOGLE_ACCESS_SUB?:string;
 D07_PROD_SYNTHETIC_DOC_ID?:string; D07_PROD_SYNTHETIC_ACCESS_SUB?:string;
 D07_PROD_SYNTHETIC_CASE_ACL?:string; D07_PROD_SYNTHETIC_RECEIPT_KEY?:string; D07_PROD_SYNTHETIC_ENCRYPTION_KEY?:string;
 D07_STAGING_DOC_ID?:string; // Optional explicit denylist comparator only; not required.
 GOOGLE_CLIENT_ID?:string; GOOGLE_CLIENT_SECRET?:string; GOOGLE_OAUTH_ORIGIN?:string;
 FABLE_AUTH_KV?:KVNamespace;
}
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'; frame-ancestors 'none'"}});
const id=(v:unknown):v is string=>typeof v==="string" && /^[A-Za-z0-9_-]{1,200}$/.test(v);
class CaseAclError extends MemoryError {
 gate:string;
 constructor(gate:string){super(403,"CASE_ACCESS_DENIED");this.gate=gate;}
}
export async function handleD07Drive(request:Request,env:DriveEnv,principalSub:string):Promise<Response>{
 try{
  if(!["GET","POST"].includes(request.method))throw new MemoryError(405,"METHOD_NOT_ALLOWED");
  const url=new URL(request.url);
  const productionSynthetic=env.D07_DRIVE_POLICY==="PRODUCTION_SYNTHETIC_DRIVE_V1";
  const staging=env.D07_DRIVE_POLICY==="TEST_DRIVE_DOCS_V1";
  const expectedOrigin=productionSynthetic
    ?"https://fable-razona-prod.aldofloresp.workers.dev"
    :"https://fable-razona-staging.aldofloresp.workers.dev";
  // Production synthetic storage is fail-closed unless the separate test Doc, ACL,
  // principal and receipt key are provisioned. The same authenticated Access sub may
  // be used in staging: per-environment ACL, Doc and origins provide isolation.
  // None is passed from the client.
  const productionReady=!productionSynthetic || (
    id(env.D07_PROD_SYNTHETIC_DOC_ID) &&
    (!env.D07_STAGING_DOC_ID || (id(env.D07_STAGING_DOC_ID) &&
      env.D07_PROD_SYNTHETIC_DOC_ID!==env.D07_STAGING_DOC_ID)) &&
    typeof env.D07_PROD_SYNTHETIC_ACCESS_SUB==="string" &&
    env.D07_PROD_SYNTHETIC_ACCESS_SUB.length>=8 &&
    env.D07_PROD_SYNTHETIC_ACCESS_SUB===principalSub &&
    env.D07_GOOGLE_ACCESS_SUB===principalSub &&
    typeof env.D07_PROD_SYNTHETIC_CASE_ACL==="string" &&
    typeof env.D07_PROD_SYNTHETIC_RECEIPT_KEY==="string" &&
    new TextEncoder().encode(env.D07_PROD_SYNTHETIC_RECEIPT_KEY).length>=32
  );
  // Staging retains its existing receipt key/ACL, and prod never falls back to them.
  const receiptSecret=productionSynthetic?env.D07_PROD_SYNTHETIC_RECEIPT_KEY:env.D07_RECEIPT_KEY;
  const encryptionKey=productionSynthetic?env.D07_PROD_SYNTHETIC_ENCRYPTION_KEY:env.D07_MEMORY_ENCRYPTION_KEY;
  if(env.D07_STORAGE_KIND!=="GOOGLE_DRIVE" || (!productionSynthetic&&!staging) ||
    env.GOOGLE_OAUTH_ORIGIN!==expectedOrigin || url.origin!==expectedOrigin ||
    !productionReady || !receiptSecret || new TextEncoder().encode(receiptSecret).length<32 ||
    !encryptionKey || !/^[a-fA-F0-9]{64}$/.test(encryptionKey) ||
    !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || env.D07_GOOGLE_ACCESS_SUB!==principalSub ||
    !env.FABLE_AUTH_KV?.get || !env.FABLE_AUTH_KV?.put || !env.FABLE_AUTH_KV?.delete)
   throw new MemoryError(503,"DRIVE_SETUP_REQUIRED");
  let input:any;
  if(request.method==="POST"){
   if(request.headers.get("content-type")?.split(";")[0]!=="application/json")throw new MemoryError(400,"JSON_REQUIRED");
   try{input=JSON.parse(await boundedText(request.body,131072));}
   catch(e){if(e instanceof MemoryError)throw e;throw new MemoryError(400,"INVALID_INPUT");}
  }else{
   input=Object.create(null);
   url.searchParams.forEach((v,k)=>{if(Object.hasOwn(input,k))throw new MemoryError(400,"INVALID_INPUT");input[k]=v;});
  }
  const fields=request.method==="POST"?["case_id","state_id","operation_id","expected_revision","expected_native_revision","content","storage_kind"]:["case_id","state_id","storage_kind"];
  if(!input || Array.isArray(input) || typeof input!=="object" || Object.keys(input).some(k=>!fields.includes(k)) ||
     (Object.hasOwn(input,"storage_kind") && input.storage_kind!=="GOOGLE_DRIVE"))
   throw new MemoryError(400,"INVALID_INPUT");
  if(typeof input.case_id!=="string" ||
     !(productionSynthetic?input.case_id==="FABLE-TEST-PROD-2026":/^TEST-[A-Za-z0-9_-]{1,150}$/.test(input.case_id)) ||
     typeof input.state_id!=="string" ||
     !(productionSynthetic?input.state_id==="FABLE-TEST-STATE-2026":/^TEST-[A-Za-z0-9_-]{1,150}$/.test(input.state_id)))
   throw new CaseAclError("TEST_REFERENCE");
  // FABLE-TEST-PROD-2026 is the single pilot ID approved by the fiscal;
  // a general FABLE-TEST-* allowance would unnecessarily widen production access.
  let acl:any;
  const aclSource=productionSynthetic?env.D07_PROD_SYNTHETIC_CASE_ACL:env.D07_CASE_ACL;
  try{acl=JSON.parse(aclSource||"");}catch{throw new CaseAclError("ACL_PARSE");}
  if(!Array.isArray(acl))throw new CaseAclError("ACL_SHAPE");
  const matches=acl.filter((r:any)=>r?.case_id===input.case_id && r?.state_id===input.state_id);
  const row=matches[0];
  if(matches.length!==1 || (productionSynthetic && acl.length!==1))throw new CaseAclError("ACL_MATCH");
  if(row.storage_kind!=="GOOGLE_DRIVE")throw new CaseAclError("ACL_STORAGE");
  if(!id(row.file_id) || (productionSynthetic && row.file_id!==env.D07_PROD_SYNTHETIC_DOC_ID))throw new CaseAclError("ACL_FILE");
  if(!validDocsTabId(row.tab_id))throw new CaseAclError("ACL_TAB");
  if(!Array.isArray(row.principals)||!row.principals.includes(principalSub) ||
     (productionSynthetic && (row.principals.length!==1 || row.principals[0]!==env.D07_PROD_SYNTHETIC_ACCESS_SUB)))throw new CaseAclError("ACL_PRINCIPAL");
  if(acl.filter((r:any)=>r?.file_id===row.file_id).length!==1)throw new CaseAclError("ACL_FILE_REUSED");
  enforceAtRestPolicy(row);
  // Explicit per-key resolution; never accept client-supplied key material.
  let effectiveEncryptionKey=encryptionKey;
  if(row.at_rest===true){
    let keyring:unknown;
    try{keyring=JSON.parse(env.D07_ENCRYPTION_KEYRING||"");}catch{throw new AtRestPolicyError();}
    if(!keyring || typeof keyring!=="object" || Array.isArray(keyring))throw new AtRestPolicyError();
    const entries=keyring as Record<string,unknown>;
    if(!Object.hasOwn(entries,row.key_id))throw new AtRestPolicyError();
    const selected=entries[row.key_id];
    if(!selected || typeof selected!=="object" || Array.isArray(selected))throw new AtRestPolicyError();
    const key=selected as Record<string,unknown>;
    if(key.status!==row.status || !["active","rotating"].includes(String(key.status)) ||
       typeof key.material!=="string" || !/^[a-fA-F0-9]{64}$/.test(key.material))throw new AtRestPolicyError();
    effectiveEncryptionKey=key.material;
  }
  // Check the whole write before any Google request or credential decryption.
  if(request.method==="POST" && (
     !["case_id","state_id","operation_id","expected_revision","expected_native_revision","content"].every(k=>Object.hasOwn(input,k)) ||
     !id(input.operation_id) || !Number.isSafeInteger(input.expected_revision) ||
     input.expected_revision<0 || input.expected_revision>=Number.MAX_SAFE_INTEGER ||
     typeof input.expected_native_revision!=="string" || !input.expected_native_revision ||
     !input.content || typeof input.content!=="object" || Array.isArray(input.content) ||
     new TextEncoder().encode(JSON.stringify(input.content)).length>65536))
   throw new MemoryError(400,"INVALID_INPUT");
  let token:Promise<string>|undefined;
  const transport=new GoogleDriveTransport({accessToken:()=>token??=getGoogleDriveAccessToken(env,principalSub)});
  const receiptKey=await crypto.subtle.importKey("raw",new TextEncoder().encode(receiptSecret),
   {name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
  const provider=new GoogleDriveMemoryStorage({transport,receiptKey,encryptionKey:effectiveEncryptionKey,binding:{
   case_id:input.case_id,state_id:input.state_id,file_id:row.file_id,tab_id:row.tab_id,actor_sub:principalSub}});
  if(request.method==="GET"){
   const snapshot=await provider.read();
   try {assertSafeDerivedPdfState(snapshot.state.content);} catch {throw new MemoryError(503,"PDF_METADATA_UNSAFE");}
   return json({ok:true,storage_kind:"GOOGLE_DRIVE",contract_version:2,content:snapshot.state.content,
    readback:{file_id:snapshot.file_id,logical_revision:snapshot.state.logical_revision,native_revision:snapshot.native_revision,
     snapshot_sha256:snapshot.snapshot_sha256,snapshot_representation:snapshot.snapshot_representation,
     readback_at:snapshot.readback_at,status:"PASS_READBACK"},readyForCases:false});
  }
  try {assertSafeDerivedPdfState(input.content);} catch {throw new MemoryError(400,"PDF_METADATA_UNSAFE");}
  const receipt=await provider.write({operation_id:input.operation_id,expected_native_revision:input.expected_native_revision,
   expected_logical_revision:input.expected_revision,content:input.content});
  return json({ok:true,storage_kind:"GOOGLE_DRIVE",contract_version:2,receipt,readyForCases:false});
 }catch(e){
  if(e instanceof AtRestPolicyError)return json({ok:false,error:e.code},e.status);
  if(e instanceof CaseAclError)return json({ok:false,error:e.code,denial_gate:e.gate},e.status);
  if(e instanceof MemoryError || e instanceof DriveStorageError)return json({ok:false,error:e.code},e.status);
  // Provider/OAuth responses and exception text can contain secrets. Never reflect.
  return json({ok:false,error:"DRIVE_OPERATION_UNAVAILABLE"},503);
 }
}
