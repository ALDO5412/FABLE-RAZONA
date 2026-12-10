/** Bounded synthetic PAICP dependency register, not a verifier or reasoning engine. */
const CASE=/^TEST-[A-Z0-9_-]{4,60}$/;
const ID=/^TEST-PROB-[A-Z0-9_-]{3,52}$/;
const SHA=/^[a-f0-9]{64}$/;
const KINDS=new Set(['DOCUMENT','EVIDENCE','DUTY','FACT','INDICIO','INFERENCE','HYPOTHESIS',
 'CONTRADICTION','EXCULPATORY','CALCULATION','CONCLUSION','DRAFT_CHARGE','PENDING_ACTION']);
const RELATIONS=new Set(['SOURCE','SUPPORTED_BY','REFUTED_BY','QUALIFIED_BY','DERIVED_FROM','LEGAL_BASIS']);
const RECHECKABLE=new Set(['FACT','INDICIO','INFERENCE','HYPOTHESIS','CONTRADICTION','EXCULPATORY',
 'CALCULATION','CONCLUSION','DRAFT_CHARGE','PENDING_ACTION']);
const ids=x=>typeof x==='string'&&ID.test(x);
const sha=x=>typeof x==='string'&&SHA.test(x);
const shape=(x,fields)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===fields.length&&
 fields.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&Object.hasOwn(d,'value');});
const order=(a,b)=>a<b?-1:a>b?1:0;
export class ProbativeFault extends Error {}
const fail=code=>{throw new ProbativeFault(code);};
function list(value,max){
 if(!Array.isArray(value)||value.length>max)fail('PAICP_GRAPH_LIMIT');
 return Array.from({length:value.length},(_,i)=>{
  const d=Object.getOwnPropertyDescriptor(value,i);
  if(!d?.enumerable||!Object.hasOwn(d,'value'))fail('PAICP_GRAPH_SHAPE');
  return d.value;
 });
}
export function validateProbativeGraph(x,caseId) {
 if(typeof caseId!=='string'||!CASE.test(caseId)||!shape(x,['schema','caseId','nodes'])||
    x.schema!==1||x.caseId!==caseId)fail('PAICP_GRAPH_SCOPE');
 const found=new Map();
 for(const row of list(x.nodes,80)) {
  if(!shape(row,['id','kind','digest','links'])||!ids(row.id)||!KINDS.has(row.kind)||
     !sha(row.digest)||found.has(row.id))fail('PAICP_GRAPH_NODE');
  const links=list(row.links,12), seen=new Set();
  const normalized=links.map(link=>{
   if(!shape(link,['target','relation'])||!ids(link.target)||link.target===row.id||
      !RELATIONS.has(link.relation))fail('PAICP_GRAPH_LINK');
   const key=link.target+':'+link.relation;
   if(seen.has(key))fail('PAICP_GRAPH_LINK_DUPLICATE');
   seen.add(key);return {target:link.target,relation:link.relation};
  }).sort((a,b)=>order(a.target,b.target)||order(a.relation,b.relation));
  if((row.kind==='DOCUMENT'&&links.length)||(row.kind==='EVIDENCE'&&!links.some(x=>x.relation==='SOURCE'))||
     (RECHECKABLE.has(row.kind)&&row.kind!=='PENDING_ACTION'&&!links.length))
   fail('PAICP_GRAPH_UNGROUNDED_NODE');
  found.set(row.id,{id:row.id,kind:row.kind,digest:row.digest,links:normalized});
 }
 if(!found.size)fail('PAICP_GRAPH_EMPTY');
 const reverse=new Map(),remaining=new Map();
 for(const node of found.values()){
  const parents=new Set();
  for(const l of node.links){
   const parent=found.get(l.target);
   if(!parent)fail('PAICP_GRAPH_LINK_UNRESOLVED');
   if((l.relation==='SOURCE'&&parent.kind!=='DOCUMENT')||
      (l.relation==='LEGAL_BASIS'&&parent.kind!=='DUTY')||
      (l.relation==='REFUTED_BY'&&!['EVIDENCE','EXCULPATORY','CONTRADICTION','FACT'].includes(parent.kind)))
     fail('PAICP_GRAPH_LINK_KIND');
   parents.add(l.target);
  }
  remaining.set(node.id,parents.size);
  for(const parent of parents){
   const children=reverse.get(parent)??[];
   children.push(node.id);reverse.set(parent,children);
  }
 }
 const ready=[...remaining].filter(([,n])=>!n).map(([id])=>id);
 for(let i=0;i<ready.length;i++){
  for(const child of reverse.get(ready[i])??[]){
   const count=remaining.get(child)-1;remaining.set(child,count);
   if(!count)ready.push(child);
  }
 }
 if(ready.length!==found.size)fail('PAICP_GRAPH_CYCLE');
 return {schema:1,caseId,nodes:[...found.values()].sort((a,b)=>order(a.id,b.id))};
}
export function graphImpact(prior,next,alreadyStale,retired,caseId){
 const after=validateProbativeGraph(next,caseId);
 const before=prior?validateProbativeGraph(prior,caseId):{nodes:[]};
 const a=new Map(before.nodes.map(x=>[x.id,x]));
 const b=new Map(after.nodes.map(x=>[x.id,x]));
 const withdrawn=new Set(list(retired,160));
 if([...withdrawn].some(id=>!ids(id)||b.has(id)))fail('PAICP_GRAPH_RETIRED_ID');
 const roots=[],directlyChanged=[],added=[],absent=[];
 for(const [id,prev] of a){
  const cur=b.get(id);
  if(cur&&prev.kind!==cur.kind)fail('PAICP_GRAPH_KIND_IMMUTABLE');
  if(!cur){absent.push(id);roots.push(id);withdrawn.add(id);}
  else if(JSON.stringify(prev)!==JSON.stringify(cur)){directlyChanged.push(id);roots.push(id);}
 }
 for(const id of b.keys())if(!a.has(id)){added.push(id);roots.push(id);}
 const reverse=new Map();
 for(const node of [...before.nodes,...after.nodes]){
  for(const link of node.links){
   const children=reverse.get(link.target)??new Set();
   children.add(node.id);reverse.set(link.target,children);
  }
 }
 // Use old and new edges: removing a formerly opposed or qualifying item does not hide its impact.
 const carried=list(alreadyStale,80);
 if(carried.some(id=>!a.has(id)||!RECHECKABLE.has(a.get(id).kind)))fail('PAICP_GRAPH_STALE_INVALID');
 const propagate=(seeds,reached=new Set())=>{
  const queue=[];
  for(const seed of seeds)if(!reached.has(seed)){
   reached.add(seed);queue.push(seed);
  }
  for(let i=0;i<queue.length;i++){
   for(const dependent of reverse.get(queue[i])??[])if(!reached.has(dependent)){
    reached.add(dependent);queue.push(dependent);
   }
  }
  return reached;
 };
 const affectedThisRevision=propagate(roots);
 // The first set is already transitively closed; only traverse outstanding seeds.
 const impacted=propagate(carried,new Set(affectedThisRevision));
 const requiresReview=[...impacted].filter(id=>b.has(id)&&RECHECKABLE.has(b.get(id).kind)).sort(order);
 const sort=x=>x.sort(order);
 if(withdrawn.size>160)fail('PAICP_GRAPH_LIMIT');
 return {graph:after,delta:{added:sort(added),absent:sort(absent),changed:sort(directlyChanged),
  affectedThisRevision:sort([...affectedThisRevision]),impacted:sort([...impacted]),requiresReview,retired:sort([...withdrawn]),independentlyValidated:false}};
}
