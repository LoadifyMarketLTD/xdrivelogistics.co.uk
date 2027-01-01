'use client';

import { useEffect, useMemo, useState } from 'react';
import { Settings2 } from 'lucide-react';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import {
  SuperAdminEmptyState, SuperAdminNotice, SuperAdminPage, SuperAdminPageHeader,
  SuperAdminSectionCard, SuperAdminUnavailableState,
} from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import { Button } from "../../../components/workspace/hercules/original/components/ui/button";
import { Input as OriginalInput } from "../../../components/workspace/hercules/original/components/ui/input";

type Setting = {
  key: string; label: string; value: string; type: 'text' | 'number' | 'boolean';
  category: 'Platform Identity' | 'Marketplace Rules' | 'Compliance' | 'Onboarding';
};

export default function Page() {
  const [settings, setSettings] = useState<Setting[]>([]);
  const [baseline,setBaseline]=useState<Record<string,string>>({});
  const dirty=settings.filter(row=>baseline[row.key]!==row.value);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reason,setReason]=useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = async () => {
    setLoading(true); setError(null);
    const auth = await getAuthHeader();
    if (!auth) { setError('Authentication session is unavailable.'); setLoading(false); return; }
    try {
      const response = await fetch('/api/super-admin/settings?section=global', { headers: { Authorization: auth }, cache: 'no-store' });
      const payload = await response.json().catch(() => ({})) as { settings?: Setting[] };
      if (!response.ok) { setSettings([]); setError('Platform settings service is currently unavailable.'); }
      else if(Array.isArray(payload.settings)){setSettings(payload.settings);setBaseline(Object.fromEntries(payload.settings.map((row:Setting)=>[row.key,row.value])));}else{setError('Registry response was incomplete.');}
    } catch { setSettings([]); setError('Platform settings service is currently unavailable.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const grouped = useMemo(() => {
    const map = new Map<string, Setting[]>();
    for (const setting of settings) map.set(setting.category, [...(map.get(setting.category) ?? []), setting]);
    return Array.from(map.entries());
  }, [settings]);
  const setValue = (key: string, value: string) => {
    setSettings((current) => current.map((setting) => setting.key === key ? { ...setting, value } : setting));
    setMessage(null);
  };

  const save = async () => {
    if(!dirty.length||saving||reason.trim().length<5)return;
    if (!settings.length) return;
    setSaving(true); setError(null); setMessage(null);
    const auth = await getAuthHeader();
    if (!auth) { setError('Authentication session is unavailable.'); setSaving(false); return; }
    try {
      const response = await fetch('/api/super-admin/settings', {
        method: 'PATCH', headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ section: 'global', reason: reason.trim(), settings: dirty.map(({ key, value }) => ({ key, value })) }),
      });
      const payload=await response.json().catch(()=>({})) as {success?:boolean;updated?:number;error?:string};
      if(!response.ok||payload.success!==true||payload.updated!==dirty.length){setError(payload.error??'Global settings write could not be verified.');return;}
      setBaseline(current=>({...current,...Object.fromEntries(dirty.map(row=>[row.key,row.value]))}));
      setReason('');
      setMessage('Global settings saved.');
    } catch { setError('Platform settings could not be saved right now.'); }
    finally { setSaving(false); }
  };

  return <ProtectedRoute allowedRoles={['owner']}>
    <SuperAdminPage>
      <SuperAdminPageHeader eyebrow="Platform" title="Global Settings" description="Platform-wide configuration defaults backed by the governed settings service." icon={<Settings2 size={20} aria-hidden="true" />} actions={<div style={{ display: 'flex', gap: 8 }}><Button type="button" size="lg" variant="secondary" onClick={() => void load()} disabled={loading || saving}>Refresh</Button><Button type="button" size="lg" variant="secondary" onClick={() => void save()} disabled={loading || saving || dirty.length===0 || reason.trim().length<5}>{saving ? 'Saving…' : 'Save'}</Button></div>} />
      {dirty.length>0 ? <label style={{display:"block",marginBottom:16,fontWeight:600}}>Reason for configuration change (required)<OriginalInput aria-label="Reason for configuration change" value={reason} onChange={event=>setReason(event.target.value)} disabled={saving} maxLength={5000} style={{display:"block", width:"100%", minHeight:44, marginTop:8}} /></label> : null}
      {error ? <SuperAdminUnavailableState title="Global settings unavailable" description={error} /> : null}
      {message ? <SuperAdminNotice tone="success">{message}</SuperAdminNotice> : null}
      {!error && loading ? <SuperAdminEmptyState title="Loading platform settings…" /> : null}
      {!loading && grouped.length === 0 ? <SuperAdminEmptyState title="No platform settings are available." description="No configuration data can be edited until the settings service returns a governed setting registry." /> : null}
      {!loading ? grouped.map(([category, entries]) => <SuperAdminSectionCard key={category} title={category} description={`${entries.length} governed setting(s)`}>
        <div style={{ display: 'grid', gap: 10 }}>
          {entries.map((setting) => <label key={setting.key} htmlFor={`setting-${setting.key}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%,220px),1fr))', gap: 12, alignItems: 'center', paddingBottom: 10, borderBottom: '1px solid #E5E7EB' }}>
            <span><strong>{setting.label}</strong><code style={{ display: 'block', overflowWrap: 'anywhere', marginTop: 3, color: '#4B5563', fontSize: 14, lineHeight: "20px", fontWeight: 400 }}>{setting.key}</code></span>
            <OriginalInput id={`setting-${setting.key}`} disabled={saving} value={setting.value} onChange={(event) => setValue(setting.key, event.target.value)} style={{minHeight: 44}} />
          </label>)}
        </div>
      </SuperAdminSectionCard>) : null}
    </SuperAdminPage>
  </ProtectedRoute>;
}
