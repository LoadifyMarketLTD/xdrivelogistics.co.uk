'use client';

import { useCallback, useEffect, useState } from 'react';

import PlatformEntityLink from '@/app/super-admin/_components/control-plane/PlatformEntityLink';
import { ActionConfirmModal } from '@/app/super-admin/_components/ActionConfirmModal';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';

type ReviewAction = 'approve' | 'request_changes' | 'reject';

type OnboardingRow = {
  id: string;
  applicant_name: string;
  email: string;
  account_type: string;
  status: string;
  current_step: string;
  risk_status: string;
  risk_reason: string | null;
  company_name: string;
  company_status: string | null;
  missing_documents: string[];
  ready_for_approval: boolean;
  approval_blockers: string[];
};

type PendingAction = { row: OnboardingRow; action: ReviewAction };

const label = (value: string) => value.replace(/_/g, ' ');

const pill = (value: string) => {
  const normalized = value.toLowerCase();
  if (['clear', 'ready', 'approved', 'active'].includes(normalized)) {
    return { backgroundColor: '#DCFCE7', borderColor: '#86EFAC', color: '#166534' };
  }
  if (['rejected', 'suspended', 'inactive', 'confirmed_fraud'].includes(normalized)) {
    return { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5', color: '#991B1B' };
  }
  return { backgroundColor: '#FEF3C7', borderColor: '#FCD34D', color: '#9A6700' };
};

export default function OnboardingReviewQueue({ onReviewed }: { onReviewed?: () => void }) {
  const [rows, setRows] = useState<OnboardingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const auth = await getAuthHeader();
      if (!auth) {
        setError('Platform Owner authentication is required.');
        return;
      }
      const response = await fetch('/api/super-admin/onboarding', {
        headers: { Authorization: auth },
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        rows?: OnboardingRow[];
      };
      if (!response.ok) {
        setError(payload.error ?? `Unable to load onboarding queue (${response.status}).`);
        return;
      }
      setRows(Array.isArray(payload.rows) ? payload.rows : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const executeAction = async (row: OnboardingRow, action: ReviewAction, notes: string) => {
    setBusyId(row.id);
    setError(null);
    try {
      const auth = await getAuthHeader();
      if (!auth) {
        setError('Platform Owner authentication is required.');
        return;
      }
      const response = await fetch(`/api/super-admin/onboarding/${row.id}`, {
        method: 'PATCH',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, notes: notes || undefined }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? `Onboarding review failed (${response.status}).`);
        return;
      }
      await loadQueue();
      onReviewed?.();
    } finally {
      setBusyId(null);
    }
  };

  const openAction = (row: OnboardingRow, action: ReviewAction) => {
    if (action === 'approve' && !row.ready_for_approval) {
      setError(row.approval_blockers.join(' ') || 'This onboarding is not ready for approval.');
      return;
    }
    setPendingAction({ row, action });
  };

  const pendingLabel = pendingAction?.action === 'approve'
    ? 'Approve onboarding'
    : pendingAction?.action === 'request_changes'
      ? 'Request changes'
      : 'Reject onboarding';

  return (
    <section style={{ marginBottom: 14, border: '1px solid #E5E7EB', borderRadius: 4, background: '#FFF', overflow: 'hidden' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: 12, borderBottom: '1px solid #E5E7EB', background: '#F4F6F8' }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#0B2F6B' }}>Onboarding approval queue</div>
          <div style={{ marginTop: 2, fontSize: 14, color: '#667085' }}>
            Platform Owner review. Approval remains server-authoritative, explicitly company-bound and compliance-gated.
          </div>
        </div>
        <button type="button" onClick={() => void loadQueue()} disabled={loading} style={{ height: 32, padding: '0 10px', border: '1px solid #1D57D8', borderRadius: 4, background: '#1D57D8', color: '#FFF', fontSize: 14, fontWeight: 800 }}>
          {loading ? 'Refreshing…' : 'Refresh queue'}
        </button>
      </div>

      {error && <div role="alert" style={{ margin: '10px 12px 0', padding: '8px 10px', border: '1px solid #FCA5A5', borderRadius: 4, background: '#FEF2F2', color: '#991B1B', fontSize: 14 }}>{error}</div>}

      {loading ? (
        <div style={{ padding: 14, fontSize: 12, color: '#667085' }}>Loading onboarding review queue…</div>
      ) : rows.length === 0 ? (
        <div style={{ padding: 14, fontSize: 12, color: '#667085' }}>No onboarding applications are awaiting Platform review.</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ color: '#0B2F6B', textAlign: 'left' }}>
                {['Applicant', 'Company', 'Account type', 'Onboarding', 'Compliance / payments', 'Actions'].map((heading) => (
                  <th key={heading} style={{ padding: '8px 10px', borderBottom: '1px solid #E5E7EB', fontSize: 14, textTransform: 'uppercase' }}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const busy = busyId === row.id;
                return (
                  <tr key={row.id} style={{ borderBottom: '1px solid #E5E7EB', verticalAlign: 'top' }}>
                    <td style={{ padding: '9px 10px' }}><PlatformEntityLink entityType="onboarding" entityId={row.id} compact>{row.applicant_name}</PlatformEntityLink><div style={{ color: '#667085', marginTop: 2 }}>{row.email || '—'}</div></td>
                    <td style={{ padding: '9px 10px' }}><strong>{row.company_name}</strong><div style={{ marginTop: 3 }}><span style={{ ...pill(row.company_status ?? 'unknown'), display: 'inline-block', borderWidth: 1, borderStyle: 'solid', borderRadius: 999, padding: '2px 7px', fontWeight: 800 }}>{row.company_status ? label(row.company_status) : 'not linked'}</span></div></td>
                    <td style={{ padding: '9px 10px', textTransform: 'capitalize' }}>{label(row.account_type)}</td>
                    <td style={{ padding: '9px 10px' }}><span style={{ ...pill(row.status), display: 'inline-block', borderWidth: 1, borderStyle: 'solid', borderRadius: 999, padding: '2px 7px', fontWeight: 800 }}>{label(row.status)}</span><div style={{ color: '#667085', marginTop: 4 }}>{label(row.current_step || '—')}</div></td>
                    <td style={{ padding: '9px 10px' }}>
                      <span style={{ ...pill(row.ready_for_approval ? 'ready' : 'pending'), display: 'inline-block', borderWidth: 1, borderStyle: 'solid', borderRadius: 999, padding: '2px 7px', fontWeight: 800 }}>{row.ready_for_approval ? 'Ready for approval' : 'Blocked'}</span>
                      <div style={{ marginTop: 4, maxWidth: 300, color: row.ready_for_approval ? '#166534' : '#991B1B' }}>
                        {row.ready_for_approval ? 'Compliance, risk and required Stripe checks are clear.' : row.approval_blockers.join(' ')}
                      </div>
                    </td>
                    <td style={{ padding: '9px 10px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 120 }}>
                        <button type="button" disabled={busy || !row.ready_for_approval} onClick={() => openAction(row, 'approve')} style={{ fontSize: 14, fontWeight: 800 }}>Approve onboarding</button>
                        <button type="button" disabled={busy} onClick={() => openAction(row, 'request_changes')} style={{ fontSize: 14 }}>Request changes</button>
                        <button type="button" disabled={busy} onClick={() => openAction(row, 'reject')} style={{ fontSize: 14 }}>Reject onboarding</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ActionConfirmModal
        open={pendingAction !== null}
        title={pendingLabel}
        description={pendingAction ? <>{pendingLabel} for <strong>{pendingAction.row.applicant_name}</strong> ({pendingAction.row.company_name}).</> : null}
        confirmLabel={pendingLabel}
        danger={pendingAction?.action === 'reject'}
        reasonRequired={pendingAction?.action !== 'approve'}
        reasonLabel={pendingAction?.action === 'approve' ? 'Review note (optional)' : 'Review reason'}
        reasonPlaceholder={pendingAction?.action === 'approve' ? 'Optional Platform Owner review note…' : 'Explain the required changes or rejection reason…'}
        submitting={busyId !== null}
        onCancel={() => setPendingAction(null)}
        onConfirm={(reason) => {
          if (!pendingAction) return;
          const action = pendingAction;
          setPendingAction(null);
          void executeAction(action.row, action.action, reason);
        }}
      />
    </section>
  );
}
