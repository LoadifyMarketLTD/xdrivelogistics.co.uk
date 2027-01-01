import type {AgingBucket} from '../../../../lib/finance/accounts';
import {isAwaitingPaymentInvoiceStatus,type CanonicalInvoiceStatus} from '../../../../lib/invoiceStatus';
export type LedgerDirection='receivable'|'payable';
export type LedgerInvoice={id:string;invoiceNumber:string;jobId:string|null;counterpartyName:string;direction:LedgerDirection;lifecycle:'draft'|'awaiting_payment'|'overdue'|'paid'|'archive';currency:string;net:number;vat:number;gross:number;paidAmount:number;outstandingAmount:number;invoiceDate:string|null;dueDate:string|null;agingBucket:AgingBucket};
export type LedgerFilter='all'|'open'|LedgerInvoice['lifecycle'];
const buckets:AgingBucket[]=['current','1_30','31_60','61_90','90_plus','no_due_date'];
export function ledgerRows<T extends LedgerInvoice>(invoices:T[],direction:LedgerDirection){
 const distinct=new Map<string,T>();for(const invoice of invoices)if(invoice.direction===direction&&!distinct.has(invoice.id))distinct.set(invoice.id,invoice);
 return [...distinct.values()];
}
export function filterLedger<T extends LedgerInvoice>(rows:T[],filter:LedgerFilter,query:string){
 const q=query.trim().toLowerCase();return rows.filter(i=>(filter==='all'||i.lifecycle===filter||(filter==='open'&&(i.lifecycle==='awaiting_payment'||i.lifecycle==='overdue')))&&(!q||[i.invoiceNumber,i.counterpartyName,i.jobId].some(v=>v?.toLowerCase().includes(q)))).sort((a,b)=>(a.dueDate??'9999').localeCompare(b.dueDate??'9999'));
}
export function ledgerMetrics(rows:LedgerInvoice[],available:boolean){
 const unique=[...new Map(rows.map(i=>[i.id,i])).values()];
 const currencySet=new Set(unique.map(i=>i.currency.toUpperCase()));
 const currency=currencySet.size<=1?(unique[0]?.currency.toUpperCase()||'GBP'):null;
 const open=unique.filter(i=>i.lifecycle==='awaiting_payment'||i.lifecycle==='overdue');
 const overdue=open.filter(i=>i.lifecycle==='overdue'),paid=unique.filter(i=>i.lifecycle==='paid'),draft=unique.filter(i=>i.lifecycle==='draft');
 const moneyAvailable=available&&!!currency&&unique.every(i=>[i.gross,i.outstandingAmount].every(Number.isFinite));
 const sum=(list:LedgerInvoice[],key:'gross'|'outstandingAmount')=>moneyAvailable?Math.round(list.reduce((total,i)=>total+i[key],0)*100)/100:null;
 return {currency,openCount:available?open.length:null,overdueCount:available?overdue.length:null,draftCount:available?draft.length:null,paidCount:available?paid.length:null,outstanding:sum(open,'outstandingAmount'),overdue:sum(overdue,'outstandingAmount'),paid:sum(paid,'gross'),aging:buckets.map(bucket=>({bucket,amount:sum(open.filter(i=>i.agingBucket===bucket),'outstandingAmount')}))};
}

// Do not present settled invoices with incomplete historical payments as open debt.
// Invalid balances in an open lifecycle make the aggregate unavailable, not zero.
export function openInvoiceAgeingRows<T extends {status:CanonicalInvoiceStatus;outstanding_amount:number}>(rows: readonly T[]): T[] | null {
  const open = rows.filter(row => isAwaitingPaymentInvoiceStatus(row.status));
  if(open.some(row => !Number.isFinite(row.outstanding_amount))) return null;
  return open.filter(row => row.outstanding_amount > 0);
}
