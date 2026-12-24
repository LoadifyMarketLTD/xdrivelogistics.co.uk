'use client';



import { FormEvent, useCallback, useEffect, useState } from 'react';

import ProtectedRoute from '../../../components/ProtectedRoute';
import { useAuth } from '../../../components/AuthContext';
import { useAdminCompanyContext } from '../../_hooks/useAdminCompanyContext';
import { getAccessToken } from '../../_lib/getAccessToken';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import DataTable from '../../../components/workspace/hercules/original/components/data-table';
import StatusBadge from '../../../components/workspace/hercules/original/components/status-badge';
import { Button } from '../../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../../components/workspace/hercules/original/components/ui/input';
import { Alert, AlertDescription } from '../../../components/workspace/hercules/original/components/ui/alert';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';

type ManagerRow = {
  id: string;
  user_id: string | null;
  invited_email: string | null;
  role_in_company: string;
  status: string;
  created_at: string | null;
};

export default function FleetManagersPage() {
  const { user } = useAuth();
  const { companyId, companyResolved, companyError } = useAdminCompanyContext();
  const canManage = user?.membershipRole === 'owner' || user?.membershipRole === 'admin';
  const [roster, setRoster] = useState<{companyId:string|null;rows:ManagerRow[]}>({companyId:null,rows:[]});
  const managers = canManage && companyResolved && companyId && user?.companyId === companyId && roster.companyId === companyId ? roster.rows : [];
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ displayName: '', email: '', phone: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!companyResolved) return;
    if (!companyId || !canManage) {
      setRoster({companyId:null,rows:[]});
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const { accessToken, error: tokenError } = await getAccessToken();
      if (!accessToken) {
        setError(tokenError ?? 'Session expired. Sign in again.');
        return;
      }
      const response = await fetch(`/api/admin/fleet/managers?companyId=${encodeURIComponent(companyId)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => ({})) as { managers?: ManagerRow[]; error?: string };
      if (!response.ok) {
        setError(payload.error ?? 'Fleet Managers could not be loaded.');
        return;
      }
      setRoster({companyId,rows:payload.managers ?? []});
    } finally {
      setLoading(false);
    }
  }, [canManage, companyId, companyResolved]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!companyId || user?.companyId !== companyId || !canManage || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { accessToken, error: tokenError } = await getAccessToken();
      if (!accessToken) {
        setError(tokenError ?? 'Session expired. Sign in again.');
        return;
      }
      const response = await fetch('/api/admin/fleet/managers', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          companyId,
          displayName: form.displayName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || null,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string; inviteSent?: boolean };
      if (!response.ok) {
        setError(payload.error ?? 'Fleet Manager could not be added.');
        return;
      }
      setNotice(payload.inviteSent ? 'Fleet Manager invited.' : 'Existing account linked as Fleet Manager.');
      setForm({ displayName: '', email: '', phone: '' });
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="hercules-original-surface"><PageContainer><PageHeader title="Fleet Managers" eyebrow="Fleet administration" description="Delegate fleet allocation, drivers, vehicles, live positions, returns, compliance and operational finance visibility without company-owner controls." />

          {companyError ? <Alert><AlertDescription>{companyError}</AlertDescription></Alert> : null}
          {!canManage && companyResolved ? <Alert><AlertDescription>Only company owners and admins can add or manage Fleet Manager accounts.</AlertDescription></Alert> : null}
          {error ? <Alert><AlertDescription>{error}</AlertDescription></Alert> : null}
          {notice ? <Alert><AlertDescription>{notice}</AlertDescription></Alert> : null}

          {canManage ? (
            <form onSubmit={submit} className="flex flex-wrap items-center gap-3">
              <Input placeholder="Full name" value={form.displayName} onChange={(e) => setForm((current) => ({ ...current, displayName: e.target.value }))} required />
              <Input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm((current) => ({ ...current, email: e.target.value }))} required />
              <Input placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm((current) => ({ ...current, phone: e.target.value }))} />
              <Button type="submit" disabled={saving || !companyId}>
                {saving ? 'Adding…' : 'Add Fleet Manager'}
              </Button>
            </form>
          ) : null}

          <Panel title="Fleet Manager roster"><DataTable<ManagerRow>
                columns={[
                  { key: 'email', header: 'Email', cell: (manager) => <strong>{manager.invited_email ?? '—'}</strong> },
                  { key: 'role', header: 'Role', cell: () => 'Fleet Manager' },
                  { key: 'status', header: 'Status', cell: (manager) => <StatusBadge tone="neutral">{manager.status}</StatusBadge> },
                  { key: 'account', header: 'Account', cell: (manager) => manager.user_id ? 'Linked' : 'Pending' },
                  { key: 'created', header: 'Created', cell: (manager) => manager.created_at ? new Date(manager.created_at).toLocaleDateString('en-GB') : '—' },
                ]}
                rows={managers}
                rowKey={(manager) => manager.id}

                emptyTitle={loading || error || !canManage || !companyResolved ? "Roster unavailable or loading" : "No Fleet Managers have been added yet"}
              />
            </Panel></PageContainer></div>
    </ProtectedRoute>
  );
}
