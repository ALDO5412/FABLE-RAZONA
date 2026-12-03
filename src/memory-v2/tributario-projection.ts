// Native, read-only adapter from FABLE FACTURAS. Does not establish fiscal credit.
import {reconcileInvoice,type Evidence} from './evidence-reconciliation.js';

type TaxScope={case_id:string,state_id:string,taxpayer_id:string,period:string};
type ScopedEvidence={scope:TaxScope,evidence:Evidence};
const validScope=(s:TaxScope)=>s && /^TEST-[A-Z0-9_-]{4,60}$/.test(s.case_id)
  && /^TEST-TAX-[A-Z0-9-]{4,56}$/.test(s.taxpayer_id)
  && /^[-_A-Z0-9]{1,120}$/i.test(s.state_id)
  && /^\d{4}-(0[1-9]|1[0-2])$/.test(s.period);

function canonical(x:unknown):string {
  if (Array.isArray(x)) return '['+x.map(canonical).join(',')+']';
  if (x!==null && typeof x==='object') {
    const obj=x as Record<string,unknown>;
    return '{'+Object.keys(obj).sort().map(k=>JSON.stringify(k)+':'+canonical(obj[k])).join(',')+'}';
  }
  return JSON.stringify(x);
}

export async function projectInvoiceForTax(scope:TaxScope, rows:readonly ScopedEvidence[], invoiceId:string) {
  if (!validScope(scope)||!Array.isArray(rows)||rows.length===0||rows.length>100)
    throw Error('TAX_SCOPE_INVALID');
  const fixed={case_id:scope.case_id,state_id:scope.state_id,taxpayer_id:scope.taxpayer_id,period:scope.period};
  const values:Evidence[]=rows.map(({scope:observed,evidence})=>{
    if (!validScope(observed)||Object.entries(fixed).some(([key,value])=>observed[key as keyof TaxScope]!==value))
      throw Error('TAX_SCOPE_MISMATCH');
    const clean:Evidence={id:evidence.id,kind:evidence.kind,link:evidence.link,state:evidence.state};
    if (evidence.amount!==undefined) clean.amount=evidence.amount;
    if (evidence.revision!==undefined) clean.revision=evidence.revision;
    return clean;
  });
  values.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const artifact={schema:'FABLE_FACTURAS_TAX_PROJECTION_V1',scope:fixed,evidence:values,reconciliation:reconcileInvoice(values,invoiceId)};
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(artifact)));
  const artifact_sha256=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  const link={source:'FABLE_FACTURAS',...fixed,reference_id:invoiceId,artifact_sha256,conclusion:artifact.reconciliation.conclusion};
  return {artifact,link};
}
