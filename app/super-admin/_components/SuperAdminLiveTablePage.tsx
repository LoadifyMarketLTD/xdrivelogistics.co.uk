'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ListChecks } from 'lucide-react';
import ProtectedRoute from '../../components/ProtectedRoute';
import { getAuthHeader } from '../_lib/getAuthHeader';
import { liveTableRequestUrl, liveTableErrorTitle } from '../_lib/liveTableRequest';
import {
  SuperAdminDataGrid,
  SuperAdminEmptyState,
  SuperAdminFilterBar,
  SuperAdminMetricCard,
  SuperAdminMetricGrid,
  SuperAdminNotice,
  SuperAdminPage,
  SuperAdminPageHeader,
  SuperAdminPager,
  SuperAdminSectionCard,
  SuperAdminUnavailableState,
  type SuperAdminDataColumn,
} from './SuperAdminEnterprisePrimitives';
import { Button } from "../../components/workspace/hercules/original/components/ui/button";
import { Input } from "../../components/workspace/hercules/original/components/ui/input";
import { Button as OriginalButton } from "../../components/workspace/hercules/original/components/ui/button";

export type TableColumn<T extends Record<string, unknown>> = {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
};

export type LiveTableNotice = { kind: 'note' | 'diagnostic'; message: string };

type SuperAdminLiveTablePageProps<T extends Record<string, unknown>> = {
  icon: string;
  title: string;
  sectionLabel: string;  description: string;
  endpoint: string;
  rowsField?: string;
  summaryField?: string;
  noteField?: string;
  diagnosticField?: string;
  columns: TableColumn<T>[];
  emptyMessage: string;
  pageSize?: number;
  refreshKey?: number;
  searchPlaceholder?: string;
  toolbar?: ReactNode;
  mobileCards?: boolean;
  showTotal?: boolean;
};

export function readLiveTableNotices(
  body: Record<string, unknown>,
  noteField?: string,
  diagnosticField?: string,
): LiveTableNotice[] {
  const notices: LiveTableNotice[] = [];
  if (noteField) {
    const value = body[noteField];
    if (typeof value === 'string' && value.trim()) notices.push({ kind: 'note', message: value });
  }
  if (diagnosticField) {
    const value = body[diagnosticField];
    if (typeof value === 'string' && value.trim()) notices.push({ kind: 'diagnostic', message: value });
  }
  return notices;
}

function formatSummaryValue(key: string, value: unknown) {
  if (typeof value !== 'number') return String(value ?? '—');  const lower = key.toLowerCase();
  if (lower.includes('amount') || lower.includes('revenue') || lower.includes('vat') || lower.includes('net')) {
    return `£${value.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (lower.includes('rate')) return `${value}%`;
  return value.toLocaleString();
}

type SuperAdminLiveTableViewProps<T extends Record<string, unknown>> = {
  icon: string;
  title: string;
  sectionLabel: string;
  description: string;
  columns: TableColumn<T>[];
  emptyMessage: string;
  loading: boolean;
  error: string | null;
  errorTitle?: string;
  onRetry?: () => void;
  notices: LiveTableNotice[];
  summary: Record<string, unknown> | null;
  rows: T[];
  page: number;
  hasNextPage: boolean;
  totalCount: number | null;
  onPrevPage: () => void;
  onNextPage: () => void;
  filterBar?: ReactNode;
  mobileCards?: boolean;
  showTotal?: boolean;
};

export function SuperAdminLiveTableView<T extends Record<string, unknown>>({
  icon,
  title,
  sectionLabel,
  description,
  columns,
  emptyMessage,  loading,
  error,
  errorTitle = liveTableErrorTitle(),
  onRetry,
  notices,
  summary,
  rows,
  page,
  hasNextPage,
  totalCount,
  onPrevPage,
  onNextPage,
  filterBar,
  mobileCards = false,
  showTotal = false,
}: SuperAdminLiveTableViewProps<T>) {
  const stableColumns = useMemo<SuperAdminDataColumn<T>[]>(
    () => columns.map((column) => ({ ...column })),
    [columns],
  );

  return (
    <SuperAdminPage>
      <span hidden data-legacy-page-icon={icon} />
      <SuperAdminPageHeader
        eyebrow={sectionLabel}
        title={title}
        description={description}
        icon={<ListChecks size={20} aria-hidden="true" />}
        actions={error && onRetry ? <OriginalButton size="lg" variant="secondary" type="button" onClick={onRetry}>Retry</OriginalButton> : undefined}
      />

      {error ? (
        <SuperAdminUnavailableState
          title={errorTitle}
          description={error}
        />
      ) : null}

      {!loading && !error ? notices.map((notice, index) => (
        <SuperAdminNotice key={`${notice.kind}-${index}`} tone={notice.kind === 'diagnostic' ? 'warning' : 'info'}>
          {notice.message}
        </SuperAdminNotice>
      )) : null}
      {summary && !loading && !error ? (
        <SuperAdminMetricGrid>
          {Object.entries(summary).slice(0, 6).map(([key, value]) => (
            <SuperAdminMetricCard
              key={key}
              label={key.replace(/_/g, ' ')}
              value={formatSummaryValue(key, value)}
              tone="info"
            />
          ))}
        </SuperAdminMetricGrid>
      ) : null}

      {filterBar ? <SuperAdminFilterBar>{filterBar}</SuperAdminFilterBar> : null}

      {!error ? (
        <SuperAdminSectionCard flush>
          {loading ? (
            <SuperAdminEmptyState title="Loading verified data…" />
          ) : rows.length === 0 ? (
            <SuperAdminEmptyState title={emptyMessage} />
          ) : (
            <SuperAdminDataGrid
              columns={stableColumns}
              mobileCards={mobileCards}
              rows={rows}
              rowKey={(row, rowIndex) => String((row as { id?: string }).id ?? rowIndex)}
            />
          )}

          {!loading && (page > 1 || hasNextPage || (showTotal && totalCount !== null)) ? (
            <SuperAdminPager
              page={page}
              totalCount={totalCount}
              canPrev={page > 1}
              canNext={hasNextPage}
              onPrev={onPrevPage}
              onNext={onNextPage}
            />
          ) : null}
        </SuperAdminSectionCard>
      ) : null}
    </SuperAdminPage>
  );
}
export default function SuperAdminLiveTablePage<T extends Record<string, unknown>>({
  icon: _icon,
  title,
  sectionLabel,
  description,
  endpoint,
  rowsField = 'rows',
  summaryField,
  noteField,
  diagnosticField,
  columns,
  emptyMessage,
  pageSize = 50,
  refreshKey = 0,
  searchPlaceholder,
  toolbar,
  mobileCards = false,
  showTotal = false,
}: SuperAdminLiveTablePageProps<T>) {
  const [rows, setRows] = useState<T[]>([]);
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [notices, setNotices] = useState<LiveTableNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorTitle, setErrorTitle] = useState(liveTableErrorTitle());
  const [retryKey, setRetryKey] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const builtInSearchActive = toolbar == null && Boolean(searchPlaceholder);

  useEffect(() => {
    const controller = new AbortController();
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 12_000);

    const run = async () => {
      setLoading(true);
      setError(null);
      setErrorTitle(liveTableErrorTitle());
      setNotices([]);
      setSummary(null);
      setRows([]);
      setHasNextPage(false);
      setTotalCount(null);

      try {
        const auth = await getAuthHeader();
        if (controller.signal.aborted && !timedOut) return;
        if (!auth) {
          setErrorTitle(liveTableErrorTitle(401));
          setError('No active session.');
          return;
        }

        const url = liveTableRequestUrl(endpoint, window.location.origin, builtInSearchActive ? search : undefined);
        url.searchParams.set('page', String(page));
        url.searchParams.set('limit', String(pageSize));

        const res = await fetch(`${url.pathname}${url.search}`, {
          headers: { Authorization: auth },
          cache: 'no-store',
          signal: controller.signal,
        });
        const body = await res.json().catch(() => ({}));
        if (controller.signal.aborted) {
          if (timedOut) throw new Error('Request timed out.');
          return;
        }
        if (!res.ok) {
          setErrorTitle(liveTableErrorTitle(res.status));
          const responseError = (body as Record<string, unknown> | null)?.error;
          setError(typeof responseError === 'string' && responseError.trim() ? responseError : 'The requested service is currently unavailable.');
          return;
        }

        const fieldValue = (body as Record<string, unknown>)[rowsField];
        setRows(Array.isArray(fieldValue) ? fieldValue as T[] : []);
        const pagination = (body as Record<string, unknown>).pagination as Record<string, unknown> | undefined;
        setHasNextPage(Boolean(pagination?.hasNextPage ?? false));
        setTotalCount(typeof pagination?.total === 'number' ? pagination.total : null);
        if (summaryField) {
          const value = (body as Record<string, unknown>)[summaryField];
          setSummary(value && typeof value === 'object' ? value as Record<string, unknown> : null);
        }
        setNotices(readLiveTableNotices(body as Record<string, unknown>, noteField, diagnosticField));
      } catch (cause) {
        if (controller.signal.aborted && !timedOut) return;
        setError(timedOut
          ? 'The requested service timed out. No stale data is being shown.'
          : cause instanceof Error
            ? cause.message
            : 'The requested service is currently unavailable.');
      } finally {
        window.clearTimeout(timeout);
        if (!controller.signal.aborted || timedOut) setLoading(false);
      }
    };

    void run();
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [endpoint, rowsField, summaryField, noteField, diagnosticField, page, pageSize, refreshKey, search, builtInSearchActive, retryKey]);

  return (
    <ProtectedRoute allowedRoles={['owner']}>
      <SuperAdminLiveTableView
        icon={_icon}
        mobileCards={mobileCards}
        showTotal={showTotal}
        title={title}
        sectionLabel={sectionLabel}
        description={description}
        columns={columns}
        emptyMessage={emptyMessage}
        loading={loading} error={error} errorTitle={errorTitle} onRetry={() => setRetryKey(current => current + 1)}
        notices={notices}
        summary={summary}
        rows={rows}
        page={page}
        hasNextPage={hasNextPage}
        totalCount={totalCount}
        onPrevPage={() => setPage((current) => Math.max(1, current - 1))}
        onNextPage={() => setPage((current) => current + 1)}
        filterBar={toolbar ?? (searchPlaceholder ? (
          <form onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(searchDraft.trim()); }} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', width: '100%' }}>
            <Input className="min-h-11 max-w-full" aria-label={searchPlaceholder} placeholder={searchPlaceholder} value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} style={{ minWidth: 260, flex: '1 1 320px' }} />
            <Button type="submit" size="lg" variant="secondary">Search</Button>
            {search ? <Button type="button" size="lg" variant="secondary" onClick={() => { setSearchDraft(''); setSearch(''); setPage(1); }}>Clear</Button> : null}
          </form>
        ) : undefined)}
      />
    </ProtectedRoute>
  );
}
