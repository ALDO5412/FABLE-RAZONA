/** Internal synthetic source cursor. History is held only in MEMORY_V2 revisions. */
import {normalizePdfObservationChunk,PDF_OBSERVATION_CHUNK_PAGES as WIDTH} from './paicp-observations.mjs';

const SHA=/^[a-f0-9]{64}$/u, ID=/^TEST-DRIVE-[A-Z0-9_-]{3,45}$/u, CASE=/^TEST-[A-Z0-9_-]{4,60}$/u;
const LANG=/^[a-z]{3}(?:\+[a-z]{3}){0,2}$/u;
const matches=(re,s)=>typeof s==='string'&&re.exec(s)?.[0]===s;
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const fields=(o,keys)=>o&&typeof o==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(o))&&
 Reflect.ownKeys(o).length===keys.length&&keys.every(k=>{
  const d=Object.getOwnPropertyDescriptor(o,k);return !!d?.enumerable&&Object.hasOwn(d,'value');
 });
const schema='FABLE_PAICP_SOURCE_SCAN_V1';
const fail=code=>{throw new SourceScanFault(code);};
export class SourceScanFault extends Error {}

export function scanSource(caseId,input) {
 if(!matches(CASE,caseId)||!fields(input,['provider','fileId','version','sha256','physicalPages','language','renderDpi'])||
    input.provider!=='GOOGLE_DRIVE'||!matches(ID,input.fileId)||!matches(/^[1-9][0-9]{0,29}$/u,input.version)||
    !matches(SHA,input.sha256)||!int(input.physicalPages,1,100000)||!matches(LANG,input.language)||input.renderDpi!==200)
  fail('PAICP_SCAN_SOURCE_INVALID');
 return {provider:input.provider,fileId:input.fileId,version:input.version,sha256:input.sha256,
  physicalPages:input.physicalPages,language:input.language,renderDpi:input.renderDpi};
}
export const encodeScanIdentity=(caseId,input)=>JSON.stringify([schema,caseId,scanSource(caseId,input)]);
export function startSourceScan(caseId,input) {
 return {schema,caseId,source:scanSource(caseId,input),processedPrefix:0,priorQualityFlags:0,
  windowStart:1,window:[]};
}
const terminal=p=>p.status!=='EXTRACTION_PENDING';
const quality=p=>p.status==='VISUAL_REVIEW_REQUIRED'||p.nativeTextWarning===true||
 (p.ocrLowConfidenceWords??0)>0||p.folioAmbiguous===true||p.printedFolioCandidate===null;
const authorityOf=s=>({sourceSha256:s.source.sha256,expectedPhysicalPages:s.source.physicalPages,
 language:s.source.language,renderDpi:s.source.renderDpi});

export function advanceSourceScan(state,input) {
 const {processedPrefix,source}=state;
 if(processedPrefix===source.physicalPages)fail('PAICP_SCAN_ALREADY_COMPLETE');
 const start=processedPrefix+1, end=Math.min(start+WIDTH-1,source.physicalPages);
 const incoming=normalizePdfObservationChunk(authorityOf(state),input);
 if(!incoming||incoming[0].ordinal<start||incoming.at(-1).ordinal>end)fail('PAICP_SCAN_CHUNK_MISMATCH');
 const byOrdinal=new Map(state.windowStart===start?state.window.map(p=>[p.ordinal,p]):[]);
 let changed=false;
 for(const p of incoming){
  const previous=byOrdinal.get(p.ordinal);
  if(previous&&terminal(previous)){
   if(JSON.stringify(previous)!==JSON.stringify(p))fail('PAICP_SCAN_RECORDED_PAGE_CONFLICT');
   continue;
  }
  if(previous?.renderSha256&&p.renderSha256!==previous.renderSha256)fail('PAICP_SCAN_RENDER_CHANGED');
  if(!previous||JSON.stringify(previous)!==JSON.stringify(p)){
   byOrdinal.set(p.ordinal,p);changed=true;
  }
 }
 if(!changed)fail('PAICP_SCAN_NO_PROGRESS');
 const window=[...byOrdinal.values()].sort((a,b)=>a.ordinal-b.ordinal);
 const complete=window.length===end-start+1&&window.every(terminal);
 return {...state,windowStart:start,window,
  processedPrefix:complete?end:processedPrefix,
  priorQualityFlags:state.priorQualityFlags+(complete?window.filter(quality).length:0)};
}

export function projectSourceScan(state) {
 const {source,processedPrefix}=state;
 const finished=processedPrefix===source.physicalPages;
 const start=processedPrefix+1,end=Math.min(start+WIDTH-1,source.physicalPages);
 const active=!finished&&state.windowStart===start?state.window:[];
 const byOrdinal=new Map(active.map(p=>[p.ordinal,p]));
 const pending=[],failed=[];
 for(let n=start;n<=end;n++){
  const p=byOrdinal.get(n);
  if(!p)pending.push(n);
  else if(!terminal(p))failed.push(n);
 }
 const captured=processedPrefix+active.filter(terminal).length;
 return {source,physicalPages:source.physicalPages,processedPages:captured,
  unprocessedPages:source.physicalPages-captured,pendingInWindow:pending,failedInWindow:failed,
  qualityFlags:state.priorQualityFlags+active.filter(p=>terminal(p)&&quality(p)).length,
  enumerationComplete:finished,documentCoverageVerified:false,readyForCases:false};
}

export function readStoredSourceScan(raw,caseId) {
 const r=JSON.parse(raw);
 if(!r||r.schema!==schema||r.caseId!==caseId)fail('PAICP_SCAN_RECORD_INVALID');
 const source=scanSource(caseId,r.source);
 if(!int(r.processedPrefix,0,source.physicalPages)||!int(r.priorQualityFlags,0,r.processedPrefix)||
    !int(r.windowStart,1,source.physicalPages)||!Array.isArray(r.window)||r.window.length>WIDTH)
  fail('PAICP_SCAN_RECORD_INVALID');
 return r;
}
