export const STAGING_INGRESS_ORIGIN = 'https://fable-razona-staging.aldofloresp.workers.dev';
const PATH = '/v2/memory';
const headers = {'cache-control':'no-store','x-content-type-options':'nosniff'};
const deny=(status:number,error:string)=>Response.json({ok:false,error},{status,headers});

export type StagingGatewayEnv = {
 D06_STAGING_GATEWAY_ENABLED?:string;
 MEMORY_V2_CANONICAL_TEST?:Pick<Fetcher,'fetch'>;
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
 filtered.delete('cf-authorization');
 // Edge authentication may attach a Cookie and Authorization header. Neither belongs
 // to the staged proof: only the signed Access assertion can authenticate at the
 // named entrypoint, and the issuer signs the cookie-free application request.
 filtered.delete('cookie');filtered.delete('authorization');
 try { return await env.MEMORY_V2_CANONICAL_TEST.fetch(new Request(request,{headers:filtered})); }
 catch { return deny(503,'STAGING_BINDING_UNAVAILABLE'); }
}
