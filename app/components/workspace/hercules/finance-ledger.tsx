'use client';
// Direct structure of Hercules finance.tsx, with XDrive's existing invoice lifecycles,
// role-relative AR/AP ownership, real payment history and detail routes.
import {useMemo,useState} from 'react';
import {AlertTriangle,Banknote,FileClock,Landmark,Receipt} from 'lucide-react';
import {AGING_BUCKET_LABELS} from '../../../../lib/finance/accounts';
import StatusBadge from './status-badge';
import {filterLedger,ledgerMetrics,ledgerRows,type LedgerDirection,type LedgerFilter,type LedgerInvoice} from './finance-ledger-model';
import KpiCard from './kpi-card';
import Panel from './panel';
import './role-dashboards.css';
import './finance-ledger.css';
const filters:{id:LedgerFilter;label:string}[]=[{id:'all',label:'All'},{id:'open',label:'Open'},{id:'draft',label:'Draft'},{id:'awaiting_payment',label:'Awaiting payment'},{id:'overdue',label:'Overdue'},{id:'paid',label:'Paid'},{id:'archive',label:'Archive'}];
const money=(value:number|null,currency:string|null)=>{if(value===null||!currency||!Number.isFinite(value))return null;try{return new Intl.NumberFormat('en-GB',{style:'currency',currency}).format(value)}catch{return null}};
const date=(value:string|null)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleDateString('en-GB'):'Not set';
export default function HerculesFinanceLedger<T extends LedgerInvoice>({invoices,available,loading,role,readyCount,onOpen,onReady,onStatements,onCustomers,onExport}:{
 invoices:T[];available:boolean;loading:boolean;role:'carrier'|'broker'|'customer';readyCount:number|null;
 onOpen:(invoice:T)=>void;onReady:()=>void;onStatements:()=>void;onCustomers:()=>void;onExport:(rows:T[])=>void;
}){
 const [direction,setDirection]=useState<LedgerDirection>(role==='customer'?'payable':'receivable'),[filter,setFilter]=useState<LedgerFilter>('all'),[search,setSearch]=useState(''),[page,setPage]=useState(1);
 const book=useMemo(()=>available?ledgerRows(invoices,direction):[],[invoices,direction,available]);
 const metrics=ledgerMetrics(book,available),rows=useMemo(()=>filterLedger(book,filter,search),[book,filter,search]);
 const pages=Math.max(1,Math.ceil(rows.length/20)),safePage=Math.min(page,pages),max=Math.max(0,...metrics.aging.map(a=>a.amount??0));
 const selectLedger=(next:LedgerDirection)=>{setDirection(next);setFilter('all');setPage(1)};
 const selectFilter=(next:LedgerFilter)=>{setFilter(next);setPage(1)};
 return <div className="hercules-finance-ledger">
  <div className="hercules-finance-tabs" role="group" aria-label="Invoice ledger">
    {role!=='customer'&&<button type="button" className="hercules-role-action" aria-pressed={direction==='receivable'} onClick={()=>selectLedger('receivable')}>Sales invoices{available?' ('+ledgerRows(invoices,'receivable').length+')':''}</button>}
    <button type="button" className="hercules-role-action" aria-pressed={direction==='payable'} onClick={()=>selectLedger('payable')}>Purchase invoices{available?' ('+ledgerRows(invoices,'payable').length+')':''}</button>
  </div>
  <div className="hercules-role-kpis hercules-finance-kpis">
    <KpiCard label={direction==='receivable'?'Ready to invoice':'Draft invoices'} value={direction==='receivable'?(available?readyCount:null):metrics.draftCount} icon={<Receipt size={16}/>} tone="info" hint={direction==='receivable'?'Completed jobs in XDrive readiness register':'Visible draft records'} onSelect={direction==='receivable'&&role!=='customer'?onReady:()=>selectFilter('draft')}/>
    <KpiCard label={direction==='receivable'?'Receivable':'Payable'} value={money(metrics.outstanding,metrics.currency)} icon={<FileClock size={16}/>} hint={metrics.openCount===null?'Loaded ledger not confirmed':metrics.openCount+' open invoices'} onSelect={()=>selectFilter('open')}/>
    <KpiCard label="Overdue" value={money(metrics.overdue,metrics.currency)} icon={<AlertTriangle size={16}/>} tone="danger" hint={metrics.overdueCount===null?undefined:metrics.overdueCount+' overdue invoices'} onSelect={()=>selectFilter('overdue')}/>
    <KpiCard label={direction==='receivable'?'Settled sales invoices':'Paid invoices'} value={money(metrics.paid,metrics.currency)} icon={<Banknote size={16}/>} tone="success" hint="Canonical settled invoice value" onSelect={()=>selectFilter('paid')}/>
    <KpiCard label="Net VAT position" value={null} icon={<Landmark size={16}/>} tone="accent" hint="VAT return/period not supplied; invoice VAT is shown below"/>
  </div>
  {!available&&<p role="status" className="hercules-role-empty">{loading?'Loading finance ledger...':'Finance figures are unavailable. No balances or zero totals are inferred.'}</p>}
  {available&&!metrics.currency&&<p role="status" className="hercules-role-empty">Mixed currencies: combined monetary totals withheld; per-invoice amounts retain their original currency.</p>}
  <div className="hercules-finance-main">
   <Panel title={direction==='receivable'?'Sales invoice ledger':'Purchase invoice ledger'} description="Loaded canonical XDrive invoices" actions={<button className="hercules-role-action" type="button" disabled={!available||!rows.length} onClick={()=>onExport(rows)}>Export ledger CSV</button>}>
    <div className="hercules-finance-toolbar"><div role="group" aria-label="Invoice status">{filters.map(f=><button key={f.id} className="hercules-role-action" type="button" aria-pressed={filter===f.id} onClick={()=>selectFilter(f.id)}>{f.label}{available?' ('+filterLedger(book,f.id,'').length+')':''}</button>)}</div><input aria-label="Search ledger" type="search" placeholder="Invoice, company, job..." value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></div>
    <div className="hercules-finance-table-wrap" role="region" aria-label="Invoice ledger" tabIndex={0}><table><thead><tr>{['Invoice',direction==='receivable'?'Customer':'Supplier','Issued','Due','Net','VAT','Gross','Paid','Outstanding','Status','Action'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.slice((safePage-1)*20,safePage*20).map(i=><tr key={i.id}><td><strong>{i.invoiceNumber}</strong></td><td>{i.counterpartyName}<small>{i.jobId||'No job reference supplied'}</small></td><td>{date(i.invoiceDate)}</td><td>{date(i.dueDate)}</td><td>{money(i.net,i.currency)}</td><td>{money(i.vat,i.currency)}</td><td>{money(i.gross,i.currency)}</td><td>{money(i.paidAmount,i.currency)}</td><td>{money(i.outstandingAmount,i.currency)}</td><td><StatusBadge tone={i.lifecycle==='paid'?'success':i.lifecycle==='overdue'?'danger':i.lifecycle==='archive'?'neutral':'warning'}>{i.lifecycle.replace(/_/g,' ')}</StatusBadge></td><td><button className="hercules-role-action" type="button" onClick={()=>onOpen(i)}>Open</button></td></tr>)}{!rows.length&&<tr><td colSpan={11}><p className="hercules-role-empty" role="status">{loading?'Loading invoices...':available?'No invoices match this view.':'Invoices unavailable.'}</p></td></tr>}</tbody></table></div>
    {available&&<div className="hercules-finance-pagination"><span>{rows.length?(safePage-1)*20+1:0}-{Math.min(safePage*20,rows.length)} of {rows.length} loaded invoices</span><button className="hercules-role-action" type="button" disabled={safePage<=1} onClick={()=>setPage(safePage-1)}>Previous</button><button className="hercules-role-action" type="button" disabled={safePage>=pages} onClick={()=>setPage(safePage+1)}>Next</button></div>}
   </Panel>
   <div className="hercules-finance-sidebar"><Panel title="Ageing" description="Open invoices, canonical XDrive days past due" bodyClassName="hercules-finance-chart">
    {metrics.aging.every(a=>a.amount!==null)?<div className="hercules-finance-bars" role="img" aria-label={'Ageing: '+metrics.aging.map(a=>AGING_BUCKET_LABELS[a.bucket]+' '+money(a.amount,metrics.currency)).join(', ')}>{metrics.aging.map(a=><div key={a.bucket}><span>{money(a.amount,metrics.currency)}</span><div className="hercules-finance-bar-track"><i style={{height:(max?100*(a.amount??0)/max:0)+'%'}}/></div><small>{AGING_BUCKET_LABELS[a.bucket]}</small></div>)}</div>:<p className="hercules-role-empty">Ageing unavailable.</p>}</Panel>
    <Panel title="Finance actions" description="Existing authorised workflows" bodyClassName="hercules-finance-actions">
     {role!=='customer'&&<button className="hercules-role-action" type="button" onClick={onReady}>Ready to invoice</button>}
     <button className="hercules-role-action" type="button" onClick={onCustomers}>{role==='customer'?'Suppliers':'Customers / counterparties'}</button><button className="hercules-role-action" type="button" onClick={onStatements}>Statements</button>
     <p>Open an invoice for its existing authorised payment and document actions. This ledger is read-only.</p>
    </Panel>
   </div>
  </div>
 </div>
}
