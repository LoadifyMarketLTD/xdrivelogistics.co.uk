'use client';

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Handshake, Truck, UserX, PoundSterling, ClipboardList, FileWarning, ChevronRight, AlertTriangle, Clock } from 'lucide-react';
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import KpiCard from './kpi-card';
import Panel from './panel';
import ProgressBar from './progress-bar';
import PageContainer from './page-container';
import PageHeader from './page-header';
import './company-dashboard.css';
import { deriveCompanyOperationalOverview, companyJobReference } from '../../components/workspace/companyOperationalOverview';
import { unavailable, money, when } from '../../components/workspace/AdminDashboardShared';
import { workspaceJobOperationalLabel } from '../../../lib/jobs/workspaceJobStage';
import { toCanonicalInvoiceDisplayStatus } from '../../../lib/invoiceStatus';
import { supabase } from '../../../lib/supabaseClient';
import { companyPipeline, revenueWindow, revenueTrend, insuranceActions, type Agreement, type CompanyInsuranceDocument } from './company-metrics';
import { StatusBadge } from '../../components/workspace/WorkspaceUI';
import { CompanyJobSheetPanel } from '../../components/workspace/CompanyJobSheetPanel';
import type { WorkspaceDataState, WorkspaceDatasetKey, WorkspaceJob } from '../../components/workspace/useCompanyWorkspaceData';

export function useAgreements(companyId: string | null, ids: string[] | null, revision: readonly unknown[]) {
  const key = companyId && ids !== null ? JSON.stringify([companyId, ...ids]) : null;
  const [result, setResult] = useState<{ key: string; data: Agreement[] | null }>();
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const [company, ...jobIds] = JSON.parse(key) as string[];
    void (async () => {
      try {
        const agreements: Agreement[] = [];
        for (let offset = 0; offset < jobIds.length; offset += 100) {
          const { data, error } = await supabase.from('job_commercial_agreements_effective')
            .select('id,job_id,supplier_company_id,agreed_amount,currency,agreement_status')
            .eq('supplier_company_id', company).eq('agreement_status', 'accepted').in('job_id', jobIds.slice(offset, offset + 100)).limit(501);
          if (error || !data || data.length >= 501) throw new Error('Agreement records unavailable');
          agreements.push(...(data as Agreement[]));
        }
        if (!cancelled) setResult({ key, data: agreements });
      } catch { if (!cancelled) setResult({ key, data: null }); }
    })();
    return () => { cancelled = true; };
  }, [key, revision]);
  return { data: result?.key === key ? result?.data ?? null : null, loading: !!key && result?.key !== key };
}

export function useCompanyInsurance(companyId: string | null, revision: WorkspaceJob[]) {
  const [result, setResult] = useState<{ company: string; docs: CompanyInsuranceDocument[] | null }>();
  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error('Session unavailable');
        const response = await fetch('/api/company/documents?companyId=' + encodeURIComponent(companyId), { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
        if (!response.ok) throw new Error('Company documents unavailable');
        const payload = await response.json();
        if (!Array.isArray(payload.documents)) throw new Error('Invalid document response');
        if (!cancelled) setResult({ company: companyId, docs: payload.documents });
      } catch { if (!cancelled) setResult({ company: companyId, docs: null }); }
    })();
    return () => { cancelled = true; };
  }, [companyId, revision]);
  return result?.company === companyId ? result?.docs ?? null : null;
}

const shortDate = (date: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(date));
const routeText = (job: WorkspaceJob) => (job.pickup_location || job.pickup_postcode || 'Collection not set') + ' → ' + (job.delivery_location || job.delivery_postcode || 'Delivery not set');
const linkClass = 'text-xs font-medium text-primary hover:underline';

export function JobSheet({ job, data, close }: { job: WorkspaceJob | null; data: WorkspaceDataState; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (job && !node.open) node.showModal();
    if (!job && node.open) node.close();
  }, [job]);
  const driver = job && data.drivers.find(d => d.id === job.assigned_driver_id);
  const vehicle = job && data.vehicles.find(v => v.id === job.vehicle_id);
  return <dialog ref={dialog} aria-label="Job details" onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}
    className="fixed inset-y-0 left-auto right-0 m-0 h-full max-h-full w-full max-w-xl overflow-y-auto border-l bg-card p-0 text-foreground shadow-xl backdrop:bg-black/30">
    {job && <>
      <header className="flex items-start justify-between gap-3 border-b p-5">
        <div><StatusBadge value={workspaceJobOperationalLabel(job)}/><h2 className="mt-2 text-lg font-semibold">{companyJobReference(job)}</h2><p className="text-sm text-muted-foreground">{job.client_name || 'Customer'}</p></div>
        <button type="button" onClick={close} className="min-h-10 rounded-lg border px-3 text-sm">Close</button>
      </header>
      <div className="space-y-5 p-5">
        <p className="text-sm font-semibold">{routeText(job)}</p>
        <dl className="grid grid-cols-2 gap-3">
          {[
            ['Driver', driver?.display_name || (job.assigned_driver_id ? 'Assigned driver' : 'Not assigned')],
            ['Vehicle', vehicle?.reg_plate || job.vehicle_type || 'Not specified'],
            ['Driver phone', driver?.phone || 'Not available'],
            ['Collection', when(job.pickup_datetime)],
            ['Delivery', when(job.delivery_datetime)],
            ['Customer reference', job.customer_reference || job.customer_ref || 'Not supplied'],
          ].map(([label, value]) => <div key={label} className="min-w-0 rounded-lg border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words text-sm font-medium">{value}</dd></div>)}
        </dl>
        <Link className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground" href={'/admin/jobs/' + encodeURIComponent(job.id)}>Open full job details</Link>
        <p className="text-xs text-muted-foreground">Full job record and authorised operational actions.</p><CompanyJobSheetPanel key={job.id} jobId={job.id} mode="carrier"/>
      </div>
    </>}
  </dialog>;
}

type CompanyDashboardViewProps = {
  data: WorkspaceDataState;
  showHeader?: boolean;
  headerActions?: ReactNode;
  agreements: { data: Agreement[] | null; loading: boolean };
  documents: CompanyInsuranceDocument[] | null;
};

/** Authenticated production adapter. Only XDrive services supply data here. */
export default function CompanyDashboard({ data, showHeader = true, headerActions }: { data: WorkspaceDataState; showHeader?: boolean; headerActions?: ReactNode }) {
  const window = revenueWindow(data.jobs, data.companyId);
  const jobsReady = !data.loading && !!data.companyId && !unavailable(data, ['jobs']);
  const agreements = useAgreements(data.companyId, jobsReady && !window.undated ? window.jobs.map(j => j.id).sort() : null, data.jobs);
  const documents = useCompanyInsurance(data.companyId, data.jobs);
  return <CompanyDashboardView data={data} showHeader={showHeader} headerActions={headerActions} agreements={agreements} documents={documents}/>;
}

/** Presentation shared by the authenticated adapter and the existing dev-only visual fixture. */
export function CompanyDashboardView({ data, showHeader = true, headerActions, agreements, documents }: CompanyDashboardViewProps) {
  const k = useMemo(() => deriveCompanyOperationalOverview(data), [data]);
  const stages = useMemo(() => companyPipeline(data.jobs, data.companyId), [data.jobs, data.companyId]);
  const [jobId, setJobId] = useState<string | null>(null);
  const ready = (keys: WorkspaceDatasetKey[]) => !data.loading && !!data.companyId && !unavailable(data, keys);
  const count = (keys: WorkspaceDatasetKey[], n: number) => ready(keys) ? n : null;
  const quoteRows = data.bids.filter(b => b.company_id === data.companyId);
  const quotes = [...new Map(quoteRows.map(b => [b.id, b])).values()];
  const won = quotes.filter(b => b.status === 'accepted').length;
  const decided = quotes.filter(b => ['accepted', 'declined', 'rejected'].includes(b.status)).length;
  const overdue = k.receivables.filter(i => toCanonicalInvoiceDisplayStatus(i.status, i.due_date, i.payment_status) === 'Overdue');
  const total = (rows: typeof overdue) => ready(['invoices']) && rows.every(i => typeof i.amount === 'number' && Number.isFinite(i.amount) && i.currency === 'GBP')
    ? money([...new Map(rows.map(i => [i.id, i])).values()].reduce((s, i) => s + (i.amount ?? 0), 0)) : null;
  const trend = ready(['jobs']) ? revenueTrend(data.jobs, data.companyId, agreements.data) : null;
  const compliance = ready(['vehicles', 'vehicleDocuments']) ? insuranceActions(data.companyId, data.vehicles, data.vehicleDocuments, documents) : null;
  const pipeline = [
    { label: 'Live quotes', value: count(['bids'], quotes.filter(b => ['submitted', 'viewed', 'shortlisted'].includes(b.status)).length), to: '/admin/quotes' },
    { label: 'Awaiting driver', value: count(['jobs'], stages.waiting.length + stages.pendingAcceptance.length), to: '/admin/fleet/assignments' },
    { label: 'Driver confirmed', value: count(['jobs'], stages.confirmed.length), to: '/admin/diary' },
    { label: 'On the road', value: count(['jobs'], stages.live.length), to: '/admin/freight-vision' },
    { label: 'POD outstanding', value: count(['jobs'], k.pod.length), to: '/admin/pod' },
    { label: 'Unpaid invoices', value: count(['invoices'], k.receivables.length), to: '/admin/invoices' },
  ];
  const max = Math.max(1, ...pipeline.map(p => p.value ?? 0));
  const alerts = ready(['jobs']) ? [
    ...stages.waiting.map(j => ({ id: 'allocation-' + j.id, title: 'Awaiting driver', detail: companyJobReference(j), jobId: j.id })),
    ...stages.pendingAcceptance.map(j => ({ id: 'acceptance-' + j.id, title: 'Driver acceptance required', detail: companyJobReference(j), jobId: j.id })),
    ...k.overdue.map(j => ({ id: 'late-' + j.id, title: 'Overdue delivery', detail: companyJobReference(j), jobId: j.id })),
    ...k.pod.map(j => ({ id: 'pod-' + j.id, title: 'POD outstanding', detail: companyJobReference(j), jobId: j.id })),
  ] : [];
  const gradient = useId().replace(/:/g, '');
  return <PageContainer className="hercules-company-dashboard">
    {showHeader && <PageHeader className="hercules-company-heading" eyebrow="Company Admin workspace" title="Company Dashboard" description="Commercial and operational overview of your transport company." actions={headerActions}/>}
    <div className="hercules-company-kpis grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <KpiCard label="Quote win rate" value={ready(['bids']) && decided ? `${(won / decided * 100).toFixed(1)}%` : null} hint={ready(['bids']) ? won + ' won' : undefined} icon={<Handshake size={16}/>} tone="success" to="/admin/quotes"/>
      <KpiCard label="Active jobs" value={count(['jobs'], stages.active.length)} hint={ready(['jobs']) ? k.overdue.length + ' delayed' : undefined} icon={<Truck size={16}/>} to="/admin/jobs"/>
      <KpiCard label="Need a driver" value={count(['jobs'], stages.waiting.length)} hint={ready(['jobs']) && stages.pendingAcceptance.length ? stages.pendingAcceptance.length + ' awaiting acceptance' : undefined} icon={<UserX size={16}/>} tone="accent" to="/admin/fleet/assignments"/>
      <KpiCard label="Receivables" value={total(k.receivables)} icon={<PoundSterling size={16}/>} tone="info" to="/admin/invoices"/>
      <KpiCard label="Overdue" value={total(overdue)} hint={ready(['invoices']) ? overdue.length + ' invoices' : undefined} icon={<ClipboardList size={16}/>} tone="danger" to="/admin/invoices"/>
      <KpiCard label="Compliance actions" value={compliance?.cargoRecorded ? compliance.actions.length : null} hint={compliance && !compliance.cargoRecorded ? compliance.actions.length + ' known actions; cargo unverified' : undefined} icon={<FileWarning size={16}/>} tone="warning" to="/admin/documents?type=vehicle"/>
    </div>
    <div className="hercules-company-primary grid gap-4 xl:grid-cols-3">
      <Panel title="Revenue trend" description="Your completed jobs by collection week, net of VAT" className="xl:col-span-2" bodyClassName="p-4">
        {trend ? <><div className="h-[230px] w-full" role="img" aria-label="Revenue earned in GBP across twelve collection weeks"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend} margin={{ left: 4, right: 12, top: 8 }}>
          <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0E3FA9" stopOpacity={0.28}/><stop offset="100%" stopColor="#0E3FA9" stopOpacity={0.02}/></linearGradient></defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3"/><XAxis dataKey="week" tickFormatter={shortDate} tickLine={false} axisLine={false} tickMargin={8} fontSize={11}/><YAxis tickLine={false} axisLine={false} width={55} fontSize={11} tickFormatter={v => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', notation: 'compact' }).format(v)}/><Tooltip labelFormatter={v => shortDate(String(v))} formatter={v => [money(Number(v)), 'Revenue earned']}/><Area dataKey="revenue" type="monotone" stroke="#0E3FA9" strokeWidth={2} fill={'url(#' + gradient + ')'} isAnimationActive={false}/>
        </AreaChart></ResponsiveContainer></div><details className="mt-2 text-xs"><summary>Weekly revenue values</summary><ul>{trend.map(w => <li key={w.week}>{shortDate(w.week)}: {money(w.revenue)} ({w.jobs} jobs)</li>)}</ul></details></> : <p className="flex h-[230px] items-center justify-center text-sm text-muted-foreground" role="status">{data.loading || agreements.loading ? 'Loading verified revenue…' : 'Revenue unavailable: complete GBP net agreements and collection dates are required.'}</p>}
      </Panel>
      <Panel title="Work pipeline" description="From quote to cash" bodyClassName="space-y-3 p-4">{pipeline.map(p => <Link key={p.label} href={p.to} className="group block space-y-1.5"><div className="flex justify-between gap-2 text-sm"><span className="text-muted-foreground group-hover:text-foreground">{p.label}</span><strong className="tabular-nums">{p.value ?? 'Unavailable'}</strong></div>{p.value !== null && <ProgressBar value={p.value / max * 100} className="h-2"/>}</Link>)}</Panel>
    </div>
    <div className="hercules-company-secondary grid gap-4 xl:grid-cols-2">
      <Panel title="Active jobs" actions={<Link href="/admin/jobs" className={linkClass}>All jobs</Link>}>
        {!ready(['jobs']) ? <p className="p-6 text-center text-sm" role="status">{data.loading ? 'Loading jobs…' : 'Records unavailable'}</p> : stages.active.length ? <ul className="divide-y">{stages.active.slice(0, 6).map(j => <li key={j.id}><button type="button" onClick={() => setJobId(j.id)} className="flex w-full min-w-0 items-center gap-3 py-2.5 px-4 text-left hover:bg-muted/40"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[11px] font-semibold text-muted-foreground">{companyJobReference(j)}</span><StatusBadge value={workspaceJobOperationalLabel(j)}/></div><p className="truncate pt-0.5 text-sm font-medium">{routeText(j)}</p><p className="truncate text-xs text-muted-foreground">{when(j.pickup_datetime)} · {data.drivers.find(d => d.id === j.assigned_driver_id)?.display_name || (j.assigned_driver_id ? 'Assigned driver' : 'No driver')}</p></div><ChevronRight className="size-4 shrink-0 text-muted-foreground"/></button></li>)}</ul> : <p className="p-6 text-center text-sm text-muted-foreground">No active jobs.</p>}
      </Panel>
      <Panel title="Alerts" description={ready(['jobs']) && compliance ? (alerts.length + compliance.actions.length) + ' open' : 'Available operational alerts'} actions={<Link href="/admin/action-centre" className={linkClass}>View all</Link>}>
        <div className="divide-y">{alerts.slice(0, 6 - Math.min(2, compliance?.actions.length ?? 0)).map(a => <button key={a.id} type="button" onClick={() => setJobId(a.jobId)} className="flex w-full items-center gap-3 p-3 text-left hover:bg-muted/40"><AlertTriangle size={16} className="shrink-0 text-primary"/><span className="min-w-0 flex-1"><strong className="block text-sm">{a.title}</strong><small className="text-muted-foreground">{a.detail}</small></span><ChevronRight size={16}/></button>)}
          {compliance?.actions.slice(0, Math.min(2, compliance.actions.length)).map(a => <Link key={a.key} href={a.href} className="flex items-center gap-3 p-3 text-sm hover:bg-muted/40"><Clock size={16}/><span className="flex-1">{a.label}</span><ChevronRight size={16}/></Link>)}
          {ready(['jobs']) && compliance && !alerts.length && !compliance.actions.length && <p className="p-6 text-center text-sm text-muted-foreground">No recorded alerts.</p>}
          {(!ready(['jobs']) || !compliance) && <p role="status" className="p-3 text-sm text-muted-foreground">Some alert records are unavailable.</p>}
        </div>
      </Panel>
    </div>
    <JobSheet job={jobId ? [...stages.active, ...k.pod].find(j => j.id === jobId) ?? null : null} data={data} close={() => setJobId(null)}/>
  </PageContainer>;
}
