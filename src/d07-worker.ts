// Opt-in local entrypoint. Existing FASE 0/1 sources and entrypoint configuration stay intact.
import previousWorker, {authorizePrincipal, type Env} from "./index.js";
import {mediate} from "./d06-mediation.js";
import {handleD07Memory, type D07Env} from "./d07-memory.js";
export default {
  async fetch(request:Request,env:Env&D07Env):Promise<Response> {
    if(new URL(request.url).pathname!=="/api/d07/memory")return previousWorker.fetch(request,env);
    const principal=await authorizePrincipal(request,env);
    if(!principal)return Response.json({ok:false,error:"UNAUTHORIZED"},{status:401,headers:{"cache-control":"no-store"}});
    const denied=await mediate(request,env,principal.sub);
    if(denied)return denied;
    return handleD07Memory(request,env,principal.sub);
  }
};
