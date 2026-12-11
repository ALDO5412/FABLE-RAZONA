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


/** Canonical FACTURAS accounting view. Documentary references are not truth attestations. */
export type BillingEvidence = Evidence & {
 caseId:string;
 sourceSha256:string;
 pageSha256:string;
 foja:string;
 accountingRecordId:string;
 sourceClass:'invoice_original'|'service_record'|'conformity_record'|'credit_original'|'assignment_record'|
   'bank_receipt'|'payment_worksheet';
};
const sourceClasses:Record<BillingEvidence['sourceClass'],EvidenceKind>={
 invoice_original:'invoice',service_record:'service',conformity_record:'conformity',credit_original:'credit',
 assignment_record:'assignment',bank_receipt:'payment',payment_worksheet:'payment',
};
const sha=/^[a-f0-9]{64}$/;
const folio=/^[0-9]{1,8}(?: [A-Z]| VUELTA)?$/;
const sumClp=(rows:BillingEvidence[])=>rows.reduce((t,row)=>t+BigInt(row.amount!),0n);
export function reconcileBillingLedger(caseId:string,rows:readonly BillingEvidence[],invoiceId:string){
 if(typeof caseId!=='string'||typeof invoiceId!=='string'||!validId(caseId)||!validId(invoiceId)||!Array.isArray(rows)||rows.length>100)throw Error('INVALID_TEST_BILLING_SCOPE');
 const seenIds=new Set<string>();
 for(const row of rows as readonly BillingEvidence[]){
  if(!row||row.caseId!==caseId||typeof row.id!=='string'||typeof row.link!=='string'||
     !validId(row.id)||!validId(row.link)||seenIds.has(row.id)||typeof row.accountingRecordId!=='string'||!validId(row.accountingRecordId)||
     !Object.hasOwn(sourceClasses,row.sourceClass)||sourceClasses[row.sourceClass]!==row.kind||
     typeof row.sourceSha256!=='string'||typeof row.pageSha256!=='string'||typeof row.foja!=='string'||
     !sha.test(row.sourceSha256)||!sha.test(row.pageSha256)||!folio.test(row.foja)||
     !['documented','pending','disputed'].includes(row.state)||
     (row.amount!==undefined&&(!Number.isSafeInteger(row.amount)||row.amount<0))||
     (row.revision!==undefined&&(!Number.isSafeInteger(row.revision)||row.revision<1))||
     (row.state==='documented'&&['invoice','credit','payment','conformity'].includes(row.kind)&&row.amount===undefined))
   throw Error('INVALID_TEST_BILLING_EVIDENCE');
  seenIds.add(row.id);
 }
 const refs=rows.filter(r=>r.link===invoiceId).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const locations=refs.map(({id,foja,sourceSha256,pageSha256})=>({id,foja,sourceSha256,pageSha256}));
 const anomalies:string[]=[];
 const duplicateGroups:string[][]=[];
 const byAccounting=new Map<string,BillingEvidence[]>();
 for(const r of refs){
  const members=byAccounting.get(r.accountingRecordId)??[];
  members.push(r);byAccounting.set(r.accountingRecordId,members);
 }
 const selected:BillingEvidence[]=[];
 for(const members of byAccounting.values()){
  if(members.length===1){selected.push(members[0]);continue;}
  const lead=members.find(x=>x.id===invoiceId)??members[0];
  if(members.every(r=>r.sourceSha256===lead.sourceSha256&&r.sourceClass===lead.sourceClass&&
      r.state===lead.state&&r.amount===lead.amount)){
   duplicateGroups.push(members.map(r=>r.id));
   selected.push(lead);
  }else anomalies.push('ACCOUNTING_ID_CONFLICT');
 }
 const bankSources=new Set<string>(),creditSources=new Set<string>();
 for(const r of selected){
  const use=r.sourceClass==='bank_receipt'?bankSources:r.sourceClass==='credit_original'?creditSources:null;
  if(use&&use.has(r.sourceSha256))anomalies.push('REUSED_MONETARY_SOURCE_REVIEW');
  if(use)use.add(r.sourceSha256);
 }
 const good=(kind:EvidenceKind)=>selected.filter(r=>r.kind===kind&&r.state==='documented');
 const outstanding=(kind:EvidenceKind)=>selected.some(r=>r.kind===kind&&r.state!=='documented')||
  refs.some(r=>r.kind===kind&&r.state!=='documented');
 const invoice=good('invoice').filter(r=>r.id===invoiceId);
 const amount=invoice.length===1&&good('invoice').length===1?BigInt(invoice[0].amount!):null;
 const conformity=good('conformity');
 const conformityValues=new Set(conformity.map(r=>r.amount));
 const validated=conformityValues.size===1&&!outstanding('conformity')?BigInt(conformity[0].amount!):null;
 const credits=good('credit');
 const creditAmount=outstanding('credit')?null:sumClp(credits);
 const net=amount===null||creditAmount===null?null:amount-creditAmount;
 if(net!==null&&net<0n)anomalies.push('CREDIT_EXCEEDS_INVOICE');
 if(amount===null)anomalies.push('INVOICE_NOT_DOCUMENTED');
 if(conformityValues.size>1)anomalies.push('CONFORMITY_AMOUNT_CONFLICT');
 const cash=good('payment').filter(r=>r.sourceClass==='bank_receipt');
 const worksheet=good('payment').filter(r=>r.sourceClass==='payment_worksheet');
 const paid=cash.length&&!outstanding('payment')?sumClp(cash):null;
 if(paid!==null&&net!==null&&paid>net)anomalies.push('RECEIPTS_EXCEED_DOCUMENTED_NET');
 if(refs.some(r=>r.state==='disputed'))anomalies.push('DISPUTED_EVIDENCE');
 // The original reconciliation is the source of the service/conformity chain status.
 // Accounting layers below are separate; a worksheet never proves bank settlement.
 const chain=reconcileInvoice(selected.filter(r=>r.kind!=='credit'&&r.kind!=='payment'),invoiceId);
 const casting=(n:bigint|null)=>n===null?null:String(n);
 const determinate=!anomalies.length&&net!==null&&credits.length>0;
 return {
  caseId,invoiceId,status:anomalies.length?'REVIEW_REQUIRED':'DOCUMENTARY_ACCOUNTING_ONLY',
  documentaryChain:chain.conclusion,documentaryConflicts:chain.conflicts,
  billedClp:casting(amount),
  validatedClp:casting(validated),creditDocumentedClp:credits.length?casting(creditAmount):null,
  netDocumentedClp:determinate?casting(net):null,
  bankReceiptsClp:anomalies.length?null:casting(paid),
  worksheetPaymentClaimClp:worksheet.length?casting(sumClp(worksheet)):null,
  paidVerified:false, actualServiceVerified:false, liabilityEstablished:false,
  paymentStatus:anomalies.length?'REVIEW_REQUIRED':paid===null?'NOT_VERIFIED':
    determinate&&paid===net?'DOCUMENTED_RECEIPTS_MATCH_NET':'PARTIAL_OR_NET_UNKNOWN',
  creditStatus:outstanding('credit')?'PENDING_OR_DISPUTED':credits.length?'DOCUMENTED':'NO_CREDIT_IDENTIFIED',
  anomalies:[...new Set(anomalies)].sort(),duplicateGroups,locations,
 };
}
