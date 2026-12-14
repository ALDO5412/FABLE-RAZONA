import {memoryScope} from '../d06-context.mjs';

export const STAGING_D06_CASE = 'TEST-D06-STAGING-CI';
const MACHINE_PREFIX = 'cf-access-machine:';
const MAX_BODY_BYTES = 32768;

/**
 * Receives claims only after signature/issuer/audience/expiry verification.
 * Human and machine subjects are distinct even if their identifiers overlap.
 */
export function accessPrincipal(claims, env) {
 if (Object.hasOwn(claims,'common_name')) {
  const id=env.ACCESS_STAGING_MACHINE_CLIENT_ID;
  if (env.MEMORY_V2_TEST_ONLY!=='true'||env.ACCESS_STAGING_MACHINE_ONLY!=='true'
   ||typeof id!=='string'||! /^[a-f0-9]{32}\.access$/.test(id)
   ||claims.type!=='app'||claims.sub!==''||Object.hasOwn(claims,'email')
   ||claims.common_name!==id) return null;
  return {kind:'machine',sub:MACHINE_PREFIX+id};
 }
 if (typeof claims.sub!=='string'||!claims.sub||claims.sub.startsWith(MACHINE_PREFIX)
  ||typeof claims.email!=='string'||typeof env.ACCESS_ALLOWED_EMAIL!=='string'
  ||claims.email.trim().toLowerCase()!==env.ACCESS_ALLOWED_EMAIL.toLowerCase()) return null;
 return {kind:'human',sub:claims.sub};
}

// The machine never reaches D06 for other cases or semantic operations.
// D06 grants, D1 ACL and revision controls still apply to this dedicated case.
export async function machineMayAccess(request) {
 try {
  if (request.method==='POST') {
   const reader=request.clone().body?.getReader();
   if(!reader)return false;
   let size=0;
   for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>MAX_BODY_BYTES){void reader.cancel().catch(()=>{});return false;}
   }
  }
  const scope=await memoryScope(request);
  return scope?.case_id===STAGING_D06_CASE
   &&scope.permissions.every(p=>['MEMORY_READ','MEMORY_WRITE','MEMORY_HISTORY','LEGAL_VALIDATE'].includes(p));
 }catch{return false}
}

