import {authenticate,authorizedRequest,verifyAccessPrincipal,type WorkerEnv} from './worker.js';
import {machineMayAccess} from './access-principal.mjs';
import type {JWTVerifyGetKey} from 'jose';

export const STAGING_INGRESS_ORIGIN = 'https://fable-razona-staging.aldofloresp.workers.dev';
const PATH = '/v2/memory';
const headers = {'cache-control':'no-store','x-content-type-options':'nosniff'};
const deny=(status:number,error:string)=>Response.json({ok:false,error},{status,headers});

export type StagingGatewayEnv = {
 D06_STAGING_GATEWAY_ENABLED?:string;
 MEMORY_V2_CANONICAL_TEST?:Pick<Fetcher,'fetch'>;
};
export type StagingMemoryEnv = WorkerEnv & {
 D06_INTERNAL_STAGING_ENABLED?:string;
 D06_STAGING_INGRESS_AUD?:string;
};

function validTarget(request:Request):boolean {
 const url=new URL(request.url);
 return url.origin===STAGING_INGRESS_ORIGIN&&url.pathname===PATH;
}

// The frontal Worker uses only the named private service binding, never an URL fetch.
export async function forwardStagingMemory(request:Request,env:StagingGatewayEnv):Promise<Response>{
 if(env.D06_STAGING_GATEWAY_ENABLED!=='true'||!validTarget(request))return deny(404,'NOT_FOUND');
 const token=request.headers.get('cf-access-jwt-assertion');
 if(!token||token.length>16384)return deny(401,'UNAUTHORIZED');
 if(!env.MEMORY_V2_CANONICAL_TEST)return deny(503,'STAGING_BINDING_REQUIRED');
 const filtered=new Headers(request.headers);
 // A Cloudflare-signed assertion is forwarded; the Access credentials are not.
 filtered.delete('cf-access-client-id');filtered.delete('cf-access-client-secret');
 filtered.delete('cf-authorization');filtered.delete('cookie');
 // Do not change headers outside the existing signed D06 context. A cookie
 // request would otherwise alter that context: return a denial instead.
 if(request.headers.has('cookie')||request.headers.has('authorization'))return deny(401,'MACHINE_ONLY');
 try { return await env.MEMORY_V2_CANONICAL_TEST.fetch(new Request(request,{headers:filtered})); }
 catch { return deny(503,'STAGING_BINDING_UNAVAILABLE'); }
}

export async function authorizeInternalStaging(request:Request,env:StagingMemoryEnv,keyset?:JWTVerifyGetKey){
 const aud=env.D06_STAGING_INGRESS_AUD;
 if(env.D06_INTERNAL_STAGING_ENABLED!=='true'||env.MEMORY_V2_TEST_ONLY!=='true'
  ||env.ACCESS_STAGING_MACHINE_ONLY!=='true'||!aud||!env.ACCESS_AUD||aud===env.ACCESS_AUD
  ||!validTarget(request))return {denied:deny(404,'NOT_FOUND')};
 const inbound={...env,ACCESS_AUD:aud};
 const principal=keyset
  ?await verifyAccessPrincipal(request.headers.get('cf-access-jwt-assertion')||'',inbound,keyset)
  :await authenticate(request,inbound);
 if(principal?.kind!=='machine')return {denied:deny(401,'UNAUTHORIZED')};
 if(!await machineMayAccess(request))return {denied:deny(403,'TEST_SCOPE_REQUIRED')};
 return {principal};
}

export async function handleInternalStaging(request:Request,env:StagingMemoryEnv):Promise<Response>{
 const decision=await authorizeInternalStaging(request,env);
 if(decision.denied)return decision.denied;
 return authorizedRequest(request,env,decision.principal!);
}
