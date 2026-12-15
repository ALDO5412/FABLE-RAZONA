// Synthetic evidence matrix: structural checks only; never certifies legal truth.
export const FS_MATRIX_STATE='TEST-FS-EVIDENCE';
type Entry={fact_id:string;evidence_id:string;document_sha256:string;folio:number;direction:'SUPPORT'|'CONTRADICT';source:'SYNTHETIC_FIXTURE'};
type Matrix={schema:'FABLE_FS_MATRIX_V1';entries:Entry[]};
const id=(x:unknown,prefix:string)=>typeof x==='string'&&new RegExp('^TEST-'+prefix+'-[A-Z0-9-]{4,40}$').test(x);
const keys=(x:any,k:string)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===k;
export function parseMatrix(raw:string):Matrix{
 const x=JSON.parse(raw);
 if(!keys(x,'entries,schema')||x.schema!=='FABLE_FS_MATRIX_V1'||!Array.isArray(x.entries)||x.entries.length>100)throw Error('INVALID_FS_MATRIX');
 const seen=new Set<string>();
 const entries:Entry[]=x.entries.map((e:any)=>{
  if(!keys(e,'direction,document_sha256,evidence_id,fact_id,folio,source')||!id(e.fact_id,'FACT')||!id(e.evidence_id,'EVID')||
   typeof e.document_sha256!=='string'||! /^[a-f0-9]{64}$/.test(e.document_sha256)||!Number.isSafeInteger(e.folio)||e.folio<1||
   !['SUPPORT','CONTRADICT'].includes(e.direction)||e.source!=='SYNTHETIC_FIXTURE')throw Error('INVALID_FS_MATRIX');
  const key=JSON.stringify([e.fact_id,e.evidence_id]);if(seen.has(key))throw Error('DUPLICATE_FS_EVIDENCE');seen.add(key);
  return {fact_id:e.fact_id,evidence_id:e.evidence_id,document_sha256:e.document_sha256,folio:e.folio,direction:e.direction,source:e.source};
 });
 return {schema:'FABLE_FS_MATRIX_V1',entries};
}
export function canonicalMatrix(raw:string):string{return JSON.stringify(parseMatrix(raw));}
export function assessMatrix(raw:string){
 const groups=new Map<string,{support:number;contradict:number}>();
 for(const e of parseMatrix(raw).entries){const g=groups.get(e.fact_id)??{support:0,contradict:0};if(e.direction==='SUPPORT')g.support++;else g.contradict++;groups.set(e.fact_id,g);}
 return [...groups].map(([fact_id,g])=>({fact_id,...g,status:g.contradict&&g.support?'CONFLICT':g.support?'SUPPORT_ONLY':'CONTRADICTION_ONLY',verified:false}));
}
// No inference of guilt, legal sufficiency, authenticity or verified provenance from counts.
