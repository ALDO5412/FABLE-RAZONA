import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reconstructDeclaredTimeline} from '../src/memory-v2/paicp/paicp-chronology.mjs';
const caseId='TEST-CASE-0001',ref={caseId,evidence:[{caseId,id:'E1'}]};
const mk=(id,v)=>({id,caseId,evidenceIds:['E1'],...v});
const ft=()=>({caseId,actors:[mk('A1',{roleRef:'R1'})],obligations:[mk('D1',{actorId:'A1',canonicalDutyRef:'DUTY-1'})],
events:[mk('T2',{actorId:'A1',dutyId:'D1',kind:'OMISSION',orientation:'DISPUTED',startUTC:'2025-01-02T00:00:00Z',endUTC:'2025-01-02T00:01:00Z'}),
mk('T1',{actorId:'A1',kind:'ACT',orientation:'FAVORABLE',startUTC:'2025-01-01T00:00:00Z',endUTC:'2025-01-01T00:01:00Z'})],
causalHypotheses:[mk('H1',{from:'T1',to:'T2',adversarialRef:'R2'})]});
test('chronological order and favorable marker survive, causality remains hypothesis',()=>{
 const r=reconstructDeclaredTimeline(ft(),ref);
 assert.deepEqual(r.gaps,[]);assert.deepEqual(r.timeline.map(x=>x.id),['T1','T2']);
 assert.equal(r.timeline[0].orientation,'FAVORABLE');
 assert.equal(r.causalHypotheses[0].status,'HYPOTHESIS_ONLY');
});
for(const [label,patch,code] of [
 ['cross-case chronology',p=>p.caseId='TEST-CASE-0002','CHRONOLOGY_SCOPE_REQUIRED'],
 ['no actor source',p=>p.actors[0].evidenceIds=['X'],'ACTOR_ROLE_UNTRACED'],
 ['duty of different actor',p=>p.obligations[0].actorId='X','DUTY_UNTRACED'],
 ['omission without duty',p=>delete p.events[0].dutyId,'EVENT_UNTRACED'],
 ['invalid rolled date',p=>p.events[0].startUTC='2025-02-31T00:00:00Z','TIME_WINDOW_UNVERIFIED'],
 ['backward causal link',p=>Object.assign(p.causalHypotheses[0],{from:'T2',to:'T1'}),'CAUSAL_ORDER_UNESTABLISHED'],
 ['foregoing review of alternative',p=>delete p.causalHypotheses[0].adversarialRef,'CAUSAL_HYPOTHESIS_UNTRACED'],
 ['ambiguous duplicate event',p=>p.events.push({...p.events[0]}),'INVALID_OR_DUPLICATE_EVENTS'],
 ['missing inventory of events',p=>p.events=[],'INVALID_EVENTS_UNIVERSE'],
 ['overlap does not prove cause',p=>p.events[1].endUTC=p.events[0].startUTC,'CAUSAL_ORDER_UNESTABLISHED'],
])test(label,()=>{const p=ft();patch(p);assert(reconstructDeclaredTimeline(p,ref).gaps.some(x=>x.code===code));});
