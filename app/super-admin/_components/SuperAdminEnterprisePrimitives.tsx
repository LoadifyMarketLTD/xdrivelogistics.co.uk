import type { ReactNode } from 'react';
import { Activity } from 'lucide-react';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import KpiCard from '../../components/workspace/hercules/original/components/kpi-card';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import WorkspaceEmptyState from '../../components/workspace/hercules/original/components/workspace-empty-state';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Alert, AlertDescription } from '../../components/workspace/hercules/original/components/ui/alert';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/workspace/hercules/original/components/ui/table';

// Existing governance data/handlers are unchanged; only the renderer is adapted
// to the installed original 4179 primitives. No demo data or new authority.
export type EnterpriseTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'unavailable';
const originalTone = (tone: EnterpriseTone) => tone === 'unavailable' ? 'neutral' as const : tone;

export function SuperAdminPage({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <PageContainer className={className}>{children}</PageContainer>;
}

export function SuperAdminPageHeader({ eyebrow, title, description, meta, icon, actions }: { eyebrow: string; title: string; description: string; meta?: ReactNode; icon?: ReactNode; actions?: ReactNode }) {
  return <PageHeader eyebrow={eyebrow} title={icon ? <span className="flex items-center gap-2">{icon}{title}</span> : title} description={description} meta={meta} actions={actions} />;
}

export function SuperAdminMetricGrid({ children }: { children: ReactNode }) {
  return <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{children}</section>;
}

export function SuperAdminMetricCard({ label, value, note, tone = 'info', valueKind = 'count' }: { label: string; value: ReactNode; valueKind?: 'count' | 'financial' | 'text'; note?: ReactNode; tone?: EnterpriseTone }) {
  const missing = value == null || (typeof value === 'string' && !value.trim());
  const unavailable = missing || (typeof value === 'string' && ['unavailable', 'unknown', 'not available', 'not recorded', 'n/a', '\u2014', '\u2013'].includes(value.trim().toLowerCase()));
  return <article className="min-w-0" data-card="enterprise-metric" data-value-kind={valueKind}>
    <KpiCard valueWrap label={label} value={missing ? null : <span data-value-kind={valueKind} className={valueKind === "financial" ? "text-xl sm:text-2xl tabular-nums" : valueKind === "text" ? "text-base font-semibold break-words" : "tabular-nums"}>{value}</span>} tone={originalTone(unavailable ? 'unavailable' : tone)} iconContent={<Activity />} hint={typeof note === 'string' ? note : undefined} />
    {note && typeof note !== 'string' ? <div className="text-sm text-muted-foreground">{note}</div> : null}
  </article>;
}

export function SuperAdminSectionCard({ title, description, actions, children, flush = false }: { title?: string; description?: string; actions?: ReactNode; children: ReactNode; flush?: boolean }) {
  return <div className="min-w-0" data-panel="enterprise"><Panel title={title} description={description} actions={title ? actions : undefined} bodyClassName={flush ? undefined : 'p-4'}>
    {!title && (description || actions) ? <div className="flex flex-wrap items-start justify-between gap-3">{description && <p className="text-sm text-muted-foreground">{description}</p>}{actions}</div> : null}
    {children}
  </Panel></div>;
}

export function SuperAdminStatusBadge({ label, tone = 'neutral' }: { label: ReactNode; tone?: EnterpriseTone }) {
  return <span data-status-chip="true"><StatusBadge tone={originalTone(tone)}>{label}</StatusBadge></span>;
}

export function SuperAdminFilterBar({ children, label }: { children: ReactNode; label?: string }) {
  return <div className="flex flex-wrap items-center gap-2" role={label ? 'group' : undefined} aria-label={label}>{children}</div>;
}

export function SuperAdminNotice({ children, tone = 'info' }: { children: ReactNode; tone?: EnterpriseTone }) {
  return <Alert data-tone={tone} role={tone === 'danger' ? 'alert' : undefined} variant={tone === 'danger' ? 'destructive' : 'default'}><AlertDescription>{children}</AlertDescription></Alert>;
}

export function SuperAdminEmptyState({ title, description }: { title: string; description?: string }) {
  return <div data-state="empty"><WorkspaceEmptyState title={title} description={description} /></div>;
}
export function SuperAdminUnavailableState({ title, description }: { title: string; description?: string }) {
  return <div data-state="unavailable" role="alert"><WorkspaceEmptyState title={title} description={description} /></div>;
}

export type SuperAdminDataColumn<T> = { key: string; label: string; render: (row: T) => ReactNode; align?: 'left' | 'right' | 'center' };

// Native original table primitives avoid a second client-side paginator on
// server-owned governance pages. Row keys, order, renderers and controls stay exact.
export function SuperAdminDataGrid<T>({ columns, rows, rowKey, minWidth = 880, mobileCards = false }: { columns: SuperAdminDataColumn<T>[]; rows: T[]; rowKey: (row: T, index: number) => string; minWidth?: number; mobileCards?: boolean }) {
  return <Table role="table" data-mobile-card-preference={mobileCards ? 'true' : undefined} style={{ minWidth: mobileCards ? Math.min(minWidth, 640) : minWidth }}>
    <TableHeader role="rowgroup"><TableRow role="row">{columns.map(column => <TableHead role="columnheader" scope="col" key={column.key} style={{ textAlign: column.align ?? 'left' }}>{column.label}</TableHead>)}</TableRow></TableHeader>
    <TableBody role="rowgroup">{rows.map((row, index) => <TableRow role="row" key={rowKey(row, index)}>{columns.map(column => <TableCell role="cell" data-label={column.label} key={column.key} style={{ textAlign: column.align ?? 'left' }} className={mobileCards ? 'whitespace-normal break-words' : undefined}>{column.render(row)}</TableCell>)}</TableRow>)}</TableBody>
  </Table>;
}

export function SuperAdminPager({ page, totalCount, canPrev, canNext, onPrev, onNext }: { page: number; totalCount: number | null; canPrev: boolean; canNext: boolean; onPrev: () => void; onNext: () => void }) {
  return <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
    <span>Page {page}{totalCount !== null ? ' \u00b7 ' + totalCount.toLocaleString() + ' total' : ''}</span>
    <div className="flex items-center gap-2"><Button data-pager-button="true" type="button" variant="secondary" size="sm" disabled={!canPrev} onClick={onPrev}>Prev</Button><Button data-pager-button="true" type="button" variant="secondary" size="sm" disabled={!canNext} onClick={onNext}>Next</Button></div>
  </div>;
}
