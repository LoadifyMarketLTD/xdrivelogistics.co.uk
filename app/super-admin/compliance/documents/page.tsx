'use client';

import { useMemo, useState } from 'react';
import SuperAdminLiveTablePage from '@/app/super-admin/_components/SuperAdminLiveTablePage';
import { StatusChip, formatDateTime } from '@/app/super-admin/_components/superAdminFormatters';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import { ActionConfirmModal } from '@/app/super-admin/_components/ActionConfirmModal';
import Link from 'next/link';
import OnboardingRecoveryQueue from './OnboardingRecoveryQueue';

type DocumentFamily = 'driver' | 'vehicle' | 'company' | 'identity';

type Row = {
  id: string;
  document_family: DocumentFamily;
  entity_type: 'driver' | 'vehicle' | 'company' | 'identity';
  entity_name: string;
  company_name: string;
  doc_type: string;
  status: string;
  expiry_date: string | null;
  issued_date: string | null;
  created_at: string;
  is_expired: boolean;
  file_available: boolean;
};

export default function Page() {
  const [reloadToken, setReloadToken] = useState(() => Date.now());
  const [busyDocumentId, setBusyDocumentId] = useState<string | null>(null);
  // PR-0.5: modal for rejection (requires reason)
  const [pendingReject, setPendingReject] = useState<Row | null>(null);
  // PR-0.5: inline error replacing window.alert
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [securePreview, setSecurePreview] = useState<{ id: string; url: string } | null>(null);

  const viewDocument = async (row: Row) => {
    if (!row.file_available) {
      setInlineError('This record has no stored file.');
      return;
    }

    setInlineError(null);
    setBusyDocumentId(row.id);
    try {
      const auth = await getAuthHeader();
      if (!auth) { setInlineError('Your session has expired. Sign in again.'); return; }

      const response = await fetch('/api/super-admin/compliance/documents', {
        method: 'POST',
        headers: {
          Authorization: auth,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          documentFamily: row.document_family,
          id: row.id,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        url?: string;
      };

      if (!response.ok || !payload.url) {
        setInlineError(payload.error ?? `Unable to open document (${response.status}).`);
        return;
      }

      setSecurePreview({ id: row.id, url: payload.url });
    } catch (reason) {
      setInlineError(reason instanceof Error ? reason.message : 'The document request failed. Please try again.');
    } finally {
      setBusyDocumentId(null);
    }
  };

  const updateDocument = async (row: Row, action: 'approve' | 'reject', reason = '') => {
    if (action === 'reject' && !reason) {
      setPendingReject(row);
      return;
    }
    setBusyDocumentId(row.id);
    try {
      const auth = await getAuthHeader();
      if (!auth) return;

      const response = await fetch('/api/super-admin/compliance/documents', {
        method: 'PATCH',
        headers: {
          Authorization: auth,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          documentFamily: row.document_family,
          id: row.id,
          action,
          reason: reason || undefined,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        setInlineError(payload.error ?? `Update failed (${response.status})`);
      } else {
        setReloadToken(Date.now());
      }
    } finally {
      setBusyDocumentId(null);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: 'entity',
        label: 'Document owner',
        render: (row: Row) => (
          <div>
            <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>{row.entity_name}</div>
            <div style={{ fontSize: '0.875rem', color: '#667085', textTransform: 'capitalize' }}>
              {row.entity_type}
            </div>
          </div>
        ),
      },
      {
        key: 'company',
        label: 'Company',
        render: (row: Row) => <span style={{ fontSize: '0.875rem' }}>{row.company_name}</span>,
      },
      {
        key: 'doc_type',
        label: 'Document type',
        render: (row: Row) => (
          <span style={{ fontSize: '0.875rem', textTransform: 'capitalize' }}>
            {row.doc_type.replace(/_/g, ' ')}
          </span>
        ),
      },
      {
        key: 'status',
        label: 'Status',
        render: (row: Row) => <StatusChip value={row.is_expired ? 'expired' : row.status} />,
      },
      {
        key: 'issued_date',
        label: 'Issued',
        render: (row: Row) => (
          <span style={{ fontSize: '0.875rem', color: '#667085' }}>
            {row.issued_date ?? '—'}
          </span>
        ),
      },
      {
        key: 'expiry_date',
        label: 'Expiry',
        render: (row: Row) => (
          <span style={{ fontSize: '0.875rem', color: row.is_expired ? '#D92D20' : '#667085' }}>
            {row.expiry_date ?? '—'}
            {row.is_expired ? ' · EXPIRED' : ''}
          </span>
        ),
      },
      {
        key: 'created_at',
        label: 'Uploaded',
        render: (row: Row) => <span style={{ fontSize: '0.875rem' }}>{formatDateTime(row.created_at)}</span>,
      },
      {
        key: 'actions',
        label: 'Actions',
        render: (row: Row) => {
          const busy = busyDocumentId === row.id;
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', minWidth: '104px' }}>
              <button
                type="button"
                disabled={busy || !row.file_available}
                onClick={() => void viewDocument(row)}
                style={{ fontSize: '0.875rem', fontWeight: 700 }}
                title={row.file_available ? 'Open a short-lived secure preview' : 'No stored file'}
              >
                {busy ? 'Please wait…' : row.file_available ? 'View document' : 'No document uploaded'}
              </button>
              {securePreview?.id === row.id && <a href={securePreview.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700 }}>Open secure preview</a>}
              <button
                type="button"
                disabled={busy || !row.file_available}
                onClick={() => void updateDocument(row, 'approve')}
                style={{ fontSize: '0.875rem' }}
              >
                Approve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void updateDocument(row, 'reject')}
                style={{ fontSize: '0.875rem' }}
              >
                Reject
              </button>
            </div>
          );
        },
      },
    ],
    [busyDocumentId, securePreview],
  );

  return (
    <>
      {/* PR-0.5: rejection confirmation modal */}
      <ActionConfirmModal
        open={pendingReject !== null}
        title="❌ Reject document"
        description={
          <>Reject <strong style={{ color: '#1A1F2B' }}>{pendingReject?.doc_type.replace(/_/g, ' ')}</strong> for <strong style={{ color: '#1A1F2B' }}>{pendingReject?.entity_name}</strong>. The document will be marked as rejected.</>
        }
        confirmLabel="Confirm rejection"
        danger
        reasonRequired
        reasonPlaceholder="Explain why this document is being rejected…"
        submitting={busyDocumentId !== null}
        onCancel={() => setPendingReject(null)}
        onConfirm={(reason) => {
          if (!pendingReject) return;
          const row = pendingReject;
          setPendingReject(null);
          void updateDocument(row, 'reject', reason);
        }}
      />
      {/* PR-0.5: inline error banner replacing window.alert */}
      {inlineError && (
        <div
          style={{
            position: 'fixed', top: '1rem', right: '1rem', zIndex: 999,
            backgroundColor: '#7f1d1d', border: '1px solid #D92D20',
            borderRadius: '8px', padding: '0.75rem 1rem',
            color: '#fca5a5', fontSize: '0.875rem', maxWidth: '360px',
            cursor: 'pointer',
          }}
          onClick={() => setInlineError(null)}
          role="alert"
        >
          ⚠️ {inlineError} <span style={{ opacity: 0.6 }}>(click to dismiss)</span>
        </div>
      )}
      <OnboardingRecoveryQueue />
      <Link href="/super-admin/compliance/onboarding" style={{ display: 'inline-block', marginBottom: 14, fontWeight: 700, color: '#0B2F6B' }}>Open Onboarding Approvals</Link>
      <SuperAdminLiveTablePage<Row>
        icon="📁"
        title="Document Review"
        sectionLabel="Compliance"
        description="All company, identity, driver and vehicle documents across the platform. Secure previews are issued only to the Platform Owner and every view or review action is audit logged."
        endpoint={`/api/super-admin/compliance/documents?limit=250&reload=${reloadToken}`}
        summaryField="summary"
        emptyMessage="No compliance documents found."
        columns={columns}
      />
    </>
  );
}
