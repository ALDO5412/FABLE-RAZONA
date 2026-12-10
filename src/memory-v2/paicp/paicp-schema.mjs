// Shared PAICP wire vocabulary only. Scope, custody and D06 retain their own checks.
export const EVIDENCE_FIELDS = Object.freeze([
 'evidence','claims','citations','calculations','contradictions','exculpatory','reviews',
]);
export const TIMELINE_FIELDS = Object.freeze(['actors','obligations','events','causalHypotheses']);
export const BLOCK_ROW_FIELDS = Object.freeze([...EVIDENCE_FIELDS,...TIMELINE_FIELDS]);

const ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
export const isPaicpReference=x=>typeof x==='string'&&ID.test(x)&&!/[\r\n]/u.test(x);

export function parsePaicpUtc(x) {
 if(typeof x!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(x))return NaN;
 const t=Date.parse(x);
 return Number.isFinite(t)&&new Date(t).toISOString()===(x.length===20?x.slice(0,-1)+'.000Z':x)?t:NaN;
}

export const boundedPaicpRefs=(x,universe,min=0)=>Array.isArray(x)&&x.length>=min&&
 x.length<=128&&new Set(x).size===x.length&&x.every(k=>isPaicpReference(k)&&universe.has(k));
