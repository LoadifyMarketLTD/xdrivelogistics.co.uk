'use client';

import {useEffect,useState} from 'react';
import Link from 'next/link';
import {readRouteAuthAccessToken} from '../../../lib/routeAuthCookie';
import {reconcileOwnerPayments,type ReportInvoice,type ReportPayment} from './ownerPaymentReconciliation';
import Panel from '../../components/workspace/hercules/original/components/panel';
import DataTable, {type Column} from '../../components/workspace/hercules/original/components/data-table';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
type Payload={rows:ReportInvoice[];report:{complete:boolean;invoiceCount:number|null;loadedInvoices:number;paymentCount:number|null;loadedPayments:number;payments:ReportPayment[]}};
const amount=(pence:number|null,currency:string)=>pence==null?'Unavailable':new Intl.NumberFormat('en-GB',{style:'currency',currency:/^[A-Z]{3}$/.test(currency)?currency:'GBP'}).format(pence/100);
export default function OwnerPaymentReports({view}:{view:'payables'|'receivables'}){
 const [data,setData]=useState<Payload|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0),[issuesOnly,setIssuesOnly]=useState(false);
 useEffect(()=>{const abort=new AbortController();setLoading(true);setData(null);setError('');(async()=>{try{const token=readRouteAuthAccessToken();if(!token)throw Error('Session expired.');const response=await fetch('/api/driver/finance/invoices?report=payments&limit=500&view='+view,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:abort.signal});const p=await response.json();if(!response.ok||!p.report||!Array.isArray(p.rows)||!Array.isArray(p.report.payments))throw Error(p.error??'Payment report unavailable.');if(!abort.signal.aborted)setData(p);}catch(e){if(!abort.signal.aborted)setError(e instanceof Error?e.message:'Report unavailable.');}finally{if(!abort.signal.aborted)setLoading(false);}})();return()=>abort.abort();},[view,revision]);
 const rows=data?reconcileOwnerPayments(data.rows,data.report.payments):[];const visible=rows.filter(row=>!issuesOnly||row.issue);
 const columns:Column<(typeof rows)[number]>[]=[
 {key:'invoice',header:'Invoice / account',cell:row=><><Link href={'/driver/finance/invoices/'+encodeURIComponent(row.id)} className="font-medium underline">{row.invoice_number}</Link><p>{row.client_name}</p>{row.events.length>0&&<details><summary>{row.events.length} recorded payment(s)</summary>{row.events.map((payment,i)=><p key={i}>{payment.paid_at?new Date(payment.paid_at).toLocaleDateString('en-GB'):'Date unavailable'} · {amount(Math.round(Number(payment.amount)*100),payment.currency)}</p>)}</details>}</>},
 {key:'state',header:'State',cell:row=>row.status+' / '+row.payment_status.replaceAll('_',' ')},
 {key:'gross',header:'Gross',align:'right',cell:row=>amount(row.gross,row.currency)},
 {key:'paid',header:'Recorded paid',align:'right',cell:row=>amount(row.paid,row.currency)},
 {key:'balance',header:'Difference',align:'right',cell:row=>row.excluded?'Excluded':amount(row.balance,row.currency)},
 {key:'reconciliation',header:'Reconciliation',cell:row=>row.issue?<StatusBadge tone="warning">{row.issue}</StatusBadge>:row.excluded?'Not issued':data?.report.complete?'No arithmetic exception':'Partial evidence'}
 ];
 return <Panel title="Payment reconciliation" description={(view==='payables'?'Accounts Payable':'Accounts Receivable')+' · Invoice amounts compared with recorded settlement events. Not a bank reconciliation.'} actions={<Button variant="secondary" size="sm" disabled={loading} onClick={()=>setRevision(n=>n+1)}>Refresh report</Button>}>
 {error&&<Alert variant="destructive">{error}</Alert>}{data&&!data.report.complete&&<Alert>Partial register: {data.report.loadedInvoices} of {data.report.invoiceCount??'unknown'} invoices, {data.report.loadedPayments} of {data.report.paymentCount??'unknown'} settlements. Do not use for final accounts.</Alert>}
 {data&&<div className="flex flex-wrap items-center gap-4 border-b p-4 text-sm"><strong>{rows.length} invoice records</strong><strong>{data.report.loadedPayments} settlement events</strong><strong>{rows.filter(r=>r.issue).length} reconciliation exceptions</strong><label className="flex items-center gap-2"><input type="checkbox" checked={issuesOnly} onChange={e=>setIssuesOnly(e.target.checked)}/> Exceptions only</label></div>}
 <DataTable rows={visible} columns={columns} rowKey={row=>row.id} emptyTitle={loading?'Loading payment evidence':error?'Payment report unavailable':issuesOnly?'No reported exceptions in loaded records':'No invoice records'}/>
 </Panel>;
}
