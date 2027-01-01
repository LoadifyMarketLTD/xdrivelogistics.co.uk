'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import {
  SuperAdminMetricCard, SuperAdminMetricGrid, SuperAdminPage, SuperAdminPageHeader,
  SuperAdminSectionCard, SuperAdminUnavailableState,
} from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import { Button as OriginalButton } from "../../components/workspace/hercules/original/components/ui/button";

type Summary = {
  total:number; approved:number; pending:number; rejected:number; expired:number;
  expiring_soon:number; expiry_warning_days:number;
};
type Payload = { summary:Summary; exact:true; scope:'all_documents' };
const REQUEST_TIMEOUT_MS = 12_000;
const validPayload = (value:unknown): value is Payload => {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string,unknown>;
  const summary = row.summary as Record<string,unknown>|undefined;
  return row.exact === true && row.scope === 'all_documents' && Boolean(summary) && ['total','approved','pending','rejected','expired','expiring_soon','expiry_warning_days'].every((key)=>typeof summary?.[key]==='number');
};
export default function Page() {
  const [summary,setSummary] = useState<Summary|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState<string|null>(null);
  const generationRef = useRef(0);

  const load = useCallback(async () => {
    const generation = ++generationRef.current;
    setLoading(true); setError(null); setSummary(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(()=>controller.abort(),REQUEST_TIMEOUT_MS);
    try {
      const auth = await getAuthHeader();
      if (generation !== generationRef.current) return;
      if (!auth) { setError('No active Platform Owner session.'); return; }
      const response = await fetch('/api/super-admin/compliance/summary', {
        headers:{Authorization:auth}, signal:controller.signal, cache:'no-store',
      });
      const body = await response.json().catch(()=>({}));
      if (generation !== generationRef.current) return;
      if (!response.ok) { setError((body as {error?:string}).error?.trim() || `Compliance overview unavailable (${response.status}). Please refresh.`); return; }
      if (!validPayload(body)) { setError('Compliance review returned an incomplete snapshot. No counts were inferred.'); return; }
      setSummary(body.summary);
    } catch (cause) {
      setError(cause instanceof DOMException && cause.name==='AbortError'
        ? 'Compliance overview timed out. No stale values are being shown.'
        : 'Compliance overview could not be loaded.');
    } finally {
      window.clearTimeout(timeout);
      if (generation===generationRef.current) setLoading(false);
    }
  },[]);

  useEffect(()=>{void load();return()=>{generationRef.current+=1;};},[load]);
  const destinations = [
    ['/super-admin/compliance/onboarding','Onboarding Approvals','Review submitted onboarding dossiers and make Platform Owner approval decisions.'],
    ['/super-admin/compliance/recovery','Onboarding Recovery','Review incomplete applications and request missing evidence.'],
    ['/super-admin/compliance/documents','Document Review','Review company, identity, driver and vehicle evidence.'],
    ['/super-admin/compliance/expiries','Expiry Tracking','Prioritise expired and upcoming document expiries.'],
    ['/super-admin/compliance/insurance','Insurance','Inspect insurance evidence across drivers and vehicles.'],
    ['/super-admin/compliance/operator-licences','Operator Licences','Inspect operator-licence evidence available in the platform.'],
    ['/super-admin/compliance/fraud-cases','Identity & Fraud Review','Review canonical identity/fraud cases without inferring verification.'],
  ] as const;

  return <ProtectedRoute allowedRoles={['owner']}><SuperAdminPage>
    <SuperAdminPageHeader eyebrow="Compliance" title="Compliance Overview" description="Manage document reviews, expiry risks, insurance, operator licences and identity checks." icon="CP" actions={<OriginalButton size="lg" variant="secondary" type="button" onClick={()=>void load()} disabled={loading}>{loading?'Loading…':'Refresh'}</OriginalButton>}/>
    {error ? <SuperAdminUnavailableState title="Compliance overview unavailable" description={error}/> : <>
      <SuperAdminMetricGrid>
        <SuperAdminMetricCard label="Total Documents" value={loading?'—':summary?.total??'Unavailable'} note="Exact total across all document registers." tone="info"/>
        <SuperAdminMetricCard label="Approved / Verified" note="Approval status; expiry is tracked separately." value={loading?'—':summary?.approved??'Unavailable'} tone="success"/>
        <SuperAdminMetricCard label="Pending Review" value={loading?'—':summary?.pending??'Unavailable'} tone="warning"/>
        <SuperAdminMetricCard label="Rejected" value={loading?'—':summary?.rejected??'Unavailable'} tone="danger"/>
        <SuperAdminMetricCard label="Expired" value={loading?'—':summary?.expired??'Unavailable'} tone="danger"/>
        <SuperAdminMetricCard label="Expiring Soon" value={loading?'—':summary?.expiring_soon??'Unavailable'} note={summary?`Within configured ${summary.expiry_warning_days}-day window`:undefined} tone="warning"/>
      </SuperAdminMetricGrid>
      <SuperAdminSectionCard title="Compliance workspaces" description="Open the relevant register to review evidence and take an authorised action.">
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12}}>
          {destinations.map(([href,title,description])=><Link key={href} href={href} data-card="enterprise" style={{border:'1px solid #E5E7EB',borderRadius:8,padding:14,textDecoration:'none',color:'#0B2F6B',background:'#FFFFFF'}}><strong>{title}</strong><p style={{margin:'6px 0 0',fontSize:12,color:'#4B5563',lineHeight:1.45}}>{description}</p></Link>)}
        </div>
      </SuperAdminSectionCard>
      <SuperAdminSectionCard title="Review guidance" description="Approval and expiry are separate checks.">
        <p style={{margin:0,fontSize:12,lineHeight:1.55,color:'#4B5563'}}>Review the document and its expiry before making a decision. A document approval alone does not confirm that a driver, vehicle or company meets every applicable operational requirement.</p>
      </SuperAdminSectionCard>
    </>}
  </SuperAdminPage></ProtectedRoute>;
}
