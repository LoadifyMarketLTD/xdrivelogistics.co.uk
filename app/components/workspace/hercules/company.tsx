'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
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
        <div><StatusBadge tone="neutral">{workspaceJobOperationalLabel(job)}</StatusBadge><h2 className="mt-2 text-lg font-semibold">{companyJobReference(job)}</h2><p className="text-sm text-muted-foreground">{job.client_name || 'Customer'}</p></div>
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

/** Original Hercules presentation; XDrive continues to own data and authorised job detail. */
export function CompanyDashboardView({data,showHeader=true,headerActions,agreements,documents}:CompanyDashboardViewProps){
  const model=useMemo(()=>adaptCompanyDashboard(data,agreements,documents),[data,agreements,documents]);
  return <div className="hercules-original-surface" data-hercules-company-dashboard>
    <OriginalDashboardPage role="company_admin" actions={headerActions} showHeader={showHeader}>
      <OriginalCompanyDashboard model={model} renderJobSheet={(id,close)=><JobSheet job={model.selectableJobs.find(j=>j.id===id)??null} data={data} close={close}/>}/>
    </OriginalDashboardPage>
  </div>;
}