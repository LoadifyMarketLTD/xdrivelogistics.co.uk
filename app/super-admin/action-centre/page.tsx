'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import ProtectedRoute from '@/app/components/ProtectedRoute';
import PlatformEntityLink from '@/app/super-admin/_components/control-plane/PlatformEntityLink';
import type { PlatformCaseStatus, PlatformEntityType } from '@/app/super-admin/_components/control-plane/types';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import { AlertTriangle } from 'lucide-react';
import { SuperAdminPage, SuperAdminPageHeader, SuperAdminMetricGrid, SuperAdminMetricCard, SuperAdminSectionCard, SuperAdminFilterBar, SuperAdminDataGrid, SuperAdminStatusBadge, SuperAdminNotice, SuperAdminEmptyState, SuperAdminUnavailableState, type EnterpriseTone } from '../_components/SuperAdminEnterprisePrimitives';
import { Button } from "@/app/components/workspace/hercules/original/components/ui/button";
import { NativeSelect as OriginalNativeSelect } from "@/app/components/workspace/hercules/original/components/ui/native-select";
import { Input as OriginalInput } from "@/app/components/workspace/hercules/original/components/ui/input";

const ENTITY_TYPES = new Set<PlatformEntityType>(['job','company','user','driver','vehicle','invoice','pod','ticket','dispute','notification','health_check','case']);
const entityType = (value: string): PlatformEntityType => ENTITY_TYPES.has(value as PlatformEntityType) ? value as PlatformEntityType : 'case';
const severityTone: Record<'P0'|'P1'|'P2'|'P3', EnterpriseTone> = { P0:'danger', P1:'warning', P2:'info', P3:'neutral' };
const statusTone: Record<PlatformCaseStatus, EnterpriseTone> = { open:'info', acknowledged:'info', investigating:'info', waiting:'warning', resolved:'success', closed:'neutral' };
const when = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-GB',{dateStyle:'short',timeStyle:'short'}); };

type ApiCaseRow = {
  id:string; reference:string; severity:'P0'|'P1'|'P2'|'P3'; status:PlatformCaseStatus; title:string; description:string|null;
  entity_type:string; entity_id:string; entity_label:string; assigned_to_label:string|null; detected_at:string; updated_at:string;
};
type CasesPayload = { available?:boolean; readOnly?:boolean; rows?:ApiCaseRow[]; note?:string; pagination?:{total?:number}; error?:string };

export default function Page() {
  const router = useRouter();
  const [cases,setCases] = useState<ApiCaseRow[]>([]);
  const [available,setAvailable] = useState<boolean|null>(null);
  const [readOnly,setReadOnly] = useState(false);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState<string|null>(null);
  const [note,setNote] = useState<string|null>(null);
  const [status,setStatus] = useState('active');
  const [severity,setSeverity] = useState('ALL');
  const [assignee,setAssignee] = useState('all');
  const [query,setQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError(null); setNote(null); setAvailable(null);
    try {
      const auth = await getAuthHeader();
      if (!auth) { setCases([]); setError('No active Platform Owner session.'); return; }
      const params = new URLSearchParams({ limit:'100', status });
      if (severity !== 'ALL') params.set('severity',severity);
      if (assignee !== 'all') params.set('assignee',assignee);
      const response = await fetch(`/api/super-admin/cases?${params.toString()}`, { headers:{Authorization:auth}, cache:'no-store' });
      const body = await response.json().catch(() => ({})) as CasesPayload;
      setReadOnly(Boolean(body.readOnly));
      if (!response.ok) { setCases([]); setError(body.error ?? 'Platform Case Centre is unavailable.'); return; }
      if (body.available === false) { setCases([]); setAvailable(false); setNote(body.note ?? 'Platform Case Centre schema is unavailable.'); return; }
      setAvailable(true); setCases(body.rows ?? []);
    } catch { setCases([]); setError('Platform Case Centre is unavailable.'); }
    finally { setLoading(false); }
  },[assignee,severity,status]);

  useEffect(() => { void load(); },[load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter((item) => [item.reference,item.title,item.description ?? '',item.entity_label,item.assigned_to_label ?? ''].some((value) => value.toLowerCase().includes(q)));
  },[cases,query]);

  const summary = useMemo(() => ({
    visible: visible.length,
    high: visible.filter((item) => item.severity === 'P0' || item.severity === 'P1').length,
    unassigned: visible.filter((item) => !item.assigned_to_label).length,
    waiting: visible.filter((item) => item.status === 'waiting').length,
  }),[visible]);

  return <ProtectedRoute allowedRoles={['owner']}>
    <SuperAdminPage>
      <SuperAdminPageHeader eyebrow="Support & Cases" title="Platform Action Centre" description="Persistent cross-domain exception cases for Platform Owner triage, investigation and verified closure. Domain records remain authoritative." icon={<AlertTriangle/>} meta="Case Centre · SA-02" actions={<><Button size="lg" variant="secondary" type="button" onClick={() => void load()} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</Button>{readOnly ? <SuperAdminStatusBadge label="Deploy Preview · read only" tone="warning"/> : null}</>}/>
      {available === true ? <SuperAdminMetricGrid>
        <SuperAdminMetricCard label="Visible cases" value={summary.visible} note="Cases matching the current filters."/>
        <SuperAdminMetricCard label="P0 / P1 visible" value={summary.high} tone={summary.high ? 'warning' : 'neutral'} note="High-priority cases in the visible results."/>
        <SuperAdminMetricCard label="Unassigned visible" value={summary.unassigned} tone={summary.unassigned ? 'warning' : 'neutral'} note="Visible cases without a recorded owner."/>
        <SuperAdminMetricCard label="Waiting visible" value={summary.waiting} tone={summary.waiting ? 'warning' : 'neutral'} note="Visible cases in waiting status."/>
      </SuperAdminMetricGrid> : null}
      {readOnly ? <SuperAdminNotice tone="warning">This Deploy Preview is inspection-only. Case mutations are disabled server-side.</SuperAdminNotice> : null}
      {note ? <SuperAdminNotice tone="warning">{note} No zero-valued registry metrics are inferred.</SuperAdminNotice> : null}
      {error ? <SuperAdminNotice tone="danger"><strong>Service unavailable.</strong> {error}</SuperAdminNotice> : null}
      <SuperAdminFilterBar label="Action Centre filters">
        <label data-filter-field="true">Status<OriginalNativeSelect value={status} onChange={(event) => setStatus(event.target.value)} disabled={loading || available === false}><option value="active">Active</option><option value="open">Open</option><option value="acknowledged">Acknowledged</option><option value="investigating">Investigating</option><option value="waiting">Waiting</option><option value="resolved">Resolved</option><option value="closed">Closed</option><option value="all">All</option></OriginalNativeSelect></label>
        <label data-filter-field="true">Severity<OriginalNativeSelect value={severity} onChange={(event) => setSeverity(event.target.value)} disabled={loading || available === false}><option value="ALL">All</option><option value="P0">P0</option><option value="P1">P1</option><option value="P2">P2</option><option value="P3">P3</option></OriginalNativeSelect></label>
        <label data-filter-field="true">Ownership<OriginalNativeSelect value={assignee} onChange={(event) => setAssignee(event.target.value)} disabled={loading || available === false}><option value="all">All owners</option><option value="me">Assigned to me</option><option value="unassigned">Unassigned</option></OriginalNativeSelect></label>
        <label data-filter-field="true">Search<OriginalInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Reference, title, entity or owner" disabled={available === false}/></label>
      </SuperAdminFilterBar>
      <SuperAdminSectionCard title="Platform Case Centre" description="Human-owned exceptions with semantic lifecycle and durable event history." actions={<span>{loading ? 'Loading' : error || available === false ? 'Unavailable' : summary.visible + ' visible'}</span>} flush>
        {loading ? <SuperAdminEmptyState title="Loading persistent cases…"/> : error || available === false ? <SuperAdminUnavailableState title="Persistent case registry unavailable" description={error ?? note ?? undefined}/> : visible.length === 0 ? <SuperAdminEmptyState title="No persistent cases match the current filters."/> :
          <SuperAdminDataGrid rows={visible} rowKey={item => item.id} minWidth={960} mobileCards columns={[
            {key:'severity',label:'Severity',render:item=><SuperAdminStatusBadge label={item.severity} tone={severityTone[item.severity]}/>},
            {key:'case',label:'Case',render:item=><div><div style={{fontSize: 12, lineHeight: "16px", fontWeight: 400,color:'#4B5563'}}>{item.reference}</div><strong>{item.title}</strong>{item.description ? <div style={{color:'#4B5563'}}>{item.description}</div> : null}</div>},
            {key:'entity',label:'Entity',render:item=><PlatformEntityLink compact entityType={entityType(item.entity_type)} entityId={item.entity_id}>{item.entity_label}</PlatformEntityLink>},
            {key:'status',label:'Status',render:item=><SuperAdminStatusBadge label={item.status.replace(/_/g,' ')} tone={statusTone[item.status]}/>},
            {key:'owner',label:'Owner',render:item=>item.assigned_to_label ?? 'Unassigned'},
            {key:'updated',label:'Updated',render:item=>when(item.updated_at)},
            {key:'action',label:'Action',render:item=><Button size="lg" variant="secondary" type="button" onClick={()=>router.push(`/super-admin/action-centre/${encodeURIComponent(item.id)}`)}>Open case</Button>},
          ]}/>}
      </SuperAdminSectionCard>
    </SuperAdminPage>
  </ProtectedRoute>;
}