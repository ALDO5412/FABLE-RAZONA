import {MemoryFault,cosine} from './service.js';
export interface EmbeddingEnv {
 AI?: {run(model:string,input:{text:string[]}):Promise<unknown>};
 // Host-owned test configuration; never selected by an HTTP caller.
 EMBEDDING_FIXTURE_ONLY?:string;
}
export const EMBEDDING_MODEL='bge-small-en-v1.5';
export type ProvenanceType='PROVIDER_OBSERVED'|'EXTERNAL_UNVERIFIED'|'SYNTHETIC_FIXTURE'|'LEGACY_UNATTESTED';
export interface EmbeddingProvenanceV1 {
 provenance_version:1;
 provenance_type:ProvenanceType;
 provider_id:string|null;
 model_id:string;
 model_version:string|null;
 input_sha256:string|null;
 vector_sha256:string;
 request_id:string|null;
 observed_at:string|null;
}
export interface EmbeddingObservation {
 model:string;
 vector:number[];
 provenance:EmbeddingProvenanceV1;
}
export function embeddingInput(text:string):string{
 if(typeof text!=='string'||!/^synthetic:[a-zA-Z0-9 _.-]{1,100}$/.test(text))throw new MemoryFault('SYNTHETIC_ONLY',400);
 return text.slice(10);
}
export function embeddingSource(env:EmbeddingEnv):'PROVIDER_OBSERVED'|'SYNTHETIC_FIXTURE'{
 if(env.EMBEDDING_FIXTURE_ONLY!==undefined&&env.EMBEDDING_FIXTURE_ONLY!=='true')throw new MemoryFault('EMBEDDING_PROVIDER_UNAVAILABLE',503);
 return env.EMBEDDING_FIXTURE_ONLY==='true'?'SYNTHETIC_FIXTURE':'PROVIDER_OBSERVED';
}
async function sha256(value:string):Promise<string>{
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
}
export async function observeEmbedding(env:EmbeddingEnv,text:string):Promise<EmbeddingObservation>{
 const input=embeddingInput(text),source=embeddingSource(env);
 if(!env.AI)throw new MemoryFault('EMBEDDING_PROVIDER_UNAVAILABLE',503);
 let result:unknown;
 try{result=await env.AI.run('@cf/baai/bge-small-en-v1.5',{text:[input]});}catch{throw new MemoryFault('EMBEDDING_PROVIDER_UNAVAILABLE',503)}
 const received=(result as {data?:number[][]})?.data?.[0];
 if(!Array.isArray(received)||received.length!==384||received.some(x=>typeof x!=='number'))throw new MemoryFault('INVALID_PROVIDER_RESPONSE',503);
 const vector=received.slice();
 try{cosine(vector,vector);}catch{throw new MemoryFault('INVALID_PROVIDER_RESPONSE',503);}
 // A host observation is not a provider signature or independent accreditation.
 return {model:EMBEDDING_MODEL,vector,provenance:{
  provenance_version:1,provenance_type:source,provider_id:source==='PROVIDER_OBSERVED'?'cloudflare-workers-ai':null,
  model_id:EMBEDDING_MODEL,model_version:null,input_sha256:await sha256(input),vector_sha256:await sha256(JSON.stringify(vector)),
  request_id:null,observed_at:new Date().toISOString()
 }};
}
export async function embedSynthetic(env:EmbeddingEnv,text:string):Promise<number[]>{
 return (await observeEmbedding(env,text)).vector;
}
