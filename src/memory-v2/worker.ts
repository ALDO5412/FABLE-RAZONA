import {createRemoteJWKSet,jwtVerify} from 'jose';
import {observeEmbedding,type EmbeddingEnv} from './embeddings.js';
import {mediate,type LegalDecision} from './mediation.js';
import {load,loadRevision,recoverContext,searchSemantic,authorizeEmbedding,save,saveProviderEmbedding,persistLegalDecision,observeDriveDocument,type SyntheticDriveEnv,MemoryFault,type Env as StoreEnv,type SaveCommand} from './service.js';

export interface WorkerEnv extends StoreEnv, EmbeddingEnv, SyntheticDriveEnv {
 ACCESS_TEAM_DOMAIN?:string;
 ACCESS_AUD?:string;
 ACCESS_ALLOWED_EMAIL?:string;
 D06_VERIFIER?:Pick<Fetcher,'fetch'>;
 D06_BRIDGE_TOKEN?:string;
}
const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const json=(payload:unknown,status=200)=>Response.json(payload,{status,headers});

export async function authenticate(request:Request,env:WorkerEnv):Promise<{sub:string}|null>{
 if(env.MEMORY_V2_TEST_ONLY!=='true'||!env.ACCESS_TEAM_DOMAIN||!env.ACCESS_AUD||!env.ACCESS_ALLOWED_EMAIL)return null;
 if(!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_DOMAIN))return null;
 const token=request.headers.get('cf-access-jwt-assertion');if(!token)return null;
 try {
  const issuer='https://'+env.ACCESS_TEAM_DOMAIN;
  const keyset=createRemoteJWKSet(new URL(issuer+'/cdn-cgi/access/certs'));
  const verified=await jwtVerify(token,keyset,{issuer,audience:env.ACCESS_AUD,algorithms:['RS256'],requiredClaims:['sub','exp','email']});
  const email=verified.payload.email;
  if(typeof verified.payload.sub!=='string'||!verified.payload.sub
    ||typeof email!=='string'||email.trim().toLowerCase()!==env.ACCESS_ALLOWED_EMAIL.toLowerCase())return null;
  return {sub:verified.payload.sub};
 }catch{return null}
}

// Only called after an authenticated request by the worker entrypoint.
export async function authorizedRequest(request:Request,env:WorkerEnv,principal:{sub:string}):Promise<Response>{
 let legalDecision:LegalDecision|undefined;
 const denied=await mediate(request,env,principal.sub,d=>{legalDecision=d;});
 if(denied)return denied;
 const url=new URL(request.url);
 try {
  if(request.method==='GET'){
   if(url.searchParams.size===1&&url.searchParams.getAll('case_id').length===1)return json({ok:true,records:await recoverContext(env,principal,url.searchParams.get('case_id')||'')});
   if(![2,3].includes(url.searchParams.size)||url.searchParams.getAll('case_id').length!==1||url.searchParams.getAll('state_id').length!==1)return json({ok:false,error:'INVALID_QUERY'},400);
   const caseId=url.searchParams.get('case_id')||'',stateId=url.searchParams.get('state_id')||'';
   const revision=url.searchParams.get('revision');
   if(url.searchParams.size===3&&(url.searchParams.getAll('revision').length!==1||!revision||! /^[1-9][0-9]{0,6}$/.test(revision)))return json({ok:false,error:'INVALID_QUERY'},400);
   const result=revision===null?await load(env,principal,caseId,stateId):await loadRevision(env,principal,caseId,stateId,Number(revision));
   return json({ok:true,...result});
  }
  if(request.method!=='POST')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405);
  if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return json({ok:false,error:'JSON_REQUIRED'},400);
  const content=await request.text();
  if(content.length>32768)return json({ok:false,error:'TOO_LARGE'},413);
  let body:unknown;
  try{body=JSON.parse(content)}catch{return json({ok:false,error:'INVALID_JSON'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({ok:false,error:'INVALID_COMMAND'},400);
  const search=body as Record<string,unknown>;
  if(search.action==='legal_validate'){
   if(!legalDecision||Object.keys(search).sort().join(',')!=='action,case_id,expected_revision,operation_id,state_id'||typeof search.case_id!=='string'||typeof search.state_id!=='string'||typeof search.operation_id!=='string'||search.expected_revision!==0)return json({ok:false,error:'INVALID_LEGAL_COMMAND'},400);
   const stored=await persistLegalDecision(env,principal,{case_id:search.case_id,state_id:search.state_id,operation_id:search.operation_id,expected_revision:0},legalDecision);
   return json({ok:legalDecision.outcome==='PASS',legal_decision:legalDecision,...stored},legalDecision.outcome==='PASS'?200:422);
  }
  if(legalDecision)return json({ok:false,error:'INVALID_LEGAL_COMMAND'},400);
  if(search.action==='fs_document_observe'){
   if(Object.keys(search).sort().join(',')!=='action,case_id,evidence_id,expected_revision,operation_id,state_id'||typeof search.case_id!=='string'||typeof search.evidence_id!=='string'||typeof search.state_id!=='string'||typeof search.operation_id!=='string'||search.expected_revision!==0)return json({ok:false,error:'INVALID_FS_DOCUMENT_COMMAND'},400);
   return json({ok:true,...await observeDriveDocument(env,principal,{case_id:search.case_id,state_id:search.state_id,operation_id:search.operation_id,expected_revision:0},search.evidence_id)});
  }
  if(search.action==='semantic_embed'||search.action==='semantic_text_search'){
   const writing=search.action==='semantic_embed';
   const keys=writing?'action,case_id,expected_revision,operation_id,state_id,text':'action,case_id,limit,text';
   if(Object.keys(search).sort().join(',')!==keys||typeof search.case_id!=='string'||typeof search.text!=='string')return json({ok:false,error:'INVALID_COMMAND'},400);
   if(writing&&(typeof search.state_id!=='string'||!search.state_id.startsWith('TEST-SEM-')||typeof search.operation_id!=='string'||typeof search.expected_revision!=='number'))return json({ok:false,error:'INVALID_COMMAND'},400);
   if(!writing&&(typeof search.limit!=='number'||!Number.isSafeInteger(search.limit)||search.limit<1||search.limit>100))return json({ok:false,error:'INVALID_QUERY'},400);
   await authorizeEmbedding(env,principal,search.case_id);
   if(writing)return json({ok:true,...await saveProviderEmbedding(env,principal,{case_id:search.case_id,state_id:search.state_id as string,operation_id:search.operation_id as string,expected_revision:search.expected_revision as number},search.text)});
   const observed=await observeEmbedding(env,search.text);
   return json({ok:true,query_provenance:observed.provenance.provenance_type,records:await searchSemantic(env,principal,search.case_id,observed.vector,observed.model,search.limit as number,observed.provenance.provenance_type)});
  }
  if(search.action==='semantic_search'){
   if(Object.keys(search).sort().join(',')!=='action,case_id,limit,model,vector'||typeof search.case_id!=='string'||typeof search.model!=='string'||typeof search.limit!=='number'||!Array.isArray(search.vector)||search.vector.some(x=>typeof x!=='number'))return json({ok:false,error:'INVALID_QUERY'},400);
   return json({ok:true,query_provenance:'EXTERNAL_UNVERIFIED',records:await searchSemantic(env,principal,search.case_id,search.vector,search.model,search.limit)});
  }
  const allowed=['case_id','state_id','operation_id','expected_revision','value'];
  const obj=body as Record<string,unknown>;
  if(Object.keys(obj).length!==allowed.length||Object.keys(obj).some(x=>!allowed.includes(x)))return json({ok:false,error:'INVALID_COMMAND'},400);
  const result=await save(env,principal,obj as SaveCommand);
  return json({ok:true,...result});
 }catch(error){
  if(error instanceof MemoryFault)return json({ok:false,error:error.code},error.status);
  console.error('MEMORY_V2_UNEXPECTED');
  return json({ok:false,error:'MEMORY_UNAVAILABLE'},503);
 }
}
export default {
 async fetch(request:Request,env:WorkerEnv):Promise<Response>{
  const path=new URL(request.url).pathname;
  if(request.method==='GET'&&path==='/healthz')return json({ok:true,readyForCases:false});
  if(path!=='/v2/memory')return json({ok:false,error:'NOT_FOUND'},404);
  const principal=await authenticate(request,env);
  if(!principal)return json({ok:false,error:'UNAUTHORIZED'},401);
  return authorizedRequest(request,env,principal);
 }
};
