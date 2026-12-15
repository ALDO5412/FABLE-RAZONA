// FABLE SUMARIOS: synthetic-only disciplinary workflow. No storage or network of its own.
export const SUMARIOS_STATE='TEST-FS-LIFECYCLE';
export const FS_MODULES=Object.freeze([
 'administrative-law','disciplinary-law','jurisprudence','procedure','investigation',
 'documents','evidence','interviews','financial-audit','charges','defense','fiscal-report',
 'legality','risk','d06'
].map((name,i)=>Object.freeze({id:'FS-'+String(i+1).padStart(2,'0'),name})));
export const stages=['REGISTERED','INVESTIGATION','DRAFT_CHARGES','DRAFT_DISMISSAL','DEFENSE_REVIEW','DRAFT_REPORT','AWAITING_HUMAN'] as const;
export type Stage=typeof stages[number];
type RecordV1={schema:'FABLE_SUMARIOS_V1';designation:string;stage:Stage};
const transitions:Record<Stage,readonly Stage[]>={
 REGISTERED:['INVESTIGATION'],INVESTIGATION:['DRAFT_CHARGES','DRAFT_DISMISSAL'],
 DRAFT_CHARGES:['DEFENSE_REVIEW','INVESTIGATION'],DRAFT_DISMISSAL:['DRAFT_REPORT','INVESTIGATION'],
 DEFENSE_REVIEW:['DRAFT_REPORT','INVESTIGATION'],DRAFT_REPORT:['AWAITING_HUMAN','INVESTIGATION'],
 AWAITING_HUMAN:['INVESTIGATION']
};
export function parseSumario(value:string):RecordV1{
 const x=JSON.parse(value);
 if(!x||Object.keys(x).sort().join(',')!=='designation,schema,stage'||x.schema!=='FABLE_SUMARIOS_V1'||
 typeof x.designation!=='string'||!/^TEST-RE-[0-9]{4,12}$/.test(x.designation)||
 !stages.includes(x.stage))throw Error('INVALID_SUMARIOS_RECORD');
 return {schema:x.schema,designation:x.designation,stage:x.stage};
}
export function canonicalSumario(value:string):string{return JSON.stringify(parseSumario(value));}
export function validateTransition(previous:string|null,next:string):void{
 const n=parseSumario(next);
 if(previous===null){if(n.stage!=='REGISTERED')throw Error('INVALID_SUMARIOS_TRANSITION');return;}
 const p=parseSumario(previous);
 if(p.designation!==n.designation||!transitions[p.stage].includes(n.stage))throw Error('INVALID_SUMARIOS_TRANSITION');
}
// All stages are work-product metadata, not statutory acts or human authorization.
// No CLOSED or APPROVED state exists until Human Gate is independently integrated.
