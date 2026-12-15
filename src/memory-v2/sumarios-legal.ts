// Source discovery registry, not an approved article-level legal corpus.
// Identifiers checked against BCN on 2026-12-14; applicability remains unverified.
export const FS_SOURCE_REGISTRY=Object.freeze([
 {id:'EA',norma:236392,title:'DFL 29 de 2004 — Estatuto Administrativo',topics:['discipline','procedure','duties']},
 {id:'BASES',norma:191865,title:'DFL 1-19653 — Ley 18.575',topics:['probity','competence']},
 {id:'LBPA',norma:210676,title:'Ley 19.880',topics:['procedure','subsidiarity']},
 {id:'KARIN',norma:1200096,title:'Ley 21.643',topics:['harassment','violence','special-procedure']}
].map(x=>Object.freeze({...x,topics:Object.freeze(x.topics),url:'https://www.bcn.cl/leychile/navegar?idNorma='+x.norma,checked_on:'2026-12-14',status:'DISCOVERY_ONLY' as const})));
export function legalSourceReview(ids:unknown,asOf:unknown){
 if(!Array.isArray(ids)||!ids.length||ids.length>100||ids.some(x=>typeof x!=='string'||! /^[A-Z0-9_-]{1,64}$/.test(x))||new Set(ids).size!==ids.length||typeof asOf!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(asOf))throw Error('INVALID_FS_LEGAL_QUERY');
 const date=new Date(asOf+'T00:00:00Z');
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==asOf)throw Error('INVALID_FS_LEGAL_DATE');
 return {status:'ABSTAIN',as_of:asOf,sources:ids.map(id=>{
  const source=FS_SOURCE_REGISTRY.find(s=>s.id===id);
  return {id,url:source?.url??null,status:source?'ARTICLE_VERSION_UNVERIFIED':'UNKNOWN_AUTHORITY'};
 }),legal_authorities_verified:false,applicability_verified:false,ready_for_cases:false};
}
