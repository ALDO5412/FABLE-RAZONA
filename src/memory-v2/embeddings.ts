import {MemoryFault,cosine} from './service.js';
export interface EmbeddingEnv { AI?: {run(model:string,input:{text:string[]}):Promise<unknown>} }
export const EMBEDDING_MODEL='bge-small-en-v1.5';
export async function embedSynthetic(env:EmbeddingEnv,text:string):Promise<number[]>{
 if(typeof text!=='string'||!/^synthetic:[a-zA-Z0-9 _.-]{1,100}$/.test(text))throw new MemoryFault('SYNTHETIC_ONLY',400);
 if(!env.AI)throw new MemoryFault('EMBEDDING_PROVIDER_UNAVAILABLE',503);
 let result:unknown;
 try{result=await env.AI.run('@cf/baai/bge-small-en-v1.5',{text:[text.slice(10)]});}catch{throw new MemoryFault('EMBEDDING_PROVIDER_UNAVAILABLE',503)}
 const vector=(result as {data?:number[][]})?.data?.[0];
 if(!Array.isArray(vector)||vector.length!==384||vector.some(x=>typeof x!=='number'))throw new MemoryFault('INVALID_PROVIDER_RESPONSE',503);
 cosine(vector,vector);return vector;
}
