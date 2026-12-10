import {encodeScanIdentity,startSourceScan,advanceSourceScan,projectSourceScan,readStoredSourceScan,SourceScanFault} from './paicp/paicp-source-scan.mjs';
import {ProbativeFault,validateProbativeGraph,graphImpact} from './paicp/paicp-probative-graph.mjs';
import {reconcileBillingLedger,type BillingEvidence} from './evidence-reconciliation.js';
import {DocumentIndexFault,validateOriginalDocumentIndex,planDocumentReconciliation} from './paicp/paicp-memory-doc.mjs';
import {MAX_CUSTODY_BLOCKS,CustodyFault,examineStoredPaicpBlock,restoreStoredPaicpBlocks} from './paicp/paicp-investigation-custody.mjs';
// FABLE Memory V2. Single canonical synthetic-only persistence service.
import {D06_POLICY_SHA256,D06_POLICY_VERSION,D06_VERIFIER_VERSION,type LegalDecision} from './mediation.js';
import {assessPaicp,ACCREDITATION} from './paicp/paicp-closure.mjs';
import {snapshotPaicpPacket,snapshotPaicpBlockOutputs,verifyPaicpBlockOutputs,paicpPacketBytes} from './paicp/paicp-binding.mjs';
import {advanceContinuity,createContinuity,resumeContinuity,ContinuityFault} from './paicp/paicp-continuity.mjs';
import {embeddingInput,embeddingSource,observeEmbedding,EMBEDDING_MODEL,type EmbeddingEnv,type EmbeddingProvenanceV1,type ProvenanceType} from './embeddings.js';
export interface Env { DB?: D1Database; RECEIPT_SECRET?:string; MEMORY_V2_TEST_ONLY?:string }
export interface Principal { sub:string }
export type MemoryKind='semantic'|'episodic'|'operational';
export function memoryKind(stateId:string):MemoryKind{
 if(stateId.startsWith('TEST-SEM-'))return 'semantic';
 if(stateId.startsWith('TEST-EPI-'))return 'episodic';
 return 'operational';
}
export type SaveCommand={case_id:string;state_id:string;operation_id:string;expected_revision:number;value:string};
export type Receipt={schema:2;case_id:string;state_id:string;operation_id:string;actor_sub:string;expected_revision:number;revision:number;payload_sha256:string;mac:string};
export class MemoryFault extends Error { constructor(public code:string,public status=409){super(code)} }
const enc=new TextEncoder();
const valid=(s:unknown,re:RegExp):s is string=>typeof s==='string'&&re.test(s);
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
const compare=(a:string,b:string)=>{if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0};
function configured(env:Env):D1Database{
 if(env.MEMORY_V2_TEST_ONLY!=='true')throw new MemoryFault('MEMORY_DISABLED',503);
 if(!env.DB||!env.RECEIPT_SECRET||enc.encode(env.RECEIPT_SECRET).length<32)throw new MemoryFault('MEMORY_UNCONFIGURED',503);
 return env.DB;
}
function scope(p:Principal,caseId:string,stateId:string){
 if(!p?.sub||p.sub.length>256||!valid(caseId,/^TEST-[A-Z0-9_-]{4,60}$/)||!valid(stateId,/^TEST-[A-Z0-9_-]{4,60}$/))
  throw new MemoryFault('INVALID_SCOPE',400);
}
async function grant(db:D1Database,p:Principal,caseId:string){
 const granted=await db.prepare("SELECT 1 AS yes FROM grants g JOIN cases c ON g.case_id=c.case_id WHERE g.case_id=? AND g.principal_sub=? AND c.status='synthetic'").bind(caseId,p.sub).first();
 if(!granted)throw new MemoryFault('ACCESS_DENIED',403);
}
function canonical(r:Omit<Receipt,'mac'>):string{
 return JSON.stringify([r.schema,r.case_id,r.state_id,r.operation_id,r.actor_sub,r.expected_revision,r.revision,r.payload_sha256]);
}
async function mac(secret:string,fields:Omit<Receipt,'mac'>):Promise<string>{
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(canonical(fields)))),x=>x.toString(16).padStart(2,'0')).join('');
}
async function verified(env:Env,r:Receipt){
 if(r.schema!==2||!valid(r.mac,/^[a-f0-9]{64}$/))throw new MemoryFault('RECEIPT_INVALID');
 const {mac:signature,...unsigned}=r;
 if(!compare(signature,await mac(env.RECEIPT_SECRET!,unsigned)))throw new MemoryFault('RECEIPT_INVALID');
}
function fromRow(row:{case_id:string;state_id:string;operation_id:string;principal_sub:string;expected_revision:number;revision:number;payload_sha256:string;receipt_mac:string}):Receipt{
 return {schema:2,case_id:row.case_id,state_id:row.state_id,operation_id:row.operation_id,actor_sub:row.principal_sub,expected_revision:row.expected_revision,revision:row.revision,payload_sha256:row.payload_sha256,mac:row.receipt_mac};
}

async function encryptionKey(env:Env){
 const root=await crypto.subtle.importKey('raw',enc.encode(env.RECEIPT_SECRET!), 'HKDF',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('FABLE-MEMORY-V2'),info:enc.encode('revision-encryption-v1')},root,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const hex=(b:Uint8Array)=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const unhex=(s:string)=>Uint8Array.from(s.match(/../g)??[],x=>parseInt(x,16));
async function seal(env:Env,payload:string,r:Receipt){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(canonical(r))},await encryptionKey(env),enc.encode(payload));
 return 'v1:'+hex(iv)+':'+hex(new Uint8Array(bytes));
}
async function openRevision(env:Env,payload:string,r:Receipt):Promise<string>{
 try{
  if(!/^v1:[a-f0-9]{24}:[a-f0-9]{32,}$/.test(payload))throw Error('FORMAT');
  const [,iv,data]=payload.split(':');
  const clear=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unhex(iv),additionalData:enc.encode(canonical(r))},await encryptionKey(env),unhex(data)));
  if(await digest(clear)!==r.payload_sha256)throw Error('HASH');
  return JSON.parse(clear);
 }catch{throw new MemoryFault('MEMORY_INTEGRITY_FAILED');}
}

type WriteIdentity=Omit<SaveCommand,'value'>;
type WriteResult={receipt:Receipt;replayed:boolean};
type MemoryRecord={value:string;receipt:Receipt;provenance_type?:ProvenanceType};
const EMBEDDING_PREFIX='synthetic:embedding:';
const MAX_EXTERNAL_VALUE=32768;
const MAX_VERSIONED_VALUE=MAX_EXTERNAL_VALUE+2048;

async function authorizeWrite(env:Env,p:Principal,cmd:WriteIdentity):Promise<D1Database>{
 const db=configured(env);scope(p,cmd.case_id,cmd.state_id);
 if(!valid(cmd.operation_id,/^TEST-OP-[A-Z0-9-]{5,60}$/)||!Number.isSafeInteger(cmd.expected_revision)||cmd.expected_revision<0||cmd.expected_revision>1000000)throw new MemoryFault('INVALID_COMMAND',400);
 await grant(db,p,cmd.case_id);
 return db;
}
async function findReplay(db:D1Database,env:Env,p:Principal,cmd:WriteIdentity,matches:(value:string)=>Promise<boolean>):Promise<WriteResult|null>{
 const already=await db.prepare('SELECT * FROM operations WHERE operation_id=?').bind(cmd.operation_id).first<any>();
 if(!already)return null;
 const receipt=fromRow(already);await verified(env,receipt);
 if(receipt.actor_sub!==p.sub||receipt.case_id!==cmd.case_id||receipt.state_id!==cmd.state_id||receipt.expected_revision!==cmd.expected_revision)throw new MemoryFault('OPERATION_CONFLICT');
 const stored=await openRevision(env,already.payload_json,receipt);
 if(!await matches(stored))throw new MemoryFault('OPERATION_CONFLICT');
 return {receipt,replayed:true};
}
// Generic writes cannot assert provider or fixture provenance. Preserve exact legacy replay.
export async function save(env:Env,p:Principal,cmd:SaveCommand):Promise<WriteResult>{
 const db=await authorizeWrite(env,p,cmd);
 if(cmd.state_id.startsWith('TEST-LEGAL-')||cmd.state_id.startsWith('TEST-PAICP-')||cmd.state_id.startsWith('TEST-FACTURAS-')||typeof cmd.value!=='string'||cmd.value.length>MAX_EXTERNAL_VALUE)throw new MemoryFault('INVALID_COMMAND',400);
 if(/^synthetic:[a-zA-Z0-9 _.-]{1,100}$/.test(cmd.value))return persist(db,env,p,cmd,async value=>value===cmd.value);
 if(memoryKind(cmd.state_id)!=='semantic')throw new MemoryFault('INVALID_COMMAND',400);
 const parsed=parseEmbedding(cmd.value);
 if(!parsed||parsed.provenance!==null)throw new MemoryFault('UNTRUSTED_PROVENANCE',400);
 const raw=cmd.value;
 const value=serializeEmbedding(parsed.model,parsed.vector,{
  provenance_version:1,provenance_type:'EXTERNAL_UNVERIFIED',provider_id:null,model_id:parsed.model,model_version:null,
  input_sha256:await digest(raw),vector_sha256:await digest(JSON.stringify(parsed.vector)),request_id:null,observed_at:null
 });
 return persist(db,env,p,{...cmd,value},async stored=>stored===raw||stored===value);
}
// Only this server-owned path may persist a host-observed provider/fixture result.
export async function saveProviderEmbedding(env:Env&EmbeddingEnv,p:Principal,cmd:WriteIdentity,text:string):Promise<WriteResult>{
 const db=await authorizeWrite(env,p,cmd);
 if(memoryKind(cmd.state_id)!=='semantic')throw new MemoryFault('INVALID_COMMAND',400);
 const inputHash=await digest(embeddingInput(text)),source=embeddingSource(env);
 const matches=async(value:string)=>{
  const parsed=await readEmbedding(value),prov=parsed?.provenance;
  return !!prov&&parsed?.model===EMBEDDING_MODEL&&prov.provenance_type===source&&prov.input_sha256===inputHash;
 };
 const replay=await findReplay(db,env,p,cmd,matches);
 if(replay)return replay;
 const observed=await observeEmbedding(env,text);
 const value=serializeEmbedding(observed.model,observed.vector,observed.provenance);
 // Recheck the case grant after the external call, before any write.
 await grant(db,p,cmd.case_id);
 return persist(db,env,p,{...cmd,value},matches);
}
// Internal-only legal transaction. A dedicated D06 decision, never a caller value, is stored.
const paicpLegalPrefix='TEST-LEGAL-PAICP-';
const paicpLegalId=(sha256:string)=>paicpLegalPrefix+sha256.slice(0,47).toUpperCase();
export async function persistLegalDecision(env:Env,p:Principal,cmd:WriteIdentity,decision:LegalDecision):Promise<WriteResult>{
 if(!cmd.state_id.startsWith('TEST-LEGAL-')||cmd.expected_revision!==0)throw new MemoryFault('INVALID_LEGAL_COMMAND',400);
 const db=await authorizeWrite(env,p,cmd);
 if(cmd.state_id.startsWith(paicpLegalPrefix)&&
    (!valid(decision.output_sha256,/^[a-f0-9]{64}$/u)||cmd.state_id!==paicpLegalId(decision.output_sha256)))
  throw new MemoryFault('PAICP_D06_RECEIPT_MISMATCH',400);
 const value=JSON.stringify({schema:'FABLE_LEGAL_DECISION_V1',...decision});
 return persist(db,env,p,{...cmd,value},async stored=>stored===value);
}
// Internal TEST-only PAICP checkpoint. No HTTP action or route is added; scope and CAS
// reuse MEMORY_V2. Payload is a bounded set of digests, never originals or case text.
type PaicpPlan = { action:'init'; manifest_sha256:string; block_sha256s:string[] };
type PaicpAdvance = { action:'advance'; manifest_sha256:string; block_sha256:string; result_sha256:string };
const paicpDocStateId = /^TEST-PAICP-DOC-[A-Z0-9_-]{3,45}$/u;
const paicpProbativeStateId = /^TEST-PAICP-GRAPH-[A-Z0-9_-]{3,45}$/u;
const paicpStateId = /^TEST-PAICP-(?!(?:DOC|GRAPH)-)[A-Z0-9_-]{1,53}$/u;
function unpackProbativeRevision(raw:string,caseId:string){
 try {
  const p=JSON.parse(raw);
  if(p?.schema!=='FABLE_PAICP_PROBATIVE_GRAPH_V1'||p?.delta?.independentlyValidated!==false||
     !Array.isArray(p.delta.requiresReview)||!Array.isArray(p.delta.retired))
   throw new MemoryFault('PAICP_GRAPH_INTEGRITY_FAILED');
  const graph=validateProbativeGraph(p.graph,caseId);
  return {graph,delta:p.delta};
 }catch(error){
  if(error instanceof ProbativeFault||error instanceof SyntaxError)throw new MemoryFault('PAICP_GRAPH_INTEGRITY_FAILED');
  throw error;
 }
}
export async function persistPaicpProbativeGraph(env:Env,p:Principal,cmd:WriteIdentity,input:unknown){
 if(!paicpProbativeStateId.test(cmd.state_id))throw new MemoryFault('PAICP_GRAPH_SCOPE',400);
 const candidate=snapshotPaicpPacket(input);
 const db=await authorizeWrite(env,p,cmd);
 const previous=cmd.expected_revision
  ?unpackProbativeRevision((await loadRevision(env,p,cmd.case_id,cmd.state_id,cmd.expected_revision)).value,cmd.case_id)
  :null;
 try {
  const report=graphImpact(previous?.graph??null,candidate,previous?.delta.requiresReview??[],previous?.delta.retired??[],cmd.case_id);
  const value=JSON.stringify({schema:'FABLE_PAICP_PROBATIVE_GRAPH_V1',...report});
  if(enc.encode(value).length>MAX_VERSIONED_VALUE)throw new MemoryFault('PAICP_GRAPH_LIMIT',400);
  return persist(db,env,p,{...cmd,value},async stored=>stored===value);
 }catch(error){
  if(error instanceof ProbativeFault)throw new MemoryFault(error.message,400);
  throw error;
 }
}
export async function recoverPaicpProbativeGraph(env:Env,p:Principal,caseId:string,stateId:string,revision?:number){
 if(!paicpProbativeStateId.test(stateId))throw new MemoryFault('PAICP_GRAPH_SCOPE',400);
 const {value,receipt}=revision===undefined?await load(env,p,caseId,stateId):await loadRevision(env,p,caseId,stateId,revision);
 return {...unpackProbativeRevision(value,caseId),receipt};
}
export async function persistPaicpDocumentIndex(env:Env,p:Principal,cmd:WriteIdentity,input:unknown){
 if(!paicpDocStateId.test(cmd.state_id))throw new MemoryFault('PAICP_DOC_SCOPE_INVALID',400);
 let indexed;
 try{indexed=validateOriginalDocumentIndex(input,{case_id:cmd.case_id,test_only:true});}
 catch(error){if(error instanceof DocumentIndexFault)throw new MemoryFault(error.code,400);throw error;}
 const db=await authorizeWrite(env,p,cmd);
 const value=JSON.stringify({schema:'FABLE_PAICP_DOC_INDEX_V1',index:indexed.value});
 return persist(db,env,p,{...cmd,value},async stored=>stored===value);
}
export async function recoverPaicpDocumentIndex(env:Env,p:Principal,caseId:string,stateId:string,revision?:number){
 if(!paicpDocStateId.test(stateId))throw new MemoryFault('PAICP_DOC_SCOPE_INVALID',400);
 const {value,receipt}=revision===undefined?await load(env,p,caseId,stateId):await loadRevision(env,p,caseId,stateId,revision);
 try{
  const stored=JSON.parse(value);
  if(stored?.schema!=='FABLE_PAICP_DOC_INDEX_V1')throw new MemoryFault('PAICP_DOC_INDEX_INTEGRITY_FAILED');
  const index=validateOriginalDocumentIndex(stored.index,{case_id:caseId,test_only:true});
  return {index,receipt};
 }catch(error){if(error instanceof DocumentIndexFault||error instanceof SyntaxError)
  throw new MemoryFault('PAICP_DOC_INDEX_INTEGRITY_FAILED');throw error;}
}
const scanState=/^TEST-PAICP-SCAN-[A-F0-9]{48}$/u;
export async function paicpSourceScanStateId(caseId:string,source:unknown){
 try{return 'TEST-PAICP-SCAN-'+(await digest(encodeScanIdentity(caseId,source))).slice(0,48).toUpperCase();}
 catch(error){if(error instanceof SourceScanFault)throw new MemoryFault(error.message,400);throw error;}
}
export async function startPaicpSourceScan(env:Env,p:Principal,cmd:WriteIdentity,source:unknown){
 const db=await authorizeWrite(env,p,cmd);
 if(cmd.expected_revision!==0||cmd.state_id!==await paicpSourceScanStateId(cmd.case_id,source))
  throw new MemoryFault('PAICP_SCAN_STATE_MISMATCH',400);
 const value=JSON.stringify(startSourceScan(cmd.case_id,source));
 return persist(db,env,p,{...cmd,value},async v=>v===value);
}
async function readPaicpSourceScan(env:Env,p:Principal,caseId:string,stateId:string,revision?:number){
 if(!scanState.test(stateId))throw new MemoryFault('PAICP_SCAN_STATE_MISMATCH',400);
 const {value,receipt}=revision===undefined?await load(env,p,caseId,stateId):await loadRevision(env,p,caseId,stateId,revision);
 try{
  const record=readStoredSourceScan(value,caseId);
  if(stateId!==await paicpSourceScanStateId(caseId,record.source))throw new Error('PAICP_SCAN_STATE_MISMATCH');
  return {record,receipt};
 }catch{throw new MemoryFault('PAICP_SCAN_RECORD_INVALID');}
}
export async function advancePaicpSourceScan(env:Env,p:Principal,cmd:WriteIdentity,observations:unknown){
 const db=await authorizeWrite(env,p,cmd);
 const {record}=await readPaicpSourceScan(env,p,cmd.case_id,cmd.state_id,cmd.expected_revision);
 let value;
 try{value=JSON.stringify(advanceSourceScan(record,observations));}
 catch(error){if(error instanceof SourceScanFault)throw new MemoryFault(error.message,400);throw error;}
 return persist(db,env,p,{...cmd,value},async v=>v===value);
}
export async function recoverPaicpSourceScan(env:Env,p:Principal,caseId:string,stateId:string,revision?:number){
 const {record,receipt}=await readPaicpSourceScan(env,p,caseId,stateId,revision);
 return {receipt,progress:projectSourceScan(record),lastWindow:record.window};
}
type StoredPaicpBlock={output:string;coverage:unknown};
export async function comparePaicpDocumentIndexRevisions(env:Env,p:Principal,caseId:string,stateId:string,priorRevision:number,nextRevision:number){
 if(!Number.isSafeInteger(priorRevision)||!Number.isSafeInteger(nextRevision)||priorRevision<1||nextRevision<=priorRevision)
  throw new MemoryFault('INVALID_REVISION',400);
 const prior=await recoverPaicpDocumentIndex(env,p,caseId,stateId,priorRevision);
 const next=await recoverPaicpDocumentIndex(env,p,caseId,stateId,nextRevision);
 return {priorReceipt:prior.receipt,nextReceipt:next.receipt,
  reconciliation:planDocumentReconciliation(prior.index.value,next.index.value,{case_id:caseId,test_only:true})};
}
export async function checkpointPaicp(env:Env,p:Principal,cmd:WriteIdentity,input:PaicpPlan|PaicpAdvance):Promise<WriteResult>{
 return checkpointPaicpCore(env,p,cmd,input,null);
}
export async function persistPaicpInvestigationBlock(env:Env,p:Principal,cmd:WriteIdentity,input:{manifest_sha256:string;block_sha256:string;output:string;coverage:unknown}){
 // Snapshot before the first await (caller must supply only a closed JSON DTO).
 const snapshot=snapshotPaicpPacket(input);
 if(!snapshot||Object.keys(snapshot).sort().join(',')!=='block_sha256,coverage,manifest_sha256,output')
  throw new MemoryFault('PAICP_CUSTODY_RECORD_INVALID',400);
 return checkpointPaicpCore(env,p,cmd,{action:'advance',manifest_sha256:snapshot.manifest_sha256,
  block_sha256:snapshot.block_sha256,result_sha256:''},{output:snapshot.output,coverage:snapshot.coverage});
}
async function checkpointPaicpCore(env:Env,p:Principal,cmd:WriteIdentity,input:PaicpPlan|PaicpAdvance,storedBlock:StoredPaicpBlock|null):Promise<WriteResult>{
 const db=await authorizeWrite(env,p,cmd);
 if(!paicpStateId.test(cmd.state_id))throw new MemoryFault('INVALID_PAICP_SCOPE',400);
 if(!input||typeof input!=='object')throw new MemoryFault('INVALID_PAICP_COMMAND',400);
 const common={case_id:cmd.case_id,manifest_sha256:input.manifest_sha256,test_only:true};
 let state;
 try{
  if(input.action==='init'&&cmd.expected_revision===0&&Object.keys(input).sort().join(',')==='action,block_sha256s,manifest_sha256'){
   state=createContinuity({...common,block_sha256s:input.block_sha256s});
  }else if(input.action==='advance'&&cmd.expected_revision>0&&Object.keys(input).sort().join(',')==='action,block_sha256,manifest_sha256,result_sha256'){
   const prior=await loadRevision(env,p,cmd.case_id,cmd.state_id,cmd.expected_revision);
   const packet=JSON.parse(prior.value);
   if(packet?.schema!=='FABLE_PAICP_CHECKPOINT_V1'||packet.progress?.revision!==cmd.expected_revision-1)
    throw new MemoryFault('PAICP_CHECKPOINT_INTEGRITY_FAILED');
   if(!storedBlock&&packet.storedBlock)throw new MemoryFault('PAICP_CUSTODY_DOWNGRADE_DENIED');
   let resultSha256=input.result_sha256;
   if(storedBlock){
    const revision=cmd.expected_revision-1;
    const progress=resumeContinuity(packet.progress,common);
    if(progress.total_count>MAX_CUSTODY_BLOCKS)throw new MemoryFault('PAICP_CUSTODY_PLAN_LIMIT');
    if(revision>0&&!packet.storedBlock)throw new MemoryFault('PAICP_CUSTODY_PREFIX_MISSING');
    const v=await examineStoredPaicpBlock(storedBlock,{caseId:cmd.case_id,stateId:cmd.state_id,
     manifestSha256:input.manifest_sha256,blockSha256:input.block_sha256,last:progress.total_count===revision+1});
    resultSha256=v.resultSha256;
   }
   state=advanceContinuity(packet.progress,{...common,operation_id:cmd.operation_id,
     expected_revision:cmd.expected_revision-1,block_sha256:input.block_sha256,
     result_sha256:resultSha256}).state;
  }else throw new MemoryFault('INVALID_PAICP_COMMAND',400);
 }catch(error){
  if(error instanceof ContinuityFault)throw new MemoryFault(error.code);
  if(error instanceof CustodyFault)throw new MemoryFault(error.message);
  if(error instanceof SyntaxError)throw new MemoryFault('PAICP_CHECKPOINT_INTEGRITY_FAILED');
  throw error;
 }
 const value=JSON.stringify({schema:'FABLE_PAICP_CHECKPOINT_V1',progress:state,...(storedBlock?{storedBlock}:{})});
 if(storedBlock&&enc.encode(value).length>MAX_VERSIONED_VALUE)throw new MemoryFault('PAICP_CUSTODY_RECORD_LIMIT',400);
 return persist(db,env,p,{...cmd,value},async stored=>stored===value);
}
async function readPaicpCheckpoint(env:Env,p:Principal,caseId:string,stateId:string,manifestSha256:string){
 if(!paicpStateId.test(stateId))throw new MemoryFault('INVALID_PAICP_SCOPE',400);
 const {value,receipt}=await load(env,p,caseId,stateId);
 try {
  const packet=JSON.parse(value);
  if(packet?.schema!=='FABLE_PAICP_CHECKPOINT_V1'||packet.progress?.revision!==receipt.revision-1)
   throw new MemoryFault('PAICP_CHECKPOINT_INTEGRITY_FAILED');
  const progress=resumeContinuity(packet.progress,{case_id:caseId,manifest_sha256:manifestSha256,test_only:true});
  return {progress,receipt,checkpoint:packet.progress};
 }catch(error){
  if(error instanceof ContinuityFault)throw new MemoryFault(error.code);
  if(error instanceof SyntaxError)throw new MemoryFault('PAICP_CHECKPOINT_INTEGRITY_FAILED');
  throw error;
 }
}
export async function resumePaicp(env:Env,p:Principal,caseId:string,stateId:string,manifestSha256:string){
 const {progress,receipt}=await readPaicpCheckpoint(env,p,caseId,stateId,manifestSha256);
 return {progress,receipt};
}
export async function resumePaicpInvestigation(env:Env,p:Principal,caseId:string,stateId:string,manifestSha256:string){
 const {progress,receipt,checkpoint}=await readPaicpCheckpoint(env,p,caseId,stateId,manifestSha256);
 if(progress.total_count>MAX_CUSTODY_BLOCKS)throw new MemoryFault('PAICP_CUSTODY_PLAN_LIMIT');
 const records=[];
 for(let i=0;i<checkpoint.completed.length;i++){
  const pinned=await loadRevision(env,p,caseId,stateId,i+2);
  const row=JSON.parse(pinned.value);
  if(row?.schema!=='FABLE_PAICP_CHECKPOINT_V1'||row.progress?.revision!==i+1||
     !row.storedBlock||pinned.receipt.operation_id!==checkpoint.completed[i].operation_id)
   throw new MemoryFault('PAICP_CUSTODY_RECORD_MISSING');
  records.push(row.storedBlock);
 }
 try{
  const restored=await restoreStoredPaicpBlocks(records,checkpoint,stateId);
  const review=restored.complete?assessPaicp(restored.packet,{case_id:caseId,
    manifest_sha256:manifestSha256,status:progress.status}):null;
  return {...restored,progress,receipt,review};
 }catch(error){
  if(error instanceof CustodyFault)throw new MemoryFault(error.message);
  throw error;
 }
}
// Internal handoff: recover a single authenticated revision and an independently issued legal decision.
type PaicpReviewRef={caseId:string;stateId:string;manifestSha256:string;revision:number};
export async function recoverPaicpSession(env:Env,p:Principal,ref:PaicpReviewRef){
 const x=await resumePaicpInvestigation(env,p,ref.caseId,ref.stateId,ref.manifestSha256);
 if(x.receipt.revision!==ref.revision)throw new MemoryFault('PAICP_SESSION_REVISION_CHANGED');
 // No candidate or external decision can close a coverage or contradiction gap.
 if(!x.complete||x.review?.state!=='VALIDATION_PENDING'||!('gaps' in x.review)||!Array.isArray(x.review.gaps)||x.review.gaps.length!==0)
  return {checkpoint:x.receipt,packet:x.packet,review:x.review,decision:null,decisionStatus:'NOT_ELIGIBLE',
   paicpIndependentlyVerified:false,definitive:false,readyForCases:false};
 const packetSha256=await digest(paicpPacketBytes(x.packet));
 // All literal fields are ASCII; the commitment is over identical UTF-8 string bytes in Node and D06.
 // This output binds the legal decision to custody. It does not replace evidence/citation validation.
 const output={paicp_binding:[
  'FABLE-PAICP-REVIEW-HANDOFF/1',ref.caseId,ref.stateId,String(ref.revision),ref.manifestSha256,
  x.receipt.payload_sha256,packetSha256,
 ]};
 const outputSha256=await digest(JSON.stringify(output));
 const decisionStateId=paicpLegalId(outputSha256);
 const target={output,outputSha256,decisionStateId};
 let stored:MemoryRecord;
 try{stored=await load(env,p,ref.caseId,decisionStateId);}
 catch(error){
  if(!(error instanceof MemoryFault)||error.code!=='NOT_FOUND')throw error;
  return {checkpoint:x.receipt,packet:x.packet,review:x.review,target,decision:null,
   decisionStatus:'D06_RECEIPT_PENDING',paicpIndependentlyVerified:false,definitive:false,readyForCases:false};
 }
 let candidate;
 try{candidate=JSON.parse(stored.value);}
 catch{throw new MemoryFault('PAICP_D06_RECEIPT_INVALID');}
 const keys=['schema','outcome','envelope_sha256','output_sha256','sources_sha256','request_sha256',
  'policy_sha256','policy_version','verifier_version'].sort().join(',');
 if(!candidate||Object.keys(candidate).sort().join(',')!==keys||candidate.schema!=='FABLE_LEGAL_DECISION_V1'||
    candidate.output_sha256!==outputSha256||!['PASS','FAIL'].includes(candidate.outcome)||
    !['envelope_sha256','sources_sha256','request_sha256'].every(k=>valid(candidate[k],/^[a-f0-9]{64}$/))||
    candidate.policy_sha256!==D06_POLICY_SHA256||candidate.policy_version!==D06_POLICY_VERSION||
    candidate.verifier_version!==D06_VERIFIER_VERSION||stored.receipt.revision!==1)
  throw new MemoryFault('PAICP_D06_RECEIPT_MISMATCH');
 // Detect a changed checkpoint or revoked grant across the two reads.
 const {receipt:current}=await load(env,p,ref.caseId,ref.stateId);
 if(current.mac!==x.receipt.mac)throw new MemoryFault('PAICP_SESSION_REVISION_CHANGED');
 return {checkpoint:x.receipt,packet:x.packet,review:x.review,target,
  decision:{outcome:candidate.outcome,receipt:stored.receipt},
  decisionStatus:candidate.outcome==='PASS'?'D06_LEGAL_RECEIPT_LINKED':'D06_LEGAL_REJECTED',
  paicpIndependentlyVerified:false,definitive:false,readyForCases:false};
}

// Material for the private D06 supervisor. No network route or authorization from a request body.
export async function preparePaicpContentForVerifier(env:Env,p:Principal,ref:PaicpReviewRef){
 const x=await recoverPaicpSession(env,p,ref);
 if(x.decisionStatus==='NOT_ELIGIBLE'||x.decisionStatus==='D06_LEGAL_REJECTED'||!x.target)
  throw new MemoryFault('PAICP_CONTENT_REVIEW_NOT_ELIGIBLE');
 const request={caseId:ref.caseId,manifestSha256:ref.manifestSha256,packet:x.packet};
 const raw=JSON.stringify(request);
 if(enc.encode(raw).length>524288)throw new MemoryFault('PAICP_D06_CONTENT_LIMIT');
 return {request,checkpoint:x.checkpoint,target:x.target,independentlyVerified:false as const};
}

export async function reviewPaicpStructure(env:Env,p:Principal,caseId:string,stateId:string,manifestSha256:string,packet:unknown,blockOutputs?:readonly string[]){
 const snapshot=snapshotPaicpPacket(packet);
 const outputs=snapshotPaicpBlockOutputs(blockOutputs);
 const {progress,receipt,checkpoint}=await readPaicpCheckpoint(env,p,caseId,stateId,manifestSha256);
 if(progress.status==='BLOCKS_COMPLETE'){
  const code=await verifyPaicpBlockOutputs(snapshot,outputs,checkpoint,stateId);
  if(code)return {receipt,result:{state:'VALIDATION_FAILED',code,definitive:false,details:{},accreditation:ACCREDITATION,gaps:[]}};
 }
 const result=assessPaicp(snapshot,{case_id:caseId,manifest_sha256:manifestSha256,status:progress.status});
 return {result,receipt};
}
const facturasStateId=/^TEST-FACTURAS-[A-Z0-9_-]{3,45}$/;
export async function persistFacturasReconciliation(env:Env,p:Principal,cmd:WriteIdentity,invoiceId:string,evidence:readonly BillingEvidence[]){
 if(!facturasStateId.test(cmd.state_id))throw new MemoryFault('INVALID_FACTURAS_SCOPE',400);
 // Clone and validate only the closed structural accounting fields before taking the CAS.
 const snapshot=snapshotPaicpPacket(evidence);
 if(!Array.isArray(snapshot)||snapshot.some(row=>!row||Object.keys(row).some(k=>
  !['id','kind','link','state','amount','revision','caseId','sourceSha256','pageSha256','foja','accountingRecordId','sourceClass'].includes(k))))
  throw new MemoryFault('INVALID_FACTURAS_EVIDENCE',400);
 const db=await authorizeWrite(env,p,cmd);
 const report=reconcileBillingLedger(cmd.case_id,snapshot,invoiceId);
 const value=JSON.stringify({schema:'FABLE_FACTURAS_RECONCILIATION_V1',invoiceId,evidence:snapshot,report});
 if(enc.encode(value).length>MAX_VERSIONED_VALUE)throw new MemoryFault('FACTURAS_RECORD_LIMIT',400);
 return persist(db,env,p,{...cmd,value},async stored=>stored===value);
}
export async function recoverFacturasReconciliation(env:Env,p:Principal,caseId:string,stateId:string,revision?:number){
 if(!facturasStateId.test(stateId))throw new MemoryFault('INVALID_FACTURAS_SCOPE',400);
 const {value,receipt}=revision===undefined?await load(env,p,caseId,stateId):await loadRevision(env,p,caseId,stateId,revision);
 try{
  const x=JSON.parse(value);
  if(x?.schema!=='FABLE_FACTURAS_RECONCILIATION_V1')throw Error();
  const report=reconcileBillingLedger(caseId,x.evidence,x.invoiceId);
  if(JSON.stringify(report)!==JSON.stringify(x.report))throw Error();
  return {report,receipt};
 }catch{throw new MemoryFault('FACTURAS_RECONCILIATION_INTEGRITY_FAILED');}
}
async function persist(db:D1Database,env:Env,p:Principal,cmd:SaveCommand,matches:(value:string)=>Promise<boolean>):Promise<WriteResult>{
 if(cmd.value.length>MAX_VERSIONED_VALUE)throw new MemoryFault('INVALID_COMMAND',400);
 const payload=JSON.stringify(cmd.value),hash=await digest(payload);
 const replay=await findReplay(db,env,p,cmd,matches);
 if(replay)return replay;
 const next=cmd.expected_revision+1;
 const unsigned:Omit<Receipt,'mac'>={schema:2,case_id:cmd.case_id,state_id:cmd.state_id,operation_id:cmd.operation_id,actor_sub:p.sub,expected_revision:cmd.expected_revision,revision:next,payload_sha256:hash};
 const receipt={...unsigned,mac:await mac(env.RECEIPT_SECRET!,unsigned)};
 const encrypted=await seal(env,payload,receipt);
 // D1 batch transaction: an unsuccessful insert cannot commit a receipt without its head and audit.
 const change=cmd.expected_revision===0
  ? db.prepare('INSERT OR IGNORE INTO heads(case_id,state_id,revision,payload_json,payload_sha256,operation_id,receipt_mac) VALUES(?,?,1,?,?,?,?)').bind(cmd.case_id,cmd.state_id,encrypted,hash,cmd.operation_id,receipt.mac)
  : db.prepare('UPDATE heads SET revision=?,payload_json=?,payload_sha256=?,operation_id=?,receipt_mac=? WHERE case_id=? AND state_id=? AND revision=?').bind(next,encrypted,hash,cmd.operation_id,receipt.mac,cmd.case_id,cmd.state_id,cmd.expected_revision);
 // A conflict produces 0 changes, so dependent statements do not write. 
 const result=await db.batch([
  change,
  db.prepare('INSERT INTO operations(operation_id,case_id,state_id,principal_sub,expected_revision,revision,payload_json,payload_sha256,receipt_mac) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1')
   .bind(cmd.operation_id,cmd.case_id,cmd.state_id,p.sub,cmd.expected_revision,next,encrypted,hash,receipt.mac),
  db.prepare("INSERT INTO audit(audit_id,operation_id,case_id,principal_sub,action,outcome,metadata_json) SELECT ?,?,?,?,'WRITE','OK',? WHERE changes()=1")
   .bind(crypto.randomUUID(),cmd.operation_id,cmd.case_id,p.sub,JSON.stringify({state_id:cmd.state_id,version:next,legacy_action:next===1?'SYNTHETIC_STATE_INSERT':'SYNTHETIC_STATE_UPDATE'}))
 ]);
 if(result.length!==3||result.some(r=>!r.success||r.meta.changes!==1))throw new MemoryFault('REVISION_CONFLICT');
 const row=await db.prepare('SELECT revision,payload_json,payload_sha256,receipt_mac FROM heads WHERE case_id=? AND state_id=?').bind(cmd.case_id,cmd.state_id).first<any>();
 const op=await db.prepare('SELECT * FROM operations WHERE operation_id=?').bind(cmd.operation_id).first<any>();
 if(!row||!op||row.revision<next)throw new MemoryFault('READBACK_FAILED',503);
 const persisted=fromRow(op);await verified(env,persisted);
 if(canonical(persisted)!==canonical(receipt)||persisted.mac!==receipt.mac)throw new MemoryFault('READBACK_FAILED',503);
 // A later committed revision is legitimate; verify the immutable operation instead of requiring the head to remain unchanged.
 if(await openRevision(env,op.payload_json,persisted)!==cmd.value)throw new MemoryFault('READBACK_FAILED',503);
 if(row.revision===next&&(row.payload_json!==encrypted||row.payload_sha256!==hash||row.receipt_mac!==receipt.mac))throw new MemoryFault('READBACK_FAILED',503);
 return {receipt,replayed:false};
}
export async function load(env:Env,p:Principal,caseId:string,stateId:string):Promise<MemoryRecord>{
 const db=configured(env);scope(p,caseId,stateId);await grant(db,p,caseId);
 const row=await db.prepare('SELECT * FROM heads WHERE case_id=? AND state_id=?').bind(caseId,stateId).first<any>();
 if(!row)throw new MemoryFault('NOT_FOUND',404);
 const op=await db.prepare('SELECT * FROM operations WHERE operation_id=? AND case_id=? AND state_id=?').bind(row.operation_id,caseId,stateId).first<any>();
 if(!op)throw new MemoryFault('RECEIPT_MISSING');
 const receipt=fromRow(op);await verified(env,receipt);
 if(row.revision!==receipt.revision||row.payload_sha256!==receipt.payload_sha256||row.receipt_mac!==receipt.mac||row.payload_json!==op.payload_json)throw new MemoryFault('MEMORY_INTEGRITY_FAILED');
 const value=await openRevision(env,row.payload_json,receipt);
 const provenance=await provenanceOf(value);
 const logged=await db.prepare("INSERT INTO audit(audit_id,operation_id,case_id,principal_sub,action,outcome) VALUES(?,?,?,?,'READ','OK')")
  .bind(crypto.randomUUID(),row.operation_id,caseId,p.sub).run();
 if(!logged.success||logged.meta.changes!==1)throw new MemoryFault('AUDIT_FAILED',503);
 return {value,receipt,...provenance};
}

export async function loadRevision(env:Env,p:Principal,caseId:string,stateId:string,revision:number):Promise<MemoryRecord>{
 const db=configured(env);scope(p,caseId,stateId);await grant(db,p,caseId);
 if(!Number.isSafeInteger(revision)||revision<1)throw new MemoryFault('INVALID_REVISION',400);
 const op=await db.prepare('SELECT * FROM operations WHERE case_id=? AND state_id=? AND revision=?').bind(caseId,stateId,revision).first<any>();
 if(!op)throw new MemoryFault('NOT_FOUND',404);
 const receipt=fromRow(op);await verified(env,receipt);
 const value=await openRevision(env,op.payload_json,receipt);
 const provenance=await provenanceOf(value);
 const logged=await db.prepare("INSERT INTO audit(audit_id,operation_id,case_id,principal_sub,action,outcome) VALUES(?,?,?,?,'READ','OK')").bind(crypto.randomUUID(),receipt.operation_id,caseId,p.sub).run();
 if(!logged.success||logged.meta.changes!==1)throw new MemoryFault('AUDIT_FAILED',503);
 return {value,receipt,...provenance};
}

export async function recoverContext(env:Env,p:Principal,caseId:string):Promise<(MemoryRecord&{kind:MemoryKind})[]>{
 const db=configured(env);scope(p,caseId,'TEST-CONTEXT');await grant(db,p,caseId);
 const rows=await db.prepare('SELECT state_id,revision FROM heads WHERE case_id=? ORDER BY state_id LIMIT 101').bind(caseId).all<{state_id:string;revision:number}>();
 if(!rows.success||rows.results.length>100)throw new MemoryFault('CONTEXT_LIMIT',503);
 const result:(MemoryRecord&{kind:MemoryKind})[]=[];
 for(const row of rows.results){
  const record=await loadRevision(env,p,caseId,row.state_id,row.revision);
  result.push({kind:memoryKind(row.state_id),...record});
 }
 return result;
}

/** Exact cosine retrieval over encrypted canonical semantic records. No secondary vector store. */
export function cosine(a:number[],b:number[]):number{
 if(a.length!==b.length||a.length<2||a.length>1024||[...a,...b].some(x=>!Number.isFinite(x)||Math.abs(x)>1e6))throw new MemoryFault('INVALID_EMBEDDING',400);
 const aa=Math.hypot(...a),bb=Math.hypot(...b);
 if(!aa||!bb)throw new MemoryFault('INVALID_EMBEDDING',400);
 return a.reduce((sum,x,i)=>sum+(x/aa)*(b[i]/bb),0);
}
export async function searchSemantic(env:Env,p:Principal,caseId:string,query:number[],model:string,limit=10,requiredProvenance?:ProvenanceType){
 const db=configured(env);scope(p,caseId,'TEST-CONTEXT');await grant(db,p,caseId);
 cosine(query,query);
 if(!/^[a-zA-Z0-9.-]{1,40}$/.test(model)||!Number.isSafeInteger(limit)||limit<1||limit>100)throw new MemoryFault('INVALID_QUERY',400);
 const rows=await db.prepare("SELECT state_id,revision FROM heads WHERE case_id=? AND state_id GLOB 'TEST-SEM-*' ORDER BY state_id LIMIT 101").bind(caseId).all<{state_id:string;revision:number}>();
 if(!rows.success||rows.results.length>100)throw new MemoryFault('CONTEXT_LIMIT',503);
 const results=[];
 for(const row of rows.results){
  const record=await loadRevision(env,p,caseId,row.state_id,row.revision);
  const parsed=parseEmbedding(record.value);
  if(parsed&&parsed.model===model&&parsed.vector.length===query.length&&(!requiredProvenance||record.provenance_type===requiredProvenance))results.push({...record,score:cosine(query,parsed.vector)});
 }
 return results.sort((a,b)=>b.score-a.score||a.receipt.state_id.localeCompare(b.receipt.state_id)).slice(0,limit);
}
type ParsedEmbedding={model:string;vector:number[];provenance:EmbeddingProvenanceV1|null};
function exactKeys(value:any,keys:string):boolean{
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join(',')===keys;
}
function validVector(model:unknown,vector:unknown):vector is number[]{
 return typeof model==='string'&&/^[a-zA-Z0-9.-]{1,40}$/.test(model)&&Array.isArray(vector)&&vector.every(v=>typeof v==='number');
}
function serializeEmbedding(model:string,vector:number[],p:EmbeddingProvenanceV1):string{
 // No top-level model/vector: a pre-P0 writer could never have accepted this envelope.
 // Fixed field order; canonical receipt and encryption remain byte-for-byte unchanged.
 return EMBEDDING_PREFIX+JSON.stringify({payload_version:1,kind:'semantic_embedding',embedding:{model,vector},provenance:{
  provenance_version:p.provenance_version,provenance_type:p.provenance_type,provider_id:p.provider_id,model_id:p.model_id,
  model_version:p.model_version,input_sha256:p.input_sha256,vector_sha256:p.vector_sha256,request_id:p.request_id,observed_at:p.observed_at
 }});
}
function parseEmbedding(value:string):ParsedEmbedding|null{
 if(!value.startsWith(EMBEDDING_PREFIX))return null;
 try{
  const x=JSON.parse(value.slice(EMBEDDING_PREFIX.length));
  // Old writers accepted arbitrary extra keys. Never trust a historical claim.
  if(x&&validVector(x.model,x.vector)){
   cosine(x.vector,x.vector);
   return {model:x.model,vector:x.vector,provenance:null};
  }
  if(!exactKeys(x,'embedding,kind,payload_version,provenance')||x.payload_version!==1||x.kind!=='semantic_embedding'
   ||!exactKeys(x.embedding,'model,vector')||!validVector(x.embedding.model,x.embedding.vector))throw Error('FORMAT');
  const {model,vector}=x.embedding;cosine(vector,vector);
  const p=x.provenance;
  if(!exactKeys(p,'input_sha256,model_id,model_version,observed_at,provenance_type,provenance_version,provider_id,request_id,vector_sha256')
   ||p.provenance_version!==1||p.model_id!==model||p.model_version!==null||p.request_id!==null
   ||!valid(p.input_sha256,/^[a-f0-9]{64}$/)||!valid(p.vector_sha256,/^[a-f0-9]{64}$/))throw Error('PROVENANCE');
  if(p.provenance_type==='EXTERNAL_UNVERIFIED'){
   if(p.provider_id!==null||p.observed_at!==null)throw Error('PROVENANCE');
  }else if(p.provenance_type==='PROVIDER_OBSERVED'||p.provenance_type==='SYNTHETIC_FIXTURE'){
   if(model!==EMBEDDING_MODEL||vector.length!==384||p.provider_id!==(p.provenance_type==='PROVIDER_OBSERVED'?'cloudflare-workers-ai':null)
    ||typeof p.observed_at!=='string'||new Date(p.observed_at).toISOString()!==p.observed_at)throw Error('PROVENANCE');
  }else throw Error('PROVENANCE');
  return {model,vector,provenance:p};
 }catch{throw new MemoryFault('INVALID_EMBEDDING',400)}
}
async function readEmbedding(value:string):Promise<ParsedEmbedding|null>{
 try{
  const parsed=parseEmbedding(value);
  if(parsed?.provenance&&await digest(JSON.stringify(parsed.vector))!==parsed.provenance.vector_sha256)throw Error('VECTOR_HASH');
  return parsed;
 }catch{throw new MemoryFault('MEMORY_INTEGRITY_FAILED');}
}
async function provenanceOf(value:string):Promise<{provenance_type?:ProvenanceType}>{
 const parsed=await readEmbedding(value);
 return parsed?{provenance_type:parsed.provenance?.provenance_type??'LEGACY_UNATTESTED'}:{};
}

export async function authorizeEmbedding(env:Env,p:Principal,caseId:string){const db=configured(env);scope(p,caseId,'TEST-CONTEXT');await grant(db,p,caseId);}


