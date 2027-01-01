'use client';

import { useEffect, useMemo, useState } from 'react';
import { Flag } from 'lucide-react';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import {
  SuperAdminEmptyState, SuperAdminMetricCard, SuperAdminMetricGrid, SuperAdminNotice,
  SuperAdminPage, SuperAdminPageHeader, SuperAdminSectionCard, SuperAdminStatusBadge,
  SuperAdminUnavailableState,
} from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import { Button } from "../../../components/workspace/hercules/original/components/ui/button";
import { Input as OriginalInput } from "../../../components/workspace/hercules/original/components/ui/input";

type FeatureFlag = {
  key: string; label: string; description: string;
  category: 'Marketplace' | 'Operations' | 'Finance' | 'Compliance' | 'Platform' | 'Governance';
  enabled: boolean;
};

const categories: FeatureFlag['category'][] = ['Marketplace', 'Operations', 'Finance', 'Compliance', 'Platform', 'Governance'];

export default function Page() {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [baseline,setBaseline]=useState<Record<string,boolean>>({});
  const dirty=flags.filter(row=>baseline[row.key]!==row.enabled);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reason,setReason]=useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = async () => {
    setLoading(true); setError(null);
    const auth = await getAuthHeader();
    if (!auth) { setError('No active Platform Owner session.'); setLoading(false); return; }
    try {
      const response = await fetch('/api/super-admin/settings?section=feature-flags', { headers: { Authorization: auth }, cache: 'no-store' });
      const payload = await response.json().catch(() => ({})) as { flags?: FeatureFlag[] };
      if (!response.ok) { setFlags([]); setError('Feature flag service is currently unavailable.'); }
      else if(Array.isArray(payload.flags)){setFlags(payload.flags);setBaseline(Object.fromEntries(payload.flags.map((row:FeatureFlag)=>[row.key,row.enabled])));}else{setError('Registry response was incomplete.');}
    } catch { setFlags([]); setError('Feature flag service is currently unavailable.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const summary = useMemo(() => categories.map((category) => {
    const rows = flags.filter((flag) => flag.category === category);
    return { category, total: rows.length, enabled: rows.filter((flag) => flag.enabled).length };
  }), [flags]);
  const setEnabled = (key: string, enabled: boolean) => {
    setFlags((current) => current.map((flag) => flag.key === key ? { ...flag, enabled } : flag));
    setMessage(null);
  };

  const save = async () => {
    if(!dirty.length||saving||reason.trim().length<5)return;
    setSaving(true); setError(null); setMessage(null);
    const auth = await getAuthHeader();
    if (!auth) { setError('No active Platform Owner session.'); setSaving(false); return; }
    try {
      const response = await fetch('/api/super-admin/settings', {
        method: 'PATCH', headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ section: 'feature-flags', reason: reason.trim(), flags: dirty.map(({ key, enabled }) => ({ key, enabled })) }),
      });
      const payload=await response.json().catch(()=>({})) as {success?:boolean;updated?:number;error?:string};
      if(!response.ok||payload.success!==true||payload.updated!==dirty.length){setError(payload.error??'Feature flags write could not be verified.');return;}
      setBaseline(current=>({...current,...Object.fromEntries(dirty.map(row=>[row.key,row.enabled]))}));
      setReason('');
      setMessage('Feature flags saved.');
    } catch { setError('Feature flags could not be saved right now.'); }
    finally { setSaving(false); }
  };

  return <ProtectedRoute allowedRoles={['owner']}>
    <SuperAdminPage>
      <SuperAdminPageHeader eyebrow="Platform" title="Feature Flags" description="Governed module switches. Changes use the existing Platform Owner settings mutation and preserve current authorization." icon={<Flag size={20} aria-hidden="true" />} actions={<div style={{ display: 'flex', gap: 8 }}><Button type="button" size="lg" variant="secondary" onClick={() => void load()} disabled={loading || saving}>Refresh</Button><Button type="button" size="lg" variant="secondary" onClick={() => void save()} disabled={loading || saving || dirty.length===0 || reason.trim().length<5}>{saving ? 'Saving…' : 'Save'}</Button></div>} />
      {dirty.length>0 ? <label style={{display:"block",marginBottom:16,fontWeight:600}}>Reason for configuration change (required)<OriginalInput aria-label="Reason for configuration change" value={reason} onChange={event=>setReason(event.target.value)} disabled={saving} maxLength={5000} style={{display:"block", width:"100%", minHeight:44, marginTop:8}} /></label> : null}
      {error ? <SuperAdminUnavailableState title="Feature flags unavailable" description={error} /> : null}
      {message ? <SuperAdminNotice tone="success">{message}</SuperAdminNotice> : null}
      {!error ? <SuperAdminMetricGrid>
        {summary.map((item) => <SuperAdminMetricCard key={item.category} label={item.category} value={loading ? '—' : `${item.enabled}/${item.total}`} note="enabled" tone="info" />)}
      </SuperAdminMetricGrid> : null}
      {!error && loading ? <SuperAdminEmptyState title="Loading feature flags…" /> : null}
      {!loading && flags.length === 0 ? <SuperAdminEmptyState title="No feature flags are available." /> : null}
      {!loading ? <SuperAdminSectionCard title="Governed feature registry" description="Enable or disable only flags returned by the canonical settings service.">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: 10 }}>
          {flags.map((flag) => <article key={flag.key} style={{ border: '1px solid #E5E7EB', borderRadius: 8, padding: 12, background: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
              <div><strong>{flag.label}</strong><code style={{ display: 'block', overflowWrap: 'anywhere', marginTop: 3, color: '#4B5563', fontSize: 14, lineHeight: "20px", fontWeight: 400 }}>{flag.key}</code></div>
              <SuperAdminStatusBadge label={flag.enabled ? 'Enabled' : 'Disabled'} tone={flag.enabled ? 'success' : 'neutral'} />
            </div>
            <p style={{ color: '#4B5563', fontSize: 14, lineHeight: "20px", fontWeight: 400 }}>{flag.description}</p>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderTop: '1px solid #E5E7EB', paddingTop: 10 }}>
              <span><SuperAdminStatusBadge label={flag.category} tone="info" /></span>
              <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 14, lineHeight: "20px", fontWeight: 400 }}><input type="checkbox" disabled={saving} checked={flag.enabled} onChange={(event) => setEnabled(flag.key, event.target.checked)} /> {flag.enabled ? 'On' : 'Off'}</span>
            </label>
          </article>)}
        </div>
      </SuperAdminSectionCard> : null}
    </SuperAdminPage>
  </ProtectedRoute>;
}
