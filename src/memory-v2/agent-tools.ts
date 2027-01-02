import {planSynthetic} from './agent-planning.js';
export const READ_CAPABILITIES=Object.freeze(['DRIVE_READ','OFFICIAL_SOURCE_READ','GITHUB_READ'] as const);
type Capability=typeof READ_CAPABILITIES[number];
type RequestSpec=Readonly<{case_id:string;task_id:string;domain:string;principal_sub:string;capability:Capability;reference:string;nonce:string}>;
export type SyntheticReadHost=Readonly<{
 authorize:(request:RequestSpec)=>Promise<boolean>;
 read:(request:RequestSpec)=>Promise<unknown>;
 verify:(request:RequestSpec,result:unknown)=>Promise<boolean>;
}>;
export class AgentToolFault extends Error {}
// Internal test harness only. Host callbacks must not originate in request data.
// No production adapter, network endpoint, credential, or D06 permission is introduced.
export async function syntheticRead(task:unknown,principal:unknown,command:unknown,host:SyntheticReadHost){
 const plan=planSynthetic(task);
 if(typeof principal!=='string'||!/^TEST-PRINCIPAL-[A-Z0-9_-]{4,50}$/.test(principal))throw new AgentToolFault('INVALID_PRINCIPAL');
 if(!command||typeof command!=='object'||Array.isArray(command))throw new AgentToolFault('INVALID_COMMAND');
 const c=command as Record<string,unknown>;
 if(Object.keys(c).sort().join(',')!=='capability,reference'||!READ_CAPABILITIES.includes(c.capability as Capability)||typeof c.reference!=='string'||!/^TEST-REF-[A-Z0-9_-]{4,50}$/.test(c.reference))throw new AgentToolFault('INVALID_CAPABILITY_OR_REFERENCE');
 const req:RequestSpec=Object.freeze({case_id:plan.case_id,task_id:plan.task_id,domain:plan.domain,principal_sub:principal,capability:c.capability as Capability,reference:c.reference,nonce:crypto.randomUUID()});
 if(!host||typeof host.authorize!=='function'||typeof host.read!=='function'||typeof host.verify!=='function')throw new AgentToolFault('HOST_UNAVAILABLE');
 if(await host.authorize(req)!==true)throw new AgentToolFault('ACCESS_DENIED');
 const raw=await host.read(req);
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new AgentToolFault('INVALID_RESULT');
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).sort().join(',')!=='case_id,content,nonce,reference'||x.case_id!==req.case_id||x.nonce!==req.nonce||x.reference!==req.reference||typeof x.content!=='string'||x.content.length>16384)throw new AgentToolFault('INVALID_RESULT_SCOPE');
 const result=Object.freeze({case_id:req.case_id,nonce:req.nonce,reference:req.reference,content:x.content});
 if(await host.verify(req,result)!==true||await host.authorize(req)!==true)throw new AgentToolFault('VERIFICATION_OR_ACCESS_DENIED');
 return Object.freeze({result,provenance:'SYNTHETIC_FIXTURE_ONLY' as const,execution_authorized:false as const,ready_for_cases:false as const});
}
