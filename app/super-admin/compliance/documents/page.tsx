'use client';

import Link from 'next/link';
import PlatformEntityLink from '@/app/super-admin/_components/control-plane/PlatformEntityLink';

import { documentLabel } from '@/app/super-admin/_lib/documentLabels';

import { useMemo, useState } from 'react';
import SuperAdminLiveTablePage from '@/app/super-admin/_components/SuperAdminLiveTablePage';
import { StatusChip, formatDateTime } from '@/app/super-admin/_components/superAdminFormatters';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import { ActionConfirmModal } from '@/app/super-admin/_components/ActionConfirmModal';
import { Button } from '../../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../../components/workspace/hercules/original/components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../../components/workspace/hercules/original/components/ui/native-select';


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
  const [family, setFamily] = useState<DocumentFamily | 'all' >('all');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [reloadToken, setReloadToken] = useState(() => Date.now());
  const [busyDocumentId, setBusyDocumentId] = useState<string | null>(null);
  // PR-0.5: modal for rejection (requires reason)
  const [pendingReject, setPendingReject] = useState<Row | null>(null);
  // PR-0.5: inline error replacing window.alert
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [securePreview, setSecurePreview] = useState<{ id: string; document_family: DocumentFamily; url: string } | null>(null);

  const viewDocument = async (row: Row) => {
    if (!row.file_available) {
      setInlineError('This record has no stored file.');
      return;
    }

    setInlineError(null);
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

      setSecurePreview({ id: row.id, document_family: row.document_family, url: payload.url });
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
    setInlineError(null);
    setBusyDocumentId(row.id);
    try {
      const auth = await getAuthHeader();
      if (!auth) { setInlineError('Your session has expired. Sign in again.'); return; }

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
    } catch (cause) {
      setInlineError(cause instanceof Error ? cause.message : 'Document review failed. Please try again.');
    } finally {
      setBusyDocumentId(null);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: 'owner', label: 'Owner',
        render: (row: Row) => <div className="grid gap-1"><strong>{row.entity_name}</strong><span>{row.company_name}</span><span className="capitalize text-muted-foreground">{row.entity_type}</span></div>,
      },
      {
        key: 'document', label: 'Document',
        render: (row: Row) => <div><PlatformEntityLink entityType="document" entityId={row.document_family+':'+row.id} compact>{documentLabel(row.doc_type, row.document_family)}</PlatformEntityLink><details className="mt-2 text-sm text-muted-foreground"><summary className="cursor-pointer py-2 font-medium text-foreground">Document details</summary><dl className="grid grid-cols-2 gap-2 py-2 text-sm"><dt>Review status</dt><dd><span className="capitalize text-muted-foreground">{row.status.replace(/_/g, " ")}</span></dd><dt>Uploaded</dt><dd>{formatDateTime(row.created_at)}</dd><dt>Issued</dt><dd>{row.issued_date ?? 'Not recorded'}</dd><dt>Expiry</dt><dd>{row.expiry_date ?? 'Not recorded'}</dd><dt>Reference</dt><dd>{row.id}</dd></dl></details></div>,
      },
      {
        key: 'status', label: 'Status',
        render: (row: Row) => <StatusChip value={row.is_expired ? 'expired' : row.status} />,
      },
      {
        key: 'actions', label: 'Action',
        render: (row: Row) => {
          const busy = busyDocumentId === row.id;
          return <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Button variant="secondary" type="button" disabled={busy || !row.file_available} onClick={() => void viewDocument(row)} title={row.file_available ? 'Create a short-lived secure preview' : 'No stored file'}>{busy ? 'Please wait...' : 'View'}</Button>
            {securePreview?.id === row.id && securePreview.document_family === row.document_family && <a href={securePreview.url} target="_blank" rel="noopener noreferrer">Open secure preview</a>}
            <details className="min-w-0"><summary className="cursor-pointer py-2 font-medium text-foreground">Review</summary><div>
              <Button variant="positive" type="button" disabled={busy || !row.file_available || row.is_expired || ['approved', 'verified'].includes(row.status)} onClick={() => void updateDocument(row, 'approve')}>Approve</Button>
              <Button variant="danger" type="button" disabled={busy || row.status === 'rejected'} onClick={() => void updateDocument(row, 'reject')}>Reject</Button>
            </div></details>
          </div>;
        },
      },
    ],
    // Review handlers always read the current row; dependencies refresh busy and preview state.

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
            backgroundColor: '#FFFFFF', border: '1px solid #C62828',
            borderRadius: '8px', padding: '0.75rem 1rem',
            color: '#C62828', fontSize: '0.875rem', maxWidth: '360px',
            cursor: 'pointer',
          }}
          onClick={() => setInlineError(null)}
          role="alert"
        >
          ⚠️ {inlineError} <span style={{ opacity: 0.6 }}>(click to dismiss)</span>
        </div>
      )}

      <SuperAdminLiveTablePage<Row>
        icon="📁"
        title="Document Review"
        sectionLabel="Compliance"
        description="Review uploaded evidence, check expiry dates and record authorised decisions."
        key={`${family}:${search}:${statusFilter}`}
        endpoint={`/api/super-admin/compliance/documents?reload=${reloadToken}${family === 'all' ? '' : `&family=${family}`}&search=${encodeURIComponent(search)}&status=${statusFilter}`}
        mobileCards
        showTotal
        pageSize={25}
        toolbar={<div className="flex w-full flex-wrap items-center gap-3">
          <div className="flex w-full flex-wrap gap-2" role="group" aria-label="Document category">
            {([{ value: 'all', label: 'All' }, { value: 'driver', label: 'Drivers' }, { value: 'vehicle', label: 'Vehicles' }, { value: 'company', label: 'Companies' }, { value: 'identity', label: 'Identity' }] as const).map((tab) => (
              <Button variant={family === tab.value ? "default" : "secondary"} key={tab.value} type="button" aria-pressed={family === tab.value} onClick={() => setFamily(tab.value)}>{tab.label}</Button>
            ))}
          </div>
          <form className="flex w-full flex-wrap items-end gap-3" aria-label="Document filters" onSubmit={(event) => { event.preventDefault(); setSearch(searchDraft.trim()); setSecurePreview(null); }}>
            <label className="grid min-w-0 flex-1 gap-2 text-sm font-medium">Document type
              <Input type="search" placeholder="Search type: licence, insurance, passport" maxLength={120} value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} />
            </label>
            <label>Status
              <NativeSelect value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setSecurePreview(null); }}>
                <NativeSelectOption value="all">All statuses</NativeSelectOption><NativeSelectOption value="approved">Approved / Verified</NativeSelectOption><NativeSelectOption value="pending">Pending review</NativeSelectOption><NativeSelectOption value="rejected">Rejected</NativeSelectOption><NativeSelectOption value="expired">Expired by date</NativeSelectOption><NativeSelectOption value="expiring_soon">Expiring soon</NativeSelectOption>
              </NativeSelect>
            </label>
            <Button type="submit">Search</Button>
            {search || statusFilter !== 'all' ? <Button type="button" variant="secondary" onClick={() => { setSearchDraft(''); setSearch(''); setStatusFilter('all'); setSecurePreview(null); }}>Clear filters</Button> : null}
            {search ? <span className="w-full text-sm text-muted-foreground" role="status">Document type search: <strong>{search}</strong></span> : null}
          </form>
        </div>}

        emptyMessage="No compliance documents found."
        columns={columns}
      />
      <div className="p-4 text-sm text-primary"><Link href="/super-admin/compliance/onboarding">Open Onboarding Approvals</Link></div>
    </>
  );
}
