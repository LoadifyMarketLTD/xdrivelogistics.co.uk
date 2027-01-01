'use client';

import { FormEvent, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { supabase } from '../../../lib/supabaseClient';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { ActionButton, AlertBanner } from '../../components/workspace/WorkspaceUI';

export default function DriverChangePasswordPage() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const guidance = useMemo(() => {
    if (user?.mustChangePassword) return 'You must set a new password before continuing to the Driver Workspace.';
    return 'Update your password whenever you need to replace a temporary or compromised credential.';
  }, [user?.mustChangePassword]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (newPassword.length < 8) return setError('Password must be at least 8 characters long.');
    if (newPassword !== confirmPassword) return setError('Passwords do not match.');

    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        setError('Your session expired before the password update could start. Sign in again and retry.');
        return;
      }

      const response = await fetch('/api/driver/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
        body: JSON.stringify({ newPassword }),
      });
      const payload = await response.json().catch(() => ({} as { error?: string }));
      if (!response.ok) {
        setError(payload.error || 'Failed to update password.');
        return;
      }

      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Password updated successfully. Redirecting to Driver Workspace…');
      window.setTimeout(() => window.location.assign('/driver'), user?.mustChangePassword ? 1200 : 1600);
    } catch {
      setError('Failed to update password. Please try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <PageContainer><PageHeader registerHeader title="Password & Security" description="Manage the credential used to access your Driver Workspace." actions={!user?.mustChangePassword ? <ActionButton tone="secondary" onClick={() => router.push('/driver/profile')}>Account</ActionButton> : undefined} />
        {error && <AlertBanner tone="danger">{error}</AlertBanner>}
        {success && <AlertBanner tone="success">{success}</AlertBanner>}

        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section className="rounded-xl border bg-card">
            <div className="border-b px-4 py-3 text-sm font-semibold">Security Guidance</div>
            <div className="space-y-3 p-4">
              <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-left text-sm hover:bg-muted [&_span]:flex [&_span]:flex-col [&_small]:text-muted-foreground"><span><strong>Minimum length</strong><small>Use at least 8 characters.</small></span></div>
              <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-left text-sm hover:bg-muted [&_span]:flex [&_span]:flex-col [&_small]:text-muted-foreground"><span><strong>Temporary passwords</strong><small>Do not reuse a dispatcher-issued temporary password.</small></span></div>
              <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-left text-sm hover:bg-muted [&_span]:flex [&_span]:flex-col [&_small]:text-muted-foreground"><span><strong>Unique credential</strong><small>Use a password unique to your XDrive account.</small></span></div>
            </div>
          </section>

          <section className="rounded-xl border bg-card">
            <div className="border-b px-4 py-3 text-sm font-semibold">Change Password</div>
            <div className="grid gap-3 p-4 [&>label]:grid [&>label]:gap-1 [&>label]:text-sm [&>label]:font-medium">
              <p className="text-sm text-muted-foreground">{guidance}</p>
              <form onSubmit={handleSubmit} className="grid gap-3 p-4 [&>label]:grid [&>label]:gap-1 [&>label]:text-sm [&>label]:font-medium">
                <label>New password<Input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" required /></label>
                <label>Confirm new password<Input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" required /></label>
                <div className="flex flex-wrap justify-end gap-2">
                  {!user?.mustChangePassword && <ActionButton tone="secondary" onClick={() => router.push('/driver')}>Driver Workspace</ActionButton>}
                  <ActionButton type="submit" tone="primary" disabled={loading}>{loading ? 'Updating…' : 'Save New Password'}</ActionButton>
                </div>
              </form>
            </div>
          </section>

          <section className="rounded-xl border bg-card">
            <div className="border-b px-4 py-3 text-sm font-semibold">Session</div>
            <div className="space-y-3 p-4">
              <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-left text-sm hover:bg-muted [&_span]:flex [&_span]:flex-col [&_small]:text-muted-foreground"><span><strong>Signed-in account</strong><small>{user?.email ?? 'Driver account'}</small></span></div>
              <ActionButton tone="secondary" onClick={logout}>Sign out</ActionButton>
            </div>
          </section>
        </div>
      </PageContainer>
    </ProtectedRoute>
  );
}
