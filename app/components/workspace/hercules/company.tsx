'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Clock, Phone, Truck, User, type LucideIcon } from 'lucide-react';
import OriginalCompanyDashboard from './original/routes/_app/-components/dashboards/company';
import OriginalDashboardPage from './original/routes/_app/dashboard';
import { adaptCompanyDashboard } from './original/adapters/company-dashboard';
import './original/hercules-source-scoped.css';
import { companyJobReference } from '../companyOperationalOverview';
import { unavailable, when } from '../AdminDashboardShared';
import { workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';
import { supabase } from '../../../../lib/supabaseClient';
import { revenueWindow, type Agreement, type CompanyInsuranceDocument } from './company-metrics';
import StatusBadge from './original/components/status-badge';
import { buttonVariants } from './original/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './original/components/ui/sheet';
import { CompanyJobSheetPanel } from '../CompanyJobSheetPanel';
import type { WorkspaceDataState, WorkspaceJob } from '../useCompanyWorkspaceData';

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

const routeText = (job: WorkspaceJob) => (job.pickup_location || job.pickup_postcode || 'Collection not set') + ' → ' + (job.delivery_location || job.delivery_postcode || 'Delivery not set');

/** Original Hercules job sheet; the authorised agreement, stops, POD and activity records come from CompanyJobSheetPanel. */
export function JobSheet({ job, data, close }: { job: WorkspaceJob | null; data: WorkspaceDataState; close: () => void }) {
  return (
    <Sheet open={!!job} onOpenChange={(open) => { if (!open) close(); }}>
      <SheetContent aria-label="Job details" className="w-full gap-0 overflow-x-hidden overflow-y-auto p-0 sm:max-w-xl">
        {job ? <JobDetail job={job} data={data} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function JobDetail({ job, data }: { job: WorkspaceJob; data: WorkspaceDataState }) {
  const driver = data.drivers.find((d) => d.id === job.assigned_driver_id);
  const vehicle = data.vehicles.find((v) => v.id === job.vehicle_id);
  return (
    <>
      <SheetHeader className="border-b p-5">
        <div className="flex flex-wrap items-center gap-2 pr-8">
          <StatusBadge tone="neutral">{workspaceJobOperationalLabel(job)}</StatusBadge>
        </div>
        <SheetTitle className="pt-2 font-mono text-lg">{companyJobReference(job)}</SheetTitle>
        <SheetDescription>{job.client_name || 'Customer not recorded'} · {routeText(job)}</SheetDescription>
      </SheetHeader>
      <div className="space-y-5 p-5">
        <div className="grid grid-cols-2 gap-3">
          <InfoTile icon={User} label="Driver" value={driver?.display_name || (job.assigned_driver_id ? 'Assigned driver' : 'Not assigned')} sub={job.assigned_driver_id ? 'Allocated' : 'Awaiting allocation'} />
          <InfoTile icon={Truck} label="Vehicle" value={vehicle?.reg_plate || 'Not allocated'} sub={job.vehicle_type?.replaceAll('_', ' ') || 'Type not specified'} />
          <InfoTile icon={Phone} label="Driver phone" value={driver?.phone || 'Not available'} sub={'Customer ref ' + (job.customer_reference || job.customer_ref || 'not supplied')} />
          <InfoTile icon={Clock} label="Collection" value={when(job.pickup_datetime)} sub={'Delivery ' + when(job.delivery_datetime)} />
        </div>
        <Link className={buttonVariants({ variant: 'secondary', className: 'w-full' })} href={'/admin/jobs/' + encodeURIComponent(job.id)}>Open full job details</Link>
        <CompanyJobSheetPanel key={job.id} jobId={job.id} mode="carrier" />
      </div>
    </>
  );
}

function InfoTile({ icon: Icon, label, value, sub }: { icon: LucideIcon; label: string; value: string; sub: string }) {
  return (
    <div className="min-w-0 rounded-lg border bg-muted/30 p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" />
        {label}
      </p>
      <p className="truncate pt-1 text-sm font-medium">{value}</p>
      <p className="truncate text-xs text-muted-foreground">{sub}</p>
    </div>
  );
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

/** Original Hercules presentation; XDrive continues to own data and authorised job detail. */
export function CompanyDashboardView({data,showHeader=true,headerActions,agreements,documents}:CompanyDashboardViewProps){
  const model=useMemo(()=>adaptCompanyDashboard(data,agreements,documents),[data,agreements,documents]);
  return <div className="hercules-original-surface" data-hercules-company-dashboard>
    <OriginalDashboardPage role="company_admin" actions={headerActions} showHeader={showHeader}>
      <OriginalCompanyDashboard model={model} renderJobSheet={(id,close)=><JobSheet job={model.selectableJobs.find(j=>j.id===id)??null} data={data} close={close}/>}/>
    </OriginalDashboardPage>
  </div>;
}