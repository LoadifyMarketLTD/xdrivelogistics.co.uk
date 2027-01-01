'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';

import ProtectedRoute from '@/app/components/ProtectedRoute';
import PlatformEntityLink from '@/app/super-admin/_components/control-plane/PlatformEntityLink';
import type { PlatformCaseStatus, PlatformEntityType } from '@/app/super-admin/_components/control-plane/types';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../../components/workspace/hercules/original/components/status-badge';
import WorkspaceEmptyState from '../../../components/workspace/hercules/original/components/workspace-empty-state';
import { Alert, AlertDescription } from '../../../components/workspace/hercules/original/components/ui/alert';
import { Button } from '../../../components/workspace/hercules/original/components/ui/button';
import { Textarea } from '../../../components/workspace/hercules/original/components/ui/textarea';

const ENTITY_TYPES = new Set<PlatformEntityType>(['job','company','user','driver','vehicle','invoice','pod','ticket','dispute','notification','health_check','case']);
const entityType = (value:string):PlatformEntityType => ENTITY_TYPES.has(value as PlatformEntityType) ? value as PlatformEntityType : 'case';
const statusTone: Record<PlatformCaseStatus,'danger'|'primary'|'success'|'neutral'> = {open:'danger',acknowledged:'primary',investigating:'primary',waiting:'primary',resolved:'success',closed:'neutral'};
const when = (value:string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}); };

type CaseRecord = {
  id:string; reference:string; source:string; case_type:string; severity:'P0'|'P1'|'P2'|'P3'; status:PlatformCaseStatus; title:string; description:string|null;
  entity_type:string; entity_id:string; entity_label:string; company_id:string|null; assigned_to_user_id:string|null; metadata:Record<string,unknown>|null;
  detected_at:string; acknowledged_at:string|null; resolved_at:string|null; closed_at:string|null; created_at:string; updated_at:string;
};
type EventRecord = { id:string; event_type:string; actor_label:string; old_status:string|null; new_status:string|null; reason:string|null; created_at:string };
type DetailPayload = { case?:CaseRecord; events?:EventRecord[]; readOnly?:boolean; error?:string };
type CaseAction = 'acknowledge'|'investigate'|'wait'|'resolve'|'close'|'reopen';

type ActionDefinition = { id:CaseAction; label:string; description:string; requiresReason:boolean };
const actionsFor = (status:PlatformCaseStatus):ActionDefinition[] => {
  if (status === 'open') return [
    {id:'acknowledge',label:'Acknowledge',description:'Take ownership of this detected exception.',requiresReason:false},
    {id:'investigate',label:'Investigate',description:'Move the case directly into active investigation.',requiresReason:true},
  ];
  if (status === 'acknowledged') return [
    {id:'investigate',label:'Investigate',description:'Begin active investigation.',requiresReason:true},
    {id:'wait',label:'Place on hold',description:'Wait for an external dependency.',requiresReason:true},
    {id:'resolve',label:'Resolve',description:'Record verified resolution.',requiresReason:true},
  ];
  if (status === 'investigating') return [
    {id:'wait',label:'Place on hold',description:'Wait for an external dependency.',requiresReason:true},
    {id:'resolve',label:'Resolve',description:'Record verified resolution.',requiresReason:true},
  ];
  if (status === 'waiting') return [
    {id:'investigate',label:'Resume investigation',description:'Return the case to active investigation.',requiresReason:true},
    {id:'resolve',label:'Resolve',description:'Record verified resolution.',requiresReason:true},
  ];
  if (status === 'resolved') return [
    {id:'close',label:'Close',description:'Close after final verification.',requiresReason:true},
    {id:'reopen',label:'Reopen',description:'Reopen because resolution is incomplete or the issue recurred.',requiresReason:true},
  ];
  return [{id:'reopen',label:'Reopen',description:'Reopen because the issue recurred.',requiresReason:true}];
};

export default function Page() {
  const params = useParams<{caseId:string}>();
  const caseId = String(params?.caseId ?? '');
  const [record,setRecord] = useState<CaseRecord|null>(null);
  const [events,setEvents] = useState<EventRecord[]>([]);
  const [readOnly,setReadOnly] = useState(false);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState<string|null>(null);
  const [reason,setReason] = useState('');
  const [running,setRunning] = useState<CaseAction|null>(null);
  const [feedback,setFeedback] = useState<{tone:'success'|'danger';message:string}|null>(null);

  const load = useCallback(async () => {
    if (!caseId) return;
    setLoading(true); setError(null);
    try {
      const auth = await getAuthHeader();
      if (!auth) { setError('No active Platform Owner session.'); return; }
      const response = await fetch(`/api/super-admin/cases/${encodeURIComponent(caseId)}`, {headers:{Authorization:auth},cache:'no-store'});
      const body = await response.json().catch(() => ({})) as DetailPayload;
      if (!response.ok || !body.case) { setError(body.error ?? 'Platform case is unavailable.'); return; }
      setRecord(body.case); setEvents(body.events ?? []); setReadOnly(Boolean(body.readOnly));
    } catch { setError('Platform case is unavailable.'); }
    finally { setLoading(false); }
  },[caseId]);

  useEffect(() => { void load(); },[load]);
  const actions = useMemo(() => record ? actionsFor(record.status) : [],[record]);

  const mutate = async (action:ActionDefinition) => {
    const normalizedReason = reason.trim();
    if (readOnly) { setFeedback({tone:'danger',message:'Deploy Preview is read-only. No case mutation was attempted.'}); return; }
    if (action.requiresReason && normalizedReason.length < 5) { setFeedback({tone:'danger',message:'A clear reason of at least 5 characters is required.'}); return; }
    if (!window.confirm(`Confirm ${action.label.toLowerCase()} for ${record?.reference ?? 'this case'}?`)) return;
    setRunning(action.id); setFeedback(null);
    try {
      const auth = await getAuthHeader();
      if (!auth) throw new Error('No active Platform Owner session.');
      const response = await fetch(`/api/super-admin/cases/${encodeURIComponent(caseId)}`, {method:'PATCH',headers:{'Content-Type':'application/json',Authorization:auth},body:JSON.stringify({action:action.id,reason:normalizedReason || undefined})});
      const body = await response.json().catch(() => ({})) as {error?:string};
      if (!response.ok) throw new Error(body.error ?? 'Case action failed.');
      setReason(''); setFeedback({tone:'success',message:`${action.label} completed.`}); await load();
    } catch (cause) { setFeedback({tone:'danger',message:cause instanceof Error ? cause.message : 'Case action failed.'}); }
    finally { setRunning(null); }
  };

  return <ProtectedRoute allowedRoles={['owner']}>
    <PageContainer>
      <Link href="/super-admin/action-centre" className="text-sm font-medium text-primary hover:underline">? Platform Action Centre</Link>
      {loading ? <Alert><AlertDescription>Loading persistent case?</AlertDescription></Alert> : error || !record ? <Alert variant="destructive"><AlertDescription>{error ?? 'Platform case not found.'}</AlertDescription></Alert> : <>
        <PageHeader eyebrow={record.reference + ' \u00b7 ' + record.severity} title={record.title} description="Persistent Platform Owner exception case. The affected domain record remains authoritative." meta={<><StatusBadge tone={statusTone[record.status]}>{record.status.replace(/_/g,' ')}</StatusBadge>{readOnly && <StatusBadge tone="warning">Deploy Preview &middot; read only</StatusBadge>}</>} />
        {readOnly && <Alert><AlertDescription>Inspection only. Semantic lifecycle actions are disabled in Deploy Preview and also fail closed server-side.</AlertDescription></Alert>}
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Case record" description="Stable identity, lifecycle and affected entity." bodyClassName="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2"><DataField label="Severity" value={record.severity}/><DataField label="Status" value={record.status.replace(/_/g,' ')}/><DataField label="Source" value={record.source}/><DataField label="Case type" value={record.case_type}/><DataField label="Detected" value={when(record.detected_at)}/><DataField label="Updated" value={when(record.updated_at)}/><DataField label="Case ID" value={record.id}/><DataField label="Company ID" value={record.company_id ?? '\u2014'}/></div>
            {record.description && <div className="space-y-1 text-sm"><strong>Description</strong><div>{record.description}</div></div>}
            <div className="space-y-1 text-sm"><strong>Affected entity</strong><div><PlatformEntityLink entityType={entityType(record.entity_type)} entityId={record.entity_id}>{record.entity_label}</PlatformEntityLink></div><p className="text-muted-foreground">{record.entity_type} &middot; {record.entity_id}</p></div>
          </Panel>
          <Panel title="Semantic lifecycle actions" description="Only transitions valid for the current state are exposed." bodyClassName="space-y-3 p-4">
            {feedback && <Alert variant={feedback.tone === 'danger' ? 'destructive' : 'default'}><AlertDescription>{feedback.message}</AlertDescription></Alert>}
            {actions.some(action => action.requiresReason) && <label className="grid gap-2 text-sm font-medium">Operational reason<Textarea value={reason} onChange={event => setReason(event.target.value)} placeholder="Record the reason for this intervention." disabled={readOnly || Boolean(running)} /></label>}
            {actions.map(action => <Panel key={action.id} title={action.label} description={action.description} bodyClassName="p-3"><Button type="button" disabled={readOnly || Boolean(running)} onClick={() => void mutate(action)}>{running === action.id ? 'Working?' : action.label}</Button></Panel>)}
          </Panel>
        </div>
        <Panel title="Audit timeline" description="Append-only case lifecycle events with actor and reason evidence." actions={<span className="text-sm text-muted-foreground">{events.length} events</span>}>
          {events.length === 0 ? <WorkspaceEmptyState title="No case lifecycle events recorded." /> : <ol className="divide-y px-4">{events.map(event => <li className="space-y-1 py-3" key={event.id}><div className="flex flex-wrap justify-between gap-2"><span className="text-sm font-semibold capitalize">{event.event_type.replace(/_/g,' ')}</span><span className="text-sm text-muted-foreground">{when(event.created_at)}</span></div><div className="text-sm text-muted-foreground">by {event.actor_label}{event.reason ? ' \u00b7 ' + event.reason : ''}</div>{event.old_status || event.new_status ? <div className="text-sm text-primary">{event.old_status ?? '\u2014'} &rarr; {event.new_status ?? '\u2014'}</div> : null}</li>)}</ol>}
        </Panel>
      </>}
    </PageContainer>
  </ProtectedRoute>;
}

function DataField({label,value}:{label:string;value:string}) { return <div className="min-w-0 rounded-lg border bg-muted/50 p-3"><div className="text-xs font-medium uppercase text-muted-foreground">{label}</div><div className="mt-1 break-words text-sm font-medium">{value}</div></div>; }
