// Pure reconciliation of synthetic documentary evidence; never infers that a billed service occurred.
// This module has no network access, database writes or access to real case material.
export type EvidenceKind = 'invoice'|'service'|'conformity'|'credit'|'assignment'|'payment';
export type Evidence = {
 id:string; kind:EvidenceKind; link:string; state:'documented'|'pending'|'disputed';
 amount?:number; revision?:number;
};
export type Reconciliation = {
 invoice:string;
 conclusion:'UNDETERMINED'|'DOCUMENTARY_CHAIN_COMPLETE'|'DOCUMENTARY_CONFLICT';
 missing:EvidenceKind[];
 pending:EvidenceKind[];
 conflicts:string[];
 evidenceIds:string[];
};
const validId=(id:string)=>/^TEST-[A-Z0-9-]{5,64}$/.test(id);
export function reconcileInvoice(input:readonly Evidence[],invoiceId:string):Reconciliation{
 if(!validId(invoiceId)||!Array.isArray(input)||input.length>100)throw Error('INVALID_TEST_EVIDENCE');
 const seen=new Set<string>();
 for(const e of input){
  if(!validId(e?.id)||!validId(e.link)||!['invoice','service','conformity','credit','assignment','payment'].includes(e.kind)
   ||!['documented','pending','disputed'].includes(e.state)||seen.has(e.id)
   ||(e.amount!==undefined&&(!Number.isSafeInteger(e.amount)||e.amount<0))
   ||(e.revision!==undefined&&(!Number.isSafeInteger(e.revision)||e.revision<1)))throw Error('INVALID_TEST_EVIDENCE');
  seen.add(e.id);
 }
 const records=input.filter(e=>e.link===invoiceId||e.id===invoiceId);
 const invoices=records.filter(x=>x.kind==='invoice'&&x.id===invoiceId);
 const conflicts:string[]=[];
 if(invoices.length!==1)conflicts.push('INVOICE_ID_NOT_UNIQUE_OR_MISSING');
 for(const record of records)if(record.state==='disputed')conflicts.push('DISPUTED_'+record.kind.toUpperCase());
 for(const kind of ['service','conformity','credit','assignment','payment'] as const){
  const values=records.filter(e=>e.kind===kind&&e.state==='documented'&&e.amount!==undefined).map(e=>e.amount!);
  if(new Set(values).size>1)conflicts.push('CONFLICTING_'+kind.toUpperCase()+'_AMOUNTS');
 }
 // Absence of credit/assignment is not a missing document unless the dossier says applicable.
 // Absence of payment is a pending accounting check, not a declaration of nonpayment.
 const required:EvidenceKind[]=['invoice','service','conformity'];
 const missing=required.filter(kind=>!records.some(e=>e.kind===kind&&e.state==='documented'));
 const pending=(['credit','assignment','payment'] as EvidenceKind[])
  .filter(kind=>!records.some(e=>e.kind===kind&&e.state==='documented'));
 const complete=missing.length===0&&conflicts.length===0;
 return {
  invoice:invoiceId,
  conclusion:conflicts.length?'DOCUMENTARY_CONFLICT':complete?'DOCUMENTARY_CHAIN_COMPLETE':'UNDETERMINED',
  missing,pending,conflicts,evidenceIds:records.map(x=>x.id).sort()
 };
}
