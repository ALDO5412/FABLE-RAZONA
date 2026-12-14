import {WorkerEntrypoint} from 'cloudflare:workers';
import worker from './worker.js';
import {handleInternalStaging,type StagingMemoryEnv} from './staging-ingress.js';

// Existing default handler and human Access audience stay unchanged.
export default worker;
export class StagingMemoryV2 extends WorkerEntrypoint<StagingMemoryEnv> {
 fetch(request: Request): Promise<Response> {
  return handleInternalStaging(request,this.env);
 }
}
