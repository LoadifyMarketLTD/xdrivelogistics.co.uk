'use client';

import { useCallback, useEffect, useState } from 'react';

import { supabase } from '../../../lib/supabaseClient';
import Panel from './hercules/original/components/panel';
import {Button} from './hercules/original/components/ui/button';
import {NativeSelect} from './hercules/original/components/ui/native-select';
import {Input} from './hercules/original/components/ui/input';
import {Textarea} from './hercules/original/components/ui/textarea';
import StatusBadge from './hercules/original/components/status-badge';
import {AlertBanner, EmptyState} from './WorkspaceUI';

type ExceptionRow = {
  id: string;
  job_id: string;
  company_id: string;
  category: string;
  severity: 'info' | 'warning' | 'critical';
  status: 'open' | 'monitoring' | 'resolved';
  description: string;
  occurred_at: string;
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
};

const CATEGORIES = [
  ['delay', 'Delay'],
  ['breakdown', 'Breakdown'],
  ['collection_failed', 'Collection failed'],
  ['delivery_failed', 'Delivery failed'],
  ['damage', 'Damage'],
  ['access_issue', 'Access issue'],
  ['customer_unavailable', 'Customer unavailable'],
  ['vehicle_issue', 'Vehicle issue'],
  ['other', 'Other'],
] as const;

const human = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const when = (value: string | null | undefined) => value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';

export function JobOperationalExceptionsPanel({ jobId, companyId }: { jobId: string; companyId: string | null | undefined }) {
  const [rows, setRows] = useState<ExceptionRow[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number][0]>('delay');
  const [severity, setSeverity] = useState<'info' | 'warning' | 'critical'>('warning');
  const [description, setDescription] = useState('');
  const [resolutionNote, setResolutionNote] = useState<Record<string, string>>({});

  const token = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }, []);

  const load = useCallback(async () => {
    if (!companyId) { setRows([]); setCanManage(false); setLoading(false); return; }
    setLoading(true);
    setError('');
    const accessToken = await token();
    if (!accessToken) { setLoading(false); setError('Session expired.'); return; }
    const response = await fetch(`/api/workspace/jobs/${encodeURIComponent(jobId)}/exceptions?companyId=${encodeURIComponent(companyId)}`, { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' });
    const payload = await response.json().catch(() => ({})) as { exceptions?: ExceptionRow[]; canManage?: boolean; error?: string };
    setLoading(false);
    if (!response.ok) { setError(payload.error ?? 'Operational exceptions could not be loaded.'); return; }
    setRows(payload.exceptions ?? []);
    setCanManage(payload.canManage === true);
  }, [companyId, jobId, token]);

  useEffect(() => { void load(); }, [load]);

  const report = async () => {
    if (!companyId || description.trim().length < 5) return;
    setWorking(true); setError('');
    const accessToken = await token();
    if (!accessToken) { setWorking(false); setError('Session expired.'); return; }
    const response = await fetch(`/api/workspace/jobs/${encodeURIComponent(jobId)}/exceptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId, category, severity, description: description.trim() }),
    });
    const payload = await response.json().catch(() => ({})) as { error?: string };
    setWorking(false);
    if (!response.ok) { setError(payload.error ?? 'Operational exception could not be recorded.'); return; }
    setDescription('');
    await load();
  };

  const update = async (row: ExceptionRow, action: 'monitor' | 'resolve' | 'reopen') => {
    if (!companyId) return;
    setWorking(true); setError('');
    const accessToken = await token();
    if (!accessToken) { setWorking(false); setError('Session expired.'); return; }
    const response = await fetch(`/api/workspace/jobs/${encodeURIComponent(jobId)}/exceptions`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId, exceptionId: row.id, action, resolutionNote: resolutionNote[row.id]?.trim() || null }),
    });
    const payload = await response.json().catch(() => ({})) as { error?: string };
    setWorking(false);
    if (!response.ok) { setError(payload.error ?? 'Operational exception could not be updated.'); return; }
    await load();
  };

  return <Panel bodyClassName="space-y-4 p-4">
    <AlertBanner tone="warning"><strong>Operational exceptions are not commercial disputes.</strong> Use this register for execution events such as delay, breakdown, failed collection/delivery, damage or access problems. Use the Dispute tab only for a formal commercial disagreement.</AlertBanner>
    {error && <AlertBanner tone="danger">{error}</AlertBanner>}
    {canManage && <Panel title="Report operational exception" bodyClassName="space-y-3 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-medium">CATEGORY<NativeSelect className="w-full" value={category} onChange={event=>setCategory(event.target.value as typeof category)}>{CATEGORIES.map(([value,label])=><option key={value} value={value}>{label}</option>)}</NativeSelect></label>
        <label className="grid gap-2 text-sm font-medium">SEVERITY<NativeSelect className="w-full" value={severity} onChange={event=>setSeverity(event.target.value as typeof severity)}><option value="info">Info</option><option value="warning">Warning</option><option value="critical">Critical</option></NativeSelect></label>
      </div>
      <label className="grid gap-2 text-sm font-medium">WHAT HAPPENED<Textarea rows={3} maxLength={2000} value={description} onChange={event=>setDescription(event.target.value)} placeholder="Operational facts only; commercial claims belong in Disputes."/></label>
      <Button variant="commercial" disabled={working || description.trim().length < 5} onClick={()=>void report()}>{working?'Saving?':'Report Exception'}</Button>
    </Panel>}
    {loading?<EmptyState compact title="Loading operational exceptions?"/>:rows.length?<div className="space-y-3">{rows.map(row=><Panel key={row.id} title={human(row.category)} bodyClassName="space-y-3 p-3" actions={<div className="flex flex-wrap items-center gap-2"><StatusBadge tone={row.severity==='critical'?'danger':row.severity==='warning'?'warning':'info'}>{human(row.severity)}</StatusBadge><StatusBadge tone={row.status==='resolved'?'success':row.status==='monitoring'?'warning':'danger'}>{human(row.status)}</StatusBadge></div>}>
      <p className="text-xs text-muted-foreground">{when(row.occurred_at)}</p><p className="whitespace-pre-wrap text-sm">{row.description}</p>
      {row.resolution_note&&<p className="text-xs text-muted-foreground">Resolution / note: {row.resolution_note}</p>}
      {canManage&&<div className="space-y-2"><Input value={resolutionNote[row.id]??''} onChange={event=>setResolutionNote(current=>({...current,[row.id]:event.target.value}))} placeholder="Resolution / monitoring note (optional)" maxLength={2000}/><div className="flex flex-wrap gap-2">{row.status==='open'&&<Button variant="secondary" disabled={working} onClick={()=>void update(row,'monitor')}>Monitor</Button>}{row.status!=='resolved'?<Button variant="positive" disabled={working} onClick={()=>void update(row,'resolve')}>Resolve</Button>:<Button variant="secondary" disabled={working} onClick={()=>void update(row,'reopen')}>Reopen</Button>}</div></div>}
    </Panel>)}</div>:<EmptyState compact title="No operational exceptions recorded" description="A clean exception register is separate from the formal Disputes register."/>}
  </Panel>;
}
