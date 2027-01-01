'use client';
import PageHeader from "./hercules/original/components/page-header";
import PageContainer from './hercules/original/components/page-container';
import KpiCard from './hercules/original/components/kpi-card';
import Panel from './hercules/original/components/panel';
import DataTable, {type Column} from './hercules/original/components/data-table';
import {Button} from './hercules/original/components/ui/button';
import {NativeSelect} from './hercules/original/components/ui/native-select';
import {Tabs,TabsList,TabsTrigger,TabsContent} from './hercules/original/components/ui/tabs';
import {Handshake,Truck,CheckCircle2,FileText,PoundSterling} from 'lucide-react';


import { useEffect, useMemo, useState } from 'react';
import { useCompanyWorkspaceData } from './useCompanyWorkspaceData';
import { classifyWorkspaceJobStage } from '../../../lib/jobs/workspaceJobStage';
import { Alert } from './hercules/original/components/ui/alert';
import {readRouteAuthAccessToken} from '../../../lib/routeAuthCookie';
import './hercules/original/hercules-source-scoped.css';

type ReportTab = 'Overview' | 'Loads' | 'Quotes' | 'Bookings' | 'Invoices';
type VerifiedFinanceInvoice={id:string;job_id:string|null;invoice_number:string|null;status:string;amount:number;currency:string;invoice_date:string|null};
const sectionTabs: ReportTab[] = ['Overview','Loads','Quotes','Bookings','Invoices'];
const labelDate = (value: string | null) => value ? new Date(value).toLocaleDateString('en-GB') : 'Not supplied';

export default function MemberOperationalReports({ role,includeDriverFinance=false }: { role:'carrier'|'customer'|'broker';includeDriverFinance?:boolean }) {
  const data = useCompanyWorkspaceData();
  const [section,setSection] = useState<ReportTab>('Overview');
  const [period,setPeriod] = useState('30');
  const [driverFinance,setDriverFinance]=useState<VerifiedFinanceInvoice[]|null>(null);
  const [driverFinancePartial,setDriverFinancePartial]=useState(true);
  useEffect(()=>{
    if(!includeDriverFinance||!data.companyId){setDriverFinance(null);return;}
    let active=true;
    const load=async()=>{
      const token=readRouteAuthAccessToken();
      if(!token)return;
      try{
        const response=await fetch('/api/driver/finance/invoices?view=receivables&limit=500',{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
        if(!response.ok)return;
        const body=await response.json() as {rows?:VerifiedFinanceInvoice[];invoiceSummary?:{total?:number}};
        if(active&&Array.isArray(body.rows)&&body.rows.length===body.invoiceSummary?.total){
          setDriverFinance(body.rows);setDriverFinancePartial(false);
        }
      }catch{/* Unverified data stays unavailable; no fabricated totals. */}
    };
    setDriverFinance(null);setDriverFinancePartial(true);void load();
    return()=>{active=false;};
  },[includeDriverFinance,data.companyId]);
  const cutoff = useMemo(() => period === 'all' ? null : Date.now() - Number(period)*86_400_000, [period]);

  const jobs = useMemo(() => data.jobs.filter((job) => !cutoff || (Date.parse(job.created_at) >= cutoff)), [data.jobs,cutoff]);
  const jobIds = useMemo(() => new Set(jobs.map((job) => job.id)),[jobs]);
  const bids = useMemo(() => data.bids.filter((bid) => jobIds.has(bid.job_id)),[data.bids,jobIds]);
  const invoices = useMemo(() => {
    if(includeDriverFinance && driverFinance)return driverFinance.filter(invoice=>!cutoff || (invoice.invoice_date!=null && Date.parse(invoice.invoice_date)>=cutoff));
    return data.invoices.filter((invoice) => invoice.job_id && jobIds.has(invoice.job_id));
  },[includeDriverFinance,driverFinance,cutoff,data.invoices,jobIds]);

  const verified = (key:'jobs'|'bids'|'invoices') => data.companyId != null && data.datasets[key].availability === 'available'
    && !data.datasets[key].partialData && !data.datasets[key].limitedData && !data.error && !data.loading;
  const jobsVerified = verified('jobs');
  const bidsVerified = verified('bids');
  const invoicesVerified = includeDriverFinance ? driverFinance!==null && !driverFinancePartial : verified('invoices');
  const assigned = jobs.filter((job) => ['awarded','allocated','in_progress','completed'].includes(classifyWorkspaceJobStage(job)));
  const completed = jobs.filter((job) => classifyWorkspaceJobStage(job)==='completed');
  const open = jobs.filter((job) => classifyWorkspaceJobStage(job)==='open');
  const cancelled = jobs.filter((job) => classifyWorkspaceJobStage(job)==='cancelled');
  const invoiceCurrencySet = new Set(invoices.map((invoice) => invoice.currency || 'GBP'));
  const totalBilled = invoicesVerified && invoiceCurrencySet.size===1
    ? invoices.reduce((sum,invoice) => sum + Number(invoice.amount ?? 0),0) : null;
  const invoiceCurrency = [...invoiceCurrencySet][0] || 'GBP';
  const money = (amount:number|null) => {
    if(amount===null)return 'Unavailable';
    try{return new Intl.NumberFormat('en-GB',{style:'currency',currency:invoiceCurrency}).format(amount);}
    catch{return 'Unavailable';}
  };
  const metrics = [
    {label:'Total Loads',value:jobsVerified?jobs.length:null,icon:Handshake,tone:'primary'},
    {label:'Quotes',value:jobsVerified&&bidsVerified?bids.length:null,icon:Handshake,tone:'accent'},
    {label:'Bookings',value:jobsVerified?assigned.length:null,icon:Truck,tone:'info'},
    {label:'Completed',value:jobsVerified?completed.length:null,icon:CheckCircle2,tone:'success'},
    {label:'Issued Invoices',value:invoicesVerified?invoices.filter(invoice=>!['draft','pending','void','cancelled'].includes(invoice.status.toLowerCase())).length:null,icon:FileText,tone:'neutral'},
    {label:'Recorded Invoice Value',value:money(totalBilled)==='Unavailable'?null:money(totalBilled),icon:PoundSterling,tone:'primary'},
  ] as const;
  const statusRows = [
    ['Open',open.length],['Awarded/Active',assigned.length],['Completed',completed.length],['Cancelled',cancelled.length]
  ] as const;
  const title = section === 'Loads' ? 'Load records' : section === 'Quotes' ? 'Quotation records' : section === 'Bookings' ? 'Booking records' : 'Invoice records';

  type ReportRow={id:string; cells:Array<string|number>};
  const headers=section==='Invoices'?['Invoice','Job','Status','Amount','Issued']:section==='Quotes'?['Quote','Job','Status','Amount','Date']:['Job','Route','Status','Vehicle','Date'];
  const verifiedRecords=section==='Invoices'?invoicesVerified:section==='Quotes'?jobsVerified&&bidsVerified:jobsVerified;
  const reportRows:ReportRow[]=!verifiedRecords?[]:section==='Invoices'?invoices.map(invoice=>({id:invoice.id,cells:[invoice.invoice_number||invoice.id.slice(0,8),invoice.job_id?.slice(0,8)||'Not linked',invoice.status,invoice.currency===invoiceCurrency||!invoice.currency?money(Number(invoice.amount??0)):'Mixed currency',labelDate(invoice.invoice_date||null)]})):section==='Quotes'?bids.map(bid=>({id:bid.id,cells:[bid.id.slice(0,8),bid.job_id.slice(0,8),bid.status,bid.bid_price_gbp??bid.amount??'Not supplied',labelDate(bid.created_at)]})):jobs.filter(job=>section==='Loads'||['awarded','allocated','in_progress','completed'].includes(classifyWorkspaceJobStage(job))).map(job=>({id:job.id,cells:['XDL-'+job.id.slice(0,8).toUpperCase(),(job.pickup_location||job.pickup_postcode||'Not supplied')+' → '+(job.delivery_location||job.delivery_postcode||'Not supplied'),job.current_status||job.status,job.vehicle_type||'Not supplied',labelDate(job.created_at)]}));
  const columns:Column<ReportRow>[]=headers.map((header,index)=>({key:'field-'+index,header,cell:row=><span className="whitespace-normal break-words">{row.cells[index]}</span>}));
  return <section className="hercules-original-surface" data-source="verified-company-workspace"><PageContainer>
    <PageHeader eyebrow="Business intelligence" title="Reports" description={<>{includeDriverFinance?'Owner Driver':role==='broker'?'Broker':role==='customer'?'Customer':'Company / Carrier'} · verified company records</>} actions={<>
      <label className="flex min-w-0 flex-col gap-1 text-xs">Reporting period <NativeSelect aria-label="Reporting period" value={period} onChange={event=>setPeriod(event.target.value)}>
        <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All available records</option>
      </NativeSelect></label><Button variant="secondary" onClick={()=>void data.refresh()} disabled={data.loading}>Refresh</Button>
    </>} />
    {data.error?<Alert variant="destructive">{data.error}</Alert>:null}
    {(data.loading||!jobsVerified||!bidsVerified||!invoicesVerified)&&<Alert>Some reporting datasets are loading, unavailable or partial. Unverified totals are not presented as zero. Historical results depend on accessible records.</Alert>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      {metrics.map(metric=><KpiCard key={metric.label} {...metric} hint="Recorded company data" valueWrap/>)}
    </div>
    <Tabs value={section} onValueChange={value=>{if(sectionTabs.includes(value as ReportTab))setSection(value as ReportTab)}} className="min-w-0">
      <TabsList aria-label="Report categories" variant="line" className="flex h-auto w-full flex-wrap gap-1 border-b">
        {sectionTabs.map(tab=><TabsTrigger key={tab} value={tab}>{tab}</TabsTrigger>)}
      </TabsList>
      <TabsContent value={section} className="min-w-0">
        {section==='Overview'?<div className="grid min-w-0 gap-3 lg:grid-cols-3">
          <Panel title="Job activity" bodyClassName="space-y-3 p-4">{jobsVerified?statusRows.map(([name,count])=><div key={name} className="space-y-1"><div className="flex flex-wrap justify-between gap-2 text-sm"><span>{name}</span><b>{count}</b></div><div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{width:(jobs.length?Math.min(100,count/jobs.length*100):0)+'%'}}/></div></div>):<p className="text-sm text-muted-foreground">Verified job activity unavailable.</p>}</Panel>
          <Panel title="Billing evidence" bodyClassName="space-y-2 p-4 text-sm"><p>Issued invoice records: {invoicesVerified?invoices.filter(invoice=>!['draft','pending','void','cancelled'].includes(invoice.status.toLowerCase())).length:'Unavailable'}</p><p>Gross recorded invoice value: {money(totalBilled)}</p><p className="text-xs text-muted-foreground">No indicative VAT or invented revenue figures are included. Refer to Invoices for exact commercial status.</p></Panel>
          <Panel title="Report quality" bodyClassName="space-y-2 p-4 text-sm"><p>Jobs: {jobsVerified?'Verified':'Unavailable / Partial'}</p><p>Quotes: {bidsVerified?'Verified':'Unavailable / Partial'}</p><p>Invoices: {invoicesVerified?'Verified':'Unavailable / Partial'}</p></Panel>
        </div>:<Panel title={title}><DataTable rows={reportRows} columns={columns} rowKey={row=>row.id} pageSize={12} emptyTitle={verifiedRecords?'No records to show':'Report data unavailable'} emptyDescription={verifiedRecords?'Try another reporting period.':'Refresh to verify the authorized records.'}/></Panel>}
      </TabsContent>
    </Tabs>
    <footer className="text-xs text-muted-foreground">Values are limited to verified company-accessible records. No cross-company totals, estimated rates or artificial VAT calculations.</footer>
  </PageContainer></section>;
}
