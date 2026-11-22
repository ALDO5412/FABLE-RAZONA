import {ensureMemoryReady,readSyntheticState,writeSyntheticState} from './memory-guard.js';
export interface TestEnv {FABLE_DB?:D1Database;ENABLE_SYNTHETIC_TESTS?:string;SYNTHETIC_AUTHORIZED_CASE_ID?:string}
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export async function syntheticMemory(request:Request,env:TestEnv,verifiedSub:string):Promise<Response>{
 if(env.ENABLE_SYNTHETIC_TESTS!=='true')return json({ok:false,error:'DISABLED'},503);
 // Server-controlled case grant; never accept an authorization claim from request input.
 if(!verifiedSub||verifiedSub.length>256)return json({ok:false,error:'VERIFIED_IDENTITY_REQUIRED'},401);
 const granted=env.SYNTHETIC_AUTHORIZED_CASE_ID;
 if(!granted||!/^TEST-INF-[AB]001$/.test(granted))return json({ok:false,error:'SYNTHETIC_GRANT_MISSING'},503);
 const actor={id:verifiedSub,authorizedCaseId:granted};
 const url=new URL(request.url),caseId=url.searchParams.get('case_id')??'',stateId=url.searchParams.get('state_id')??'';
 try{
  await ensureMemoryReady(env);
  if(request.method==='GET'){
   const row=await readSyntheticState(env,actor,caseId,stateId);
   return row?json({ok:true,...row}):json({ok:false,error:'NOT_FOUND'},404);
  }
  if(request.method!=='POST')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405);
  const raw=await request.text();if(raw.length>4096)return json({ok:false,error:'TOO_LARGE'},413);
  const body=JSON.parse(raw) as {case_id?:string;state_id?:string;value?:string;expected_version?:number};
  const result=await writeSyntheticState(env,actor,body.case_id??'',body.state_id??'',body.value??'',body.expected_version??-1);
  return json({ok:true,...result});
 }catch(e){
  const code=e instanceof Error?e.message:'MEMORY_ERROR';
  const status=code==='CROSS_CASE_ACCESS_DENIED'?403:code==='INVALID_SYNTHETIC_SCOPE'||code==='INVALID_SYNTHETIC_PAYLOAD'?400:503;
  // No silent fallback; structured error without sensitive content.
  console.error('FR-MEM-FIX-001',code);
  return json({ok:false,error:code},status);
 }
}
