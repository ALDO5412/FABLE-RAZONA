/** Normalize declared facts, actors and causal hypotheses; does not infer culpability. */
const ID=/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/u;
const valid=x=>typeof x==='string'&&ID.test(x)&&!/[\r\n]/u.test(x);
function timestamp(x) {
 if(typeof x!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(x))return NaN;
 const t=Date.parse(x);
 return Number.isFinite(t)&&new Date(t).toISOString()===(x.length===20?x.slice(0,-1)+'.000Z':x)?t:NaN;
}
export function reconstructDeclaredTimeline(packet,evidencePacket) {
 const gaps=[], empty={timeline:[], actors:[], obligations:[], causalHypotheses:[]};
 const bad=(code,id)=>gaps.push(id?{code,id}:{code});
 if(!packet||packet.caseId!==evidencePacket?.caseId||!valid(packet.caseId)){
  bad('CHRONOLOGY_SCOPE_REQUIRED');return {...empty,gaps};
 }
 const evidence=new Set(Array.isArray(evidencePacket.evidence)?evidencePacket.evidence.filter(x=>x?.caseId===packet.caseId).map(x=>x.id):[]);
 const linked=(ids)=>Array.isArray(ids)&&ids.length>0&&ids.length<=128&&new Set(ids).size===ids.length&&ids.every(x=>valid(x)&&evidence.has(x));
 const area=(name,min,select)=>{
  const map=new Map(),rows=packet[name];
  if(!Array.isArray(rows)||rows.length<min||rows.length>4000){bad('INVALID_'+name.toUpperCase()+'_UNIVERSE');return map;}
  for(const r of rows) {
   if(!r||typeof r!=='object'||!valid(r.id)||r.caseId!==packet.caseId||map.has(r.id)){
    bad('INVALID_OR_DUPLICATE_'+name.toUpperCase()); continue;
   }
   const item=select(r);
   if(item)map.set(r.id,item);
  }
  return map;
 };
 const actors=area('actors',1,a=>{
  if(!valid(a.roleRef)||!linked(a.evidenceIds)){bad('ACTOR_ROLE_UNTRACED',a.id);return;}
  return {id:a.id,roleRef:a.roleRef,evidenceIds:[...a.evidenceIds]};
 });
 const obligations=area('obligations',0,o=>{
  if(!actors.has(o.actorId)||!valid(o.canonicalDutyRef)||!linked(o.evidenceIds)){
   bad('DUTY_UNTRACED',o.id);return;
  }
  return {id:o.id,actorId:o.actorId,canonicalDutyRef:o.canonicalDutyRef,evidenceIds:[...o.evidenceIds]};
 });
 const events=area('events',1,e=>{
  const start=timestamp(e.startUTC),end=timestamp(e.endUTC);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>end){
   bad('TIME_WINDOW_UNVERIFIED',e.id);return;
  }
  const duty=e.dutyId==null?null:obligations.get(e.dutyId);
  if(!actors.has(e.actorId)||!linked(e.evidenceIds)||!['ACT','OMISSION','OBSERVATION'].includes(e.kind)||
     !['SUPPORTING','FAVORABLE','DISPUTED','NEUTRAL'].includes(e.orientation)||
     (e.kind==='OMISSION'&&!duty)||(e.dutyId!=null&&duty?.actorId!==e.actorId)){
   bad('EVENT_UNTRACED',e.id);return;
  }
  return {id:e.id,startUTC:new Date(start).toISOString(),endUTC:new Date(end).toISOString(),
    actorId:e.actorId,dutyId:duty?.id??null,kind:e.kind,orientation:e.orientation,evidenceIds:[...e.evidenceIds]};
 });
 const causes=area('causalHypotheses',0,c=>{
  const a=events.get(c.from),b=events.get(c.to);
  if(!a||!b||c.from===c.to||!linked(c.evidenceIds)||!valid(c.adversarialRef)){
   bad('CAUSAL_HYPOTHESIS_UNTRACED',c.id);return;
  }
  if(Date.parse(a.endUTC)>=Date.parse(b.startUTC)){
   bad('CAUSAL_ORDER_UNESTABLISHED',c.id);return;
  }
  return {id:c.id,from:c.from,to:c.to,evidenceIds:[...c.evidenceIds],adversarialRef:c.adversarialRef,status:'HYPOTHESIS_ONLY'};
 });
 return {timeline:[...events.values()].sort((a,b)=>a.startUTC.localeCompare(b.startUTC)||a.endUTC.localeCompare(b.endUTC)||a.id.localeCompare(b.id)),
  actors:[...actors.values()],obligations:[...obligations.values()],causalHypotheses:[...causes.values()],gaps};
}
