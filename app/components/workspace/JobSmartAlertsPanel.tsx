'use client';

import { useEffect, useState } from 'react';

import { supabase } from '../../../lib/supabaseClient';
import Panel from './hercules/original/components/panel';
import {Button} from './hercules/original/components/ui/button';
import {Switch} from './hercules/original/components/ui/switch';
import {NativeSelect} from './hercules/original/components/ui/native-select';
import {Field, FieldLabel} from './hercules/original/components/ui/field';
import { AlertBanner } from './WorkspaceUI';

type SmartAlertPreferences = {
  enabled: boolean;
  pickupProximityEnabled: boolean;
  deliveryProximityEnabled: boolean;
  pickupRadiusMiles: 1 | 2 | 5 | 10;
  deliveryRadiusMiles: 1 | 2 | 5 | 10;
  onSitePickupEnabled: boolean;
  loadedEnabled: boolean;
  onSiteDeliveryEnabled: boolean;
  podSubmittedEnabled: boolean;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
};

const DEFAULTS: SmartAlertPreferences = {
  enabled: true,
  pickupProximityEnabled: true,
  deliveryProximityEnabled: true,
  pickupRadiusMiles: 1,
  deliveryRadiusMiles: 1,
  onSitePickupEnabled: true,
  loadedEnabled: true,
  onSiteDeliveryEnabled: true,
  podSubmittedEnabled: true,
  inAppEnabled: true,
  emailEnabled: false,
  pushEnabled: false,
};

const radiusOptions = [1, 2, 5, 10] as const;

export function JobSmartAlertsPanel({ jobId }: { jobId: string }) {
  const [preferences, setPreferences] = useState<SmartAlertPreferences>(DEFAULTS);
  const [canManage, setCanManage] = useState(false);
  const [loadedJobId, setLoadedJobId] = useState<string|null>(null);
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setLoadedJobId(null);
      setCanManage(false);
      setConfigured(false);
      setMessage('');
      try {
        const { data: session } = await supabase.auth.getSession();
        const token = session.session?.access_token;
        if (!token) throw new Error('Session expired.');
        const response = await fetch(`/api/workspace/jobs/${encodeURIComponent(jobId)}/smart-alerts`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const payload = await response.json().catch(() => ({})) as {
          preferences?: SmartAlertPreferences;
          canManage?: boolean;
          configured?: boolean;
          error?: string;
        };
        if (!response.ok || !payload.preferences) throw new Error(payload.error || 'Smart Alerts could not be loaded.');
        if (!cancelled) {
          setPreferences(payload.preferences);
          setCanManage(payload.canManage === true);
          setConfigured(payload.configured === true);
          setLoadedJobId(jobId);
        }
      } catch (reason) {
        if (!cancelled) setMessage(reason instanceof Error ? reason.message : 'Smart Alerts could not be loaded.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [jobId]);

  const save = async () => {
    if (!canManage || loadedJobId !== jobId || saving) return;
    setSaving(true);
    setMessage('');
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error('Session expired.');
      const response = await fetch(`/api/workspace/jobs/${encodeURIComponent(jobId)}/smart-alerts`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(preferences),
      });
      const payload = await response.json().catch(() => ({})) as {
        preferences?: SmartAlertPreferences;
        error?: string;
      };
      if (!response.ok || !payload.preferences) throw new Error(payload.error || 'Smart Alerts could not be saved.');
      setPreferences(payload.preferences);
      setConfigured(true);
      setMessage('Smart / Pro Alerts saved.');
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Smart Alerts could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Panel title="Smart / Pro Alerts" bodyClassName="p-4"><p role="status" className="text-sm text-muted-foreground">Loading Smart / Pro Alerts...</p></Panel>;
  if (loadedJobId !== jobId) return <Panel title="Smart / Pro Alerts" bodyClassName="p-4"><AlertBanner tone="warning">{message || 'Smart Alerts preferences are unavailable.'}</AlertBanner></Panel>;
  const checkbox = (label: string, key: keyof Pick<SmartAlertPreferences, 'pickupProximityEnabled' | 'deliveryProximityEnabled' | 'onSitePickupEnabled' | 'loadedEnabled' | 'onSiteDeliveryEnabled' | 'podSubmittedEnabled' | 'inAppEnabled' | 'emailEnabled' | 'pushEnabled'>) => {
    const id = 'smart-alert-'+jobId+'-'+key;
    return <Field orientation="horizontal" className="justify-between"><FieldLabel htmlFor={id}>{label}</FieldLabel><Switch id={id} checked={Boolean(preferences[key])} disabled={!canManage || saving} onCheckedChange={checked=>setPreferences(current=>({...current,[key]:checked}))}/></Field>;
  };
  return <Panel title="Smart / Pro Alerts" description={configured?'Configured for this booking':'Using recommended defaults'} bodyClassName="space-y-4 p-4" actions={<Field orientation="horizontal"><FieldLabel htmlFor={'smart-alert-'+jobId+'-enabled'}>Enabled</FieldLabel><Switch id={'smart-alert-'+jobId+'-enabled'} checked={preferences.enabled} disabled={!canManage||saving} onCheckedChange={checked=>setPreferences(current=>({...current,enabled:checked}))}/></Field>}>
    <div className="grid gap-3 sm:grid-cols-2">
      <Panel title="Pickup proximity" bodyClassName="space-y-3 p-3">{checkbox('Notify near pickup','pickupProximityEnabled')}<NativeSelect aria-label="Pickup radius" className="w-full" value={preferences.pickupRadiusMiles} disabled={!canManage||saving||!preferences.pickupProximityEnabled} onChange={event=>setPreferences(current=>({...current,pickupRadiusMiles:Number(event.target.value) as 1|2|5|10}))}>{radiusOptions.map(radius=><option key={radius} value={radius}>{radius} mile{radius===1?'':'s'}</option>)}</NativeSelect></Panel>
      <Panel title="Delivery proximity" bodyClassName="space-y-3 p-3">{checkbox('Notify near delivery','deliveryProximityEnabled')}<NativeSelect aria-label="Delivery radius" className="w-full" value={preferences.deliveryRadiusMiles} disabled={!canManage||saving||!preferences.deliveryProximityEnabled} onChange={event=>setPreferences(current=>({...current,deliveryRadiusMiles:Number(event.target.value) as 1|2|5|10}))}>{radiusOptions.map(radius=><option key={radius} value={radius}>{radius} mile{radius===1?'':'s'}</option>)}</NativeSelect></Panel>
      <Panel title="Milestones" bodyClassName="space-y-3 p-3">{checkbox('On site pickup','onSitePickupEnabled')}{checkbox('Loaded','loadedEnabled')}{checkbox('On site delivery','onSiteDeliveryEnabled')}{checkbox('POD submitted','podSubmittedEnabled')}</Panel>
      <Panel title="Delivery channels" bodyClassName="space-y-3 p-3">{checkbox('In-app','inAppEnabled')}{checkbox('Email','emailEnabled')}{checkbox('Push','pushEnabled')}</Panel>
    </div>
    {message&&<AlertBanner tone={message.includes('saved')?'success':'warning'}>{message}</AlertBanner>}
    {canManage?<div className="flex justify-end"><Button variant="positive" disabled={saving} onClick={()=>void save()}>{saving?'Saving...':'Save Smart Alerts'}</Button></div>:<p className="text-xs text-muted-foreground">View only. Smart Alerts are managed by the booking owner company.</p>}
  </Panel>;
}
