export const PERMISSIONS = ["MEMORY_READ","MEMORY_WRITE","MEMORY_HISTORY","MEMORY_SEARCH","MEMORY_INFERENCE","LEGAL_VALIDATE"] as const;
export type Permission = typeof PERMISSIONS[number];
export interface Grant {case_id:string; permissions:Permission[]; issued_at:number; expires_at:number}
export interface LegalDecision {outcome:"PASS"|"FAIL"; envelope_sha256:string; output_sha256:string; sources_sha256:string}
export interface Authorization {memory_authorization:Grant; legal_decision?:LegalDecision}
export function verifiedAuthorization(result:any, now=Date.now()/1000):Authorization|null {
 const g=result?.memory_authorization;
 if(result?.status!=="PASS" || !g || Object.keys(g).sort().join(",")!=="case_id,expires_at,issued_at,permissions"
 || typeof g.case_id!=="string" || !/^TEST-[A-Z0-9_-]{4,60}$/.test(g.case_id)
 || !Array.isArray(g.permissions) || !g.permissions.length || g.permissions.some((p:Permission)=>!PERMISSIONS.includes(p))
 || new Set(g.permissions).size!==g.permissions.length || !Number.isFinite(g.issued_at) || !Number.isFinite(g.expires_at)
 || g.issued_at>now || g.expires_at<=now || g.expires_at>g.issued_at+60)return null;
 const legal=g.permissions.includes("LEGAL_VALIDATE"), d=result.legal_decision;
 if(legal){
  if(g.permissions.length!==1 || !d || Object.keys(d).sort().join(",")!=="envelope_sha256,outcome,output_sha256,sources_sha256"
   || !["PASS","FAIL"].includes(d.outcome) || !["envelope_sha256","output_sha256","sources_sha256"].every(k=>typeof d[k]==="string" && /^[a-f0-9]{64}$/.test(d[k])))return null;
  return {memory_authorization:g,legal_decision:d};
 }
 return d===undefined?{memory_authorization:g}:null;
}
export function permits(a:Authorization,caseId:unknown,permission:Permission,now=Date.now()/1000):boolean {
 const g=a.memory_authorization;
 return g.case_id===caseId && g.issued_at<=now && g.expires_at>now && g.permissions.includes(permission);
}
