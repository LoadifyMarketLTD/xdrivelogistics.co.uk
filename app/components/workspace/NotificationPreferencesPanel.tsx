'use client';

import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '../AuthContext';
import { supabase } from '../../../lib/supabaseClient';
import Panel from './hercules/original/components/panel';
import { Button } from './hercules/original/components/ui/button';
import { Label } from './hercules/original/components/ui/label';
import { Switch } from './hercules/original/components/ui/switch';
import './hercules/original/hercules-source-scoped.css';

type EventClass = 'operational' | 'marketplace' | 'finance' | 'account';
type PreferenceRow = {
  event_class: EventClass;
  in_app_enabled: boolean;
  email_enabled: boolean;
};

const DEFINITIONS: Array<{ id: EventClass; label: string; description: string }> = [
  { id: 'operational', label: 'Operational', description: 'Assignments, POD, tracking and booking execution updates.' },
  { id: 'marketplace', label: 'Marketplace', description: 'Load alerts, quote outcomes and carrier invitations.' },
  { id: 'finance', label: 'Finance', description: 'Invoice creation, disputes, payments and finance events.' },
  { id: 'account', label: 'Account', description: 'Onboarding, membership and account administration.' },
];

const defaults = () => Object.fromEntries(DEFINITIONS.map(({ id }) => [id, { inApp: true, email: true }])) as Record<EventClass, { inApp: boolean; email: boolean }>;

export default function NotificationPreferencesPanel({ driverMode = false }: { driverMode?: boolean }) {
  const { user } = useAuth();
  const [values, setValues] = useState(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) { setLoading(false); return; }
    setLoading(true); setError(''); setLoadFailed(false);
    const { data, error: loadError } = await supabase
      .from('user_notification_preferences')
      .select('event_class,in_app_enabled,email_enabled')
      .eq('user_id', user.id);
    if (loadError) {
      setError('Notification preferences could not be loaded.');
      setLoadFailed(true);
      setLoading(false);
      return;
    }
    const next = defaults();
    for (const row of (data ?? []) as PreferenceRow[]) {
      if (row.event_class in next) next[row.event_class] = { inApp: row.in_app_enabled, email: row.email_enabled };
    }
    setValues(next);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!user?.id || loadFailed) return;
    setSaving(true); setError(''); setNotice('');
    const now = new Date().toISOString();
    const rows = DEFINITIONS.map(({ id }) => ({
      user_id: user.id,
      event_class: id,
      in_app_enabled: values[id].inApp,
      email_enabled: values[id].email,
      updated_at: now,
    }));
    const { error: saveError } = await supabase
      .from('user_notification_preferences')
      .upsert(rows, { onConflict: 'user_id,event_class' });
    setSaving(false);
    if (saveError) {
      setError('Notification preferences could not be saved.');
      return;
    }
    setNotice('Notification preferences saved.');
  };

  const toggle = (id: EventClass, channel: 'inApp' | 'email', checked: boolean) =>
    setValues((current) => ({ ...current, [id]: { ...current[id], [channel]: checked } }));

  return (
    <div className="hercules-original-surface">
      <Panel title="Notifications" description="Choose which updates reach your XDrive inbox and your email." bodyClassName="divide-y">
        {loading ? <p role="status" className="p-6 text-center text-sm text-muted-foreground">Loading notification preferences…</p> : DEFINITIONS.map((definition) => (
          <div key={definition.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div className="min-w-48 flex-1">
              <p className="font-medium">{definition.label}</p>
              <p className="text-xs text-muted-foreground">{definition.description}</p>
            </div>
            <Label className="cursor-pointer gap-2 text-xs"><Switch size="sm" checked={values[definition.id].inApp} onCheckedChange={(checked) => toggle(definition.id, 'inApp', checked)} />In-app</Label>
            <Label className="cursor-pointer gap-2 text-xs"><Switch size="sm" checked={values[definition.id].email} onCheckedChange={(checked) => toggle(definition.id, 'email', checked)} />Email</Label>
          </div>
        ))}
        {driverMode ? <p className="px-4 py-3 text-xs text-muted-foreground">Load Alert push notifications are managed separately in your Load Alert preferences.</p> : null}
        <div className="flex flex-wrap items-center justify-end gap-3 px-4 py-3">
          {error ? <p role="alert" className="flex-1 text-sm text-destructive">{error}</p> : null}
          {notice ? <p role="status" className="flex-1 text-sm text-xd-deep-green">{notice}</p> : null}
          <Button size="sm" disabled={saving || loading || loadFailed} onClick={() => void save()}>{saving ? 'Saving…' : 'Save preferences'}</Button>
        </div>
      </Panel>
    </div>
  );
}
