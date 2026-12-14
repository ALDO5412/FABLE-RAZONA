import {forwardStagingMemory, STAGING_INGRESS_ORIGIN, type StagingGatewayEnv} from "./d06-staging-gateway.js";
// Opt-in local entrypoint. Existing FASE 0/1 sources and entrypoint configuration stay intact.
import {handleD07Drive, type DriveEnv} from "./d07-drive-gateway.js";
import previousWorker, {authorizePrincipal, type Env} from "./index.js";
import {mediate} from "./d06-mediation.js";
import {handleD07Memory, type D07Env} from "./d07-memory.js";
export default {
  async fetch(request:Request,env:Env&D07Env&DriveEnv&StagingGatewayEnv):Promise<Response> {
    const target=new URL(request.url);
    if(env.D06_STAGING_GATEWAY_ENABLED==="true" && target.origin===STAGING_INGRESS_ORIGIN && target.pathname==="/v2/memory") {
      return forwardStagingMemory(request,env);
    }
    if(target.pathname!=="/api/d07/memory")return previousWorker.fetch(request,env);
    const principal=await authorizePrincipal(request,env);
    if(!principal)return Response.json({ok:false,error:"UNAUTHORIZED"},{status:401,headers:{"cache-control":"no-store"}});
    const denied=await mediate(request,env,principal.sub);
    if(denied)return denied;
    if(env.D07_STORAGE_KIND==="GOOGLE_DRIVE")return handleD07Drive(request,env,principal.sub);
    if(env.D07_STORAGE_KIND && !["LOCAL_SYNTHETIC","CLOUDFLARE_DURABLE_OBJECT"].includes(env.D07_STORAGE_KIND))
      return Response.json({ok:false,error:"UNSUPPORTED_STORAGE_KIND"},{status:503,headers:{"cache-control":"no-store"}});
    // Compatibility path for explicitly existing v1 TEST deployments; never fallback on Drive errors.
    return handleD07Memory(request,env,principal.sub);
  }
};
