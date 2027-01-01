'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/ProtectedRoute';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/workspace/hercules/original/components/ui/table';
import { useAuth } from '../../components/AuthContext';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import NotificationPreferencesPanel from '../../components/workspace/NotificationPreferencesPanel';
import { ActionButton, AlertBanner, EmptyState, StatusBadge } from '../../components/workspace/WorkspaceUI';
import {groupSimilarLoadAlerts} from '../../../lib/notifications/groupSimilarLoadAlerts';

type NotificationRow = {
  id: string;
  title: string;
  body: string | null;
  type: string | null;
  read_at: string | null;
  created_at: string;
};

type TabId = 'all' | 'unread' | 'load_alerts' | 'operational';
const tabLabels: Array<{ id: TabId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'load_alerts', label: 'Load Alerts' },
  { id: 'operational', label: 'Operational' },
];

const LOAD_ALERT_TYPES = new Set([
  'load_alert',
  'marketplace_load_alert',
  'nearby_load_alert',
  'return_journey_alert',
  'won_load',
  'bid_accepted',
]);

const OPERATIONAL_TYPES = new Set([
  'job_assigned',
  'bid_accepted',
  'bid_rejected',
  'pod_uploaded',
  'tracking_eta_alert',
  'invoice_dispute',
  'invoice_created',
  ...LOAD_ALERT_TYPES,
]);

function formatDateTime(value: string) {
  return new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

function typeLabel(value: string | null) {
  return value ? value.replace(/_/g, ' ') : 'notification';
}

export default function DriverNotificationRegister({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<NotificationRow[]>([]);
  const [tab, setTab] = useState<TabId>('all');
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [expandedAlertGroups,setExpandedAlertGroups]=useState<Set<string>>(()=>new Set());
  const [error, setError] = useState('');

  const loadMessages = useCallback(async () => {
    if (!isSupabaseConfigured || !user?.id) {
      setMessages([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (sessionError || !token) {
      setError('Your session has expired. Please sign in again.');
      setMessages([]);
      setLoading(false);
      return;
    }
    const response = await fetch('/api/driver/notifications', {
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store',
    });
    const payload = (await response.json().catch(() => ({}))) as { notifications?: NotificationRow[]; error?: string };
    if (!response.ok) {
      setError(payload.error ?? 'Notifications are temporarily unavailable.');
      setMessages([]);
    } else {
      setMessages(payload.notifications ?? []);
    }
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { void loadMessages(); }, [loadMessages]);

  const visibleMessages = useMemo(() => {
    if (tab === 'unread') return messages.filter((message) => !message.read_at);
    if (tab === 'load_alerts') return messages.filter((message) => LOAD_ALERT_TYPES.has(String(message.type ?? '')));
    if (tab === 'operational') return messages.filter((message) => OPERATIONAL_TYPES.has(String(message.type ?? '')));
    return messages;
  }, [messages, tab]);

  const displayedMessages=useMemo(()=>groupSimilarLoadAlerts(visibleMessages,expandedAlertGroups),[visibleMessages,expandedAlertGroups]);

  const counts = useMemo(() => ({
    all: messages.length,
    unread: messages.filter((message) => !message.read_at).length,
    load_alerts: messages.filter((message) => LOAD_ALERT_TYPES.has(String(message.type ?? ''))).length,
    operational: messages.filter((message) => OPERATIONAL_TYPES.has(String(message.type ?? ''))).length,
  }), [messages]);

  const markRead = async (notificationId: string) => {
    if (!user?.id) return;
    setWorkingId(notificationId);
    setError('');
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      setError('Your session has expired. Please sign in again.');
      setWorkingId(null);
      return;
    }
    const response = await fetch(`/api/driver/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + token },
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string; readAt?: string };
    if (!response.ok) setError(payload.error ?? 'This notification could not be marked as read.');
    else {
      const readAt = payload.readAt ?? new Date().toISOString();
      setMessages((current) => current.map((message) => message.id === notificationId ? { ...message, read_at: readAt } : message));
    }
    setWorkingId(null);
  };

  const removeNotification = async (notificationId: string) => {
    if (!user?.id) return;
    setWorkingId(notificationId);
    setError('');
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      setError('Your session has expired. Please sign in again.');
      setWorkingId(null);
      return;
    }
    const response = await fetch(`/api/driver/notifications/${encodeURIComponent(notificationId)}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + token },
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) setError(payload.error ?? 'This notification could not be removed.');
    else setMessages((current) => current.filter((message) => message.id !== notificationId));
    setWorkingId(null);
  };

  const markAllRead = async () => {
    if (!user?.id || counts.unread === 0) return;
    setWorkingId('all');
    setError('');
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      setError('Your session has expired. Please sign in again.');
      setWorkingId(null);
      return;
    }
    const response = await fetch('/api/driver/notifications/read-all', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string; readAt?: string };
    if (!response.ok) setError(payload.error ?? 'Unread notifications could not be marked as read.');
    else {
      const readAt = payload.readAt ?? new Date().toISOString();
      setMessages((current) => current.map((message) => message.read_at ? message : { ...message, read_at: readAt }));
    }
    setWorkingId(null);
  };

  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <PageContainer><PageHeader registerHeader
        title={title}
        description={subtitle + " \u00b7 " + displayedMessages.length + " rows (" + visibleMessages.length + " notifications) \u00b7 " + counts.unread + " unread"}
        toolbar={<div className="flex flex-wrap gap-2" role="tablist" aria-label="Notification inbox filters">
            {tabLabels.map((item) => (
              <Button key={item.id} type="button" role="tab" aria-selected={tab === item.id} variant={tab === item.id ? "default" : "secondary"} onClick={() => setTab(item.id)}>
                {item.label} <span>{counts[item.id]}</span>
              </Button>
            ))}
          </div>}
        actions={(
          <>
            <ActionButton tone="secondary" onClick={() => setPreferencesOpen((current) => !current)}>{preferencesOpen ? 'Hide Preferences' : 'Preferences'}</ActionButton>
            <ActionButton tone="secondary" disabled={loading || workingId === 'all' || counts.unread === 0} onClick={() => void markAllRead()}>{workingId === 'all' ? 'Updating…' : 'Mark all read'}</ActionButton>
            <ActionButton tone="secondary" disabled={loading} onClick={() => void loadMessages()}>{loading ? 'Refreshing…' : 'Refresh'}</ActionButton>
          </>
        )}
      />
        {error && <AlertBanner tone="danger">{error}</AlertBanner>}
        {preferencesOpen && <NotificationPreferencesPanel driverMode />}

        <div className="min-w-0">
          {loading ? (
            <EmptyState compact title="Loading notifications…" />
          ) : visibleMessages.length === 0 ? (
            <EmptyState compact title={tab === 'load_alerts' ? 'No load alerts match this view' : 'No notifications match this filter'} />
          ) : (
            <Panel>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Notification</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {displayedMessages.map(({notification:message,key,count,unread,representative}) => (
                    <TableRow key={message.id} data-state={message.read_at ? 'read' : 'unread'}>
                      <TableCell>
                        <strong>{message.title}</strong>
                        <small className="block text-muted-foreground">{typeLabel(message.type)}</small>
                        {representative && key && count>1 && <Button type="button" variant="ghost" size="sm" aria-expanded={expandedAlertGroups.has(key)} onClick={()=>setExpandedAlertGroups(previous=>{const next=new Set(previous);if(next.has(key))next.delete(key);else next.add(key);return next;})}>{expandedAlertGroups.has(key)?'Collapse':'Expand'} {count} identical alerts ({unread} unread)</Button>}
                      </TableCell>
                      <TableCell>{message.body?.trim() || 'Open XDrive for details.'}</TableCell>
                      <TableCell>{formatDateTime(message.created_at)}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {LOAD_ALERT_TYPES.has(String(message.type ?? '')) && <StatusBadge value="Load alert" tone="blue" />}
                          <StatusBadge value={message.read_at ? 'Read' : 'Unread'} tone={message.read_at ? 'grey' : 'orange'} />
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-2">
                          {!message.read_at && <ActionButton tone="secondary" disabled={workingId === message.id} onClick={() => void markRead(message.id)}>Mark read</ActionButton>}
                          <ActionButton tone="secondary" disabled={workingId === message.id} onClick={() => void removeNotification(message.id)}>Remove</ActionButton>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Panel>
          )}
        </div>
      </PageContainer>
    </ProtectedRoute>
  );
}
