'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import SuperAdminLiveTablePage from '../_components/SuperAdminLiveTablePage';
import { useSuperAdminDialogA11y } from '../_components/useSuperAdminDialogA11y';
import {
  createNotificationColumns,
  notificationsTableProps,
  performNotificationRetry,
  type NotificationRow,
  type RetryFeedback,
} from './_lib/notificationsPage';
import { Input as OriginalInput } from "@/app/components/workspace/hercules/original/components/ui/input";
import { NativeSelect as OriginalNativeSelect } from "@/app/components/workspace/hercules/original/components/ui/native-select";
import { Button as OriginalButton } from "@/app/components/workspace/hercules/original/components/ui/button";
import { Textarea as OriginalTextarea } from "@/app/components/workspace/hercules/original/components/ui/textarea";

const X = { navy: '#0B2F6B', blue: '#1D57D8', orange: '#F5A300', white: '#FFFFFF', charcoal: '#1A1F2B', light: '#F4F6F8', border: '#E5E7EB', muted: '#4B5563', danger: '#C62828' } as const;
const controlStyle = { height: '36px', background: X.white, color: X.charcoal, border: `1px solid ${X.border}`, borderRadius: '8px', padding: '0 10px', fontSize: '12px', outlineColor: X.blue } as const;
const selectStyle = { ...controlStyle, flex: '1 1 155px', minWidth: 150, width: 'auto' } as const;

export default function Page() {
  const [pendingById, setPendingById] = useState<Record<string, boolean>>({});
  const [feedbackById, setFeedbackById] = useState<Record<string, RetryFeedback | undefined>>({});
  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [retryTarget, setRetryTarget] = useState<string | null>(null);
  const [retryReason, setRetryReason] = useState('');
  const retryReasonRef = useRef<HTMLTextAreaElement>(null);
  const retryPending = retryTarget ? pendingById[retryTarget] === true : false;
  const retryDialogRef = useSuperAdminDialogA11y({
    open: Boolean(retryTarget),
    onClose: () => {
      if (retryPending) return;
      setRetryTarget(null);
      setRetryReason('');
    },
    initialFocusRef: retryReasonRef,
    canClose: !retryPending,
  });

  const openRetry = useCallback((notificationId: string) => {
    if (pendingById[notificationId]) return;
    setRetryTarget(notificationId);
    setRetryReason('');
  }, [pendingById]);

  const closeRetry = useCallback(() => {
    if (retryTarget && pendingById[retryTarget]) return;
    setRetryTarget(null);
    setRetryReason('');
  }, [pendingById, retryTarget]);

  const confirmRetry = useCallback(async () => {
    const notificationId = retryTarget;
    if (!notificationId || pendingById[notificationId]) return;
    if (retryReason.trim().length < 5) {
      setFeedbackById((current) => ({ ...current, [notificationId]: { tone: 'error', message: 'Enter a retry reason of at least 5 characters.' } }));
      return;
    }

    setPendingById((current) => ({ ...current, [notificationId]: true }));
    setFeedbackById((current) => ({ ...current, [notificationId]: undefined }));
    const feedback = await performNotificationRetry({
      notificationId,
      reason: retryReason,
      onSuccess: () => setRefreshKey((value) => value + 1),
    });
    setPendingById((current) => { const next = { ...current }; delete next[notificationId]; return next; });
    setFeedbackById((current) => ({ ...current, [notificationId]: feedback }));
    if (feedback.tone === 'success') {
      setRetryTarget(null);
      setRetryReason('');
    }
  }, [pendingById, retryReason, retryTarget]);

  const columns = useMemo(() => createNotificationColumns({ pendingById, feedbackById, onRetry: openRetry }), [pendingById, feedbackById, openRetry]);
  const endpoint = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (status !== 'all') params.set('status', status);
    if (category !== 'all') params.set('category', category);
    if (severity !== 'all') params.set('severity', severity);
    const query = params.toString();
    return `/api/super-admin/notifications${query ? `?${query}` : ''}`;
  }, [search, status, category, severity]);

  const clearFilters = () => { setSearch(''); setStatus('all'); setCategory('all'); setSeverity('all'); };

  return <>
    <SuperAdminLiveTablePage<NotificationRow> key={endpoint} {...notificationsTableProps} endpoint={endpoint} refreshKey={refreshKey} columns={columns} toolbar={
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', width: '100%' }}>
        <OriginalInput value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, message, event type or entity…" aria-label="Search notifications" style={{ ...controlStyle, flex: '2 1 260px', minWidth: 200 }} />
        <OriginalNativeSelect value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Notification category" style={selectStyle}><option value="all">All categories</option><option value="onboarding">Onboarding</option><option value="marketplace">Marketplace</option><option value="jobs">Jobs</option><option value="fleet">Fleet</option><option value="finance">Finance</option><option value="compliance">Compliance</option><option value="security">Security</option><option value="platform">Platform</option></OriginalNativeSelect>
        <OriginalNativeSelect value={severity} onChange={(event) => setSeverity(event.target.value)} aria-label="Notification severity" style={selectStyle}><option value="all">All severities</option><option value="critical">Critical</option><option value="warning">Warning</option><option value="info">Info</option><option value="success">Success</option></OriginalNativeSelect>
        <OriginalNativeSelect value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Notification delivery status" style={selectStyle}><option value="all">All delivery states</option><option value="pending">Pending</option><option value="sent">Sent</option><option value="failed">Failed</option><option value="skipped">Skipped</option></OriginalNativeSelect>
        <OriginalButton size="lg" variant="secondary" type="button" onClick={clearFilters} style={{...controlStyle, whiteSpace: 'nowrap'}}>Clear filters</OriginalButton>
      </div>
    } />

    {retryTarget && <div ref={retryDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="retry-notification-title" style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(7,27,60,0.42)', display: 'grid', placeItems: 'center', padding: '20px' }} onClick={(event) => { if (event.target === event.currentTarget && !retryPending) closeRetry(); }}>
      <div style={{ width: 'min(520px, 100%)', background: X.white, border: `1px solid ${X.border}`, borderRadius: '8px', boxShadow: '0 22px 60px rgba(7,27,60,.24)', padding: '20px' }}>
        <div id="retry-notification-title" style={{ color: X.navy, fontSize: 18, lineHeight: "28px", fontWeight: 600 }}>Retry notification</div>
        <p style={{ margin: '8px 0 14px', color: X.muted, fontSize: '13px', lineHeight: 1.5 }}>This will release any stale queue lease and requeue the event. The original attempt history is preserved and your reason is written to the Platform Owner audit log.</p>
        <label htmlFor="retry-reason" style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: X.charcoal, marginBottom: '6px' }}>Reason</label>
        <OriginalTextarea ref={retryReasonRef} id="retry-reason" value={retryReason} onChange={(event) => setRetryReason(event.target.value)} maxLength={2000} rows={4} placeholder="Explain why this failed or skipped event should be retried…" style={{width: '100%', resize: 'vertical'}} />
        <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <OriginalButton size="lg" variant="secondary" type="button" onClick={closeRetry} disabled={retryPending} style={{...controlStyle}}>Cancel</OriginalButton>
          <OriginalButton size="lg" variant="secondary" type="button" onClick={() => { void confirmRetry(); }} disabled={retryPending || retryReason.trim().length < 5} style={{...controlStyle}}>{retryPending ? 'Queuing…' : 'Queue retry'}</OriginalButton>
        </div>
      </div>
    </div>}
  </>;
}
