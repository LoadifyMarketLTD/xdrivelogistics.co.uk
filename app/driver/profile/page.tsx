'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import { getMissingColumnFromError } from '../../../lib/supabaseSchemaCompat';
import { ActionButton, AlertBanner, StatusBadge } from '../../components/workspace/WorkspaceUI';

type DriverProfileRow = {
  id: string;
  company_id: string;
  display_name: string | null;
  phone: string | null;
  email: string | null;
  availability_status: 'available' | 'busy' | 'offline' | null;
  status: string | null;
};

const availabilityLabels: Record<'available' | 'busy' | 'offline', string> = {
  available: 'Available',
  busy: 'On a job',
  offline: 'Offline',
};

function getWorkspaceModeLabel(user: ReturnType<typeof useAuth>['user']) {
  if (!user) return 'Driver workspace';
  if (user.ownerDriverExecutionMode) return 'Owner account · driver execution';
  if (user.ownerDriverWorkspace) return 'Owner-driver workspace';
  if (user.canAccessDriverMode) return 'Driver mode enabled';
  return 'Driver workspace';
}

export default function DriverProfilePage() {
  const { user } = useAuth();
  const router = useRouter();
  const driverId = typeof user?.driverId === 'string' ? user.driverId.trim() : '';

  const [driver, setDriver] = useState<DriverProfileRow | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadProfile = useCallback(async () => {
    if (!driverId || !isSupabaseConfigured) {
      setDriver(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    const primary = await supabase
      .from('drivers')
      .select('id, company_id, display_name, phone, email, availability_status, status')
      .eq('id', driverId)
      .maybeSingle();

    let row = primary.data as DriverProfileRow | null;
    if (primary.error && getMissingColumnFromError(primary.error, 'drivers') !== null) {
      const fallback = await supabase
        .from('drivers')
        .select('id, company_id, display_name, phone, email, status')
        .eq('id', driverId)
        .maybeSingle();
      if (fallback.error) {
        setError('Your driver profile could not be loaded.');
        setLoading(false);
        return;
      }
      row = (fallback.data as DriverProfileRow | null) ?? null;
    } else if (primary.error) {
      setError('Your driver profile could not be loaded.');
      setLoading(false);
      return;
    }

    setDriver(row);
    setDisplayName(row?.display_name ?? '');
    setPhone(row?.phone ?? '');
    setLoading(false);
  }, [driverId]);

  useEffect(() => { void loadProfile(); }, [loadProfile]);

  const availabilityLabel = useMemo(() => {
    const status = driver?.availability_status;
    return status ? availabilityLabels[status] : 'Not set';
  }, [driver?.availability_status]);

  const handleSave = async () => {
    if (!driverId || !isSupabaseConfigured) return;
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (sessionError || !token) throw new Error('Your session has expired. Please sign in again.');

      const response = await fetch('/api/driver/profile', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName, phone }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Your profile changes could not be saved.');

      setSuccess('Profile details updated.');
      await loadProfile();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your profile changes could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const workspaceMode = getWorkspaceModeLabel(user);
  const contactEmail = driver?.email ?? user?.email ?? 'Not available';
  const companyLinked = Boolean(driver?.company_id ?? user?.companyId);
  const driverLinked = Boolean(driver?.id ?? user?.driverId);
  const availabilityTone = driver?.availability_status === 'available' ? 'green' : driver?.availability_status === 'busy' ? 'orange' : 'grey';

  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <PageContainer><PageHeader registerHeader title={driver?.display_name ?? user?.email ?? 'Driver'} description="Manage driver identity, account status and operational records from one compact account workspace." meta={<StatusBadge value={availabilityLabel} tone={availabilityTone} />} />
        {error && <AlertBanner tone="danger">{error}</AlertBanner>}
        {success && <AlertBanner tone="success">{success}</AlertBanner>}

        <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3 [&>div]:flex [&>div]:flex-col [&_span]:text-xs [&_span]:text-muted-foreground" aria-label="Account status">
          <div><span>Workspace</span><strong>{workspaceMode}</strong></div>
          <div><span>Company connection</span><strong>{companyLinked ? 'Linked' : 'Not linked'}</strong></div>
          <div><span>Driver profile</span><strong>{driverLinked ? 'Active record' : 'Not linked'}</strong></div>
        </div>

        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section className="rounded-xl border bg-card" id="driver-account-profile">
            <div className="border-b px-4 py-3 text-sm font-semibold">My Profile</div>
            {loading ? (
              <div className="grid gap-3 p-4 sm:grid-cols-2 [&>div]:flex [&>div]:flex-col [&_span]:text-xs [&_span]:text-muted-foreground"><div><span>Status</span><strong>Loading profile…</strong></div></div>
            ) : (
              <>
                <div className="grid gap-3 p-4 sm:grid-cols-2 [&>div]:flex [&>div]:flex-col [&_span]:text-xs [&_span]:text-muted-foreground">
                  <div><span>Email</span><strong>{contactEmail}</strong></div>
                  <div><span>Role</span><strong>Driver</strong></div>
                  <div><span>Account status</span><strong>{driver?.status ?? 'Unknown'}</strong></div>
                  <div><span>Availability</span><strong><StatusBadge value={availabilityLabel} tone={availabilityTone} /></strong></div>
                </div>
                <div className="grid gap-3 p-4 [&>label]:grid [&>label]:gap-1 [&>label]:text-sm [&>label]:font-medium">
                  <label>Display name<Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Driver name" /></label>
                  <label>Phone<Input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Contact number" /></label>
                  <div className="flex flex-wrap justify-end gap-2">
                    <ActionButton tone="secondary" onClick={() => router.push('/driver/change-password')}>Security</ActionButton>
                    <ActionButton tone="primary" onClick={() => void handleSave()} disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</ActionButton>
                  </div>
                </div>
              </>
            )}
          </section>

          <section className="rounded-xl border bg-card">
            <div className="border-b px-4 py-3 text-sm font-semibold">Operational records</div>
            <div className="space-y-3 p-4">
              <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-left text-sm hover:bg-muted [&_span]:flex [&_span]:flex-col [&_small]:text-muted-foreground" onClick={() => router.push('/driver/availability')}>
                <span><strong>Availability & matching</strong><small>Current state: {availabilityLabel}</small></span><span aria-hidden="true">→</span>
              </button>
              <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-left text-sm hover:bg-muted [&_span]:flex [&_span]:flex-col [&_small]:text-muted-foreground" onClick={() => router.push('/driver/vehicles')}>
                <span><strong>Vehicle</strong><small>Assigned and canonical active-vehicle identity signals</small></span><span aria-hidden="true">→</span>
              </button>
              <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-left text-sm hover:bg-muted [&_span]:flex [&_span]:flex-col [&_small]:text-muted-foreground" onClick={() => router.push('/driver/documents')}>
                <span><strong>Documents & compliance</strong><small>Maintain driver document records</small></span><span aria-hidden="true">→</span>
              </button>
              <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-left text-sm hover:bg-muted [&_span]:flex [&_span]:flex-col [&_small]:text-muted-foreground" onClick={() => router.push('/driver/finance')}>
                <span><strong>Finance</strong><small>Invoices, earnings and payment records</small></span><span aria-hidden="true">→</span>
              </button>
            </div>
          </section>
        </div>
      </PageContainer>
    </ProtectedRoute>
  );
}
