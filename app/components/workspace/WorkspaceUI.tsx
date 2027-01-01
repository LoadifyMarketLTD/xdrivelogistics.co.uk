'use client';
import { OperationalRegisterHeader } from "./OperationalRegisterHeader";

import canonicalColours from '../../../public/brand/xdrive-colour-system-v1.json';

import { isValidElement } from 'react';
import type { CSSProperties, ReactNode, FormEvent } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './WorkspaceUI.module.css';
import { useOriginalWorkspaceSurface } from './hercules/original-workspace-surface';
import OriginalPageContainer from './hercules/original/components/page-container';
import { Button as OriginalButton, buttonVariants } from './hercules/original/components/ui/button';
import OriginalPanel from './hercules/original/components/panel';
import OriginalStatusBadge from './hercules/original/components/status-badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './hercules/original/components/ui/dialog';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from './hercules/original/components/ui/empty';
import { Alert as OriginalAlert, AlertTitle, AlertDescription } from './hercules/original/components/ui/alert';
import { Skeleton } from './hercules/original/components/ui/skeleton';
import { Spinner } from './hercules/original/components/ui/spinner';
import { Table as OriginalTable, TableHeader, TableHead, TableBody, TableRow, TableCell, TableCaption } from './hercules/original/components/ui/table';
import { SearchX, AlertTriangle, ShieldAlert, ArrowRight, ArrowUpRight, ArrowDownRight, Minus, X } from 'lucide-react';
import OriginalKpiCard from './hercules/original/components/kpi-card';
import { Input as OriginalInput } from './hercules/original/components/ui/input';
import { Label as OriginalLabel } from './hercules/original/components/ui/label';
import { NativeSelect, NativeSelectOption } from './hercules/original/components/ui/native-select';

export const workspaceTheme = {
  page: canonicalColours.colors.lightCanvas,
  surface: canonicalColours.colors.pureWhite,
  surfaceSoft: canonicalColours.colors.lightCanvas,
  surfaceMuted: canonicalColours.colors.lightCanvas,
  border: canonicalColours.colors.softGrey,
  borderStrong: canonicalColours.colors.softGrey,
  divider: canonicalColours.colors.softGrey,
  text: canonicalColours.colors.charcoal,
  muted: canonicalColours.colors.secondaryText,
  blue: canonicalColours.colors.actionBlue,
  navy: canonicalColours.colors.primaryBlue,
  orange: canonicalColours.colors.xdriveGold,
  green: canonicalColours.colors.deepGreen,
  red: canonicalColours.colors.dangerRed,
  amber: canonicalColours.colors.warningAmber,
  purple: canonicalColours.colors.royalBlue,
};

const compactShadow = 'none';

export function WorkspaceRouteTabs({
  ariaLabel,
  items,
  note,
}: {
  ariaLabel: string;
  items: Array<{ href: string; label: string }>;
  note?: ReactNode;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  const pathname = usePathname() ?? '';
  const activeHref = items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  if (originalSurface) return <nav className="flex flex-wrap items-center gap-2" role="tablist" aria-label={ariaLabel}>
    {items.map(item => {
      const active = item.href === activeHref;
      return <Link key={item.href} href={item.href} role="tab" aria-selected={active} aria-current={active ? 'page' : undefined} data-active={active ? 'true' : 'false'} className={buttonVariants({ variant: active ? 'default' : 'secondary', size: 'sm' })}>{item.label}</Link>;
    })}
    {note ? <span className="text-sm text-muted-foreground">{note}</span> : null}
  </nav>;
  return (
    <nav className="workspace-tab-strip workspace-route-tabs" role="tablist" aria-label={ariaLabel}>
      {items.map((item) => {
        const active = item.href === activeHref;
        return (
          <Link
            key={item.href}
            href={item.href}
            role="tab"
            aria-selected={active}
            aria-current={active ? 'page' : undefined}
            data-active={active ? 'true' : 'false'}
          >
            {item.label}
          </Link>
        );
      })}
      {note ? <span className="workspace-route-tabs__note">{note}</span> : null}
    </nav>
  );
}

export function PageFrame({ children, maxWidth }: { children: ReactNode; maxWidth?: number }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <OriginalPageContainer className="xdrive-page-frame min-w-0" style={typeof maxWidth === 'number' ? { maxWidth } : undefined}>{children}</OriginalPageContainer>;
  return (
    <div
      className={`xdrive-page-frame ${styles.pageFrame}`}
      style={typeof maxWidth === 'number' ? { maxWidth } : undefined}
    >
      {children}
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions, meta, tabs }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode; meta?: ReactNode; tabs?: ReactNode }) {
  return (
    <OperationalRegisterHeader title={<h1>{title}</h1>} summary={<>{eyebrow && <small>{eyebrow}</small>}{description && <span>{description}</span>}{meta}</>} actions={actions} tabs={tabs} />
  );
}

export function WorkspaceDialog({
  ariaLabel,
  title,
  description,
  children,
  actions,
  headerActions,
  subheader,
  footerLeading,
  onDismiss,
  dismissDisabled = false,
  width = 620,
  maxHeight = 720,
}: {
  ariaLabel: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  headerActions?: ReactNode;
  subheader?: ReactNode;
  footerLeading?: ReactNode;
  onDismiss?: () => void;
  dismissDisabled?: boolean;
  width?: number;
  maxHeight?: number;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) {
    const canDismiss = Boolean(onDismiss) && !dismissDisabled;
    return <Dialog open onOpenChange={open => { if (!open && canDismiss) onDismiss?.(); }}>
      <DialogContent aria-label={ariaLabel} {...(!description ? { "aria-describedby": undefined } : {})}
        showCloseButton={false} style={{ width: 'min(calc(100vw - 2rem), ' + width + 'px)', maxWidth: 'none', maxHeight: 'min(calc(100dvh - 2rem), ' + maxHeight + 'px)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        onEscapeKeyDown={event => { if (!canDismiss) event.preventDefault(); }}
        onPointerDownOutside={event => { if (!canDismiss) event.preventDefault(); }}
        onInteractOutside={event => { if (!canDismiss) event.preventDefault(); }}>
        <DialogHeader className="shrink-0">
          <div className="flex flex-wrap items-start justify-between gap-2"><DialogTitle>{title}</DialogTitle>{headerActions}</div>
          {description ? <DialogDescription asChild><div>{description}</div></DialogDescription> : null}
        </DialogHeader>
        {subheader ? <div className="shrink-0 border-b pb-3">{subheader}</div> : null}
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {actions || footerLeading ? <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t pt-3"><div>{footerLeading}</div>{actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}</footer> : null}
      </DialogContent>
    </Dialog>;
  }
  return (
    <div
      className={styles.workspaceDialogOverlay}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && onDismiss && !dismissDisabled) onDismiss();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={styles.workspaceDialog}
        style={{
          '--workspace-dialog-max-width': `${width}px`,
          '--workspace-dialog-max-height': `${maxHeight}px`,
        } as CSSProperties}
      >
        <header className={styles.workspaceDialogHeader}>
          <div className={styles.workspaceDialogHeaderCopy}>
            <strong className={styles.workspaceDialogTitle}>{title}</strong>
            {description ? <span className={styles.workspaceDialogDescription}>{description}</span> : null}
          </div>
          {headerActions ? <div className={styles.workspaceDialogHeaderActions}>{headerActions}</div> : null}
        </header>
        {subheader ? <div className={styles.workspaceDialogSubheader}>{subheader}</div> : null}
        <div className={styles.workspaceDialogBody}>{children}</div>
        {actions || footerLeading ? (
          <footer className={styles.workspaceDialogFooter}>
            {footerLeading ? <div className={styles.workspaceDialogFooterLeading}>{footerLeading}</div> : <span />}
            {actions ? <div className={styles.workspaceDialogFooterActions}>{actions}</div> : null}
          </footer>
        ) : null}
      </section>
    </div>
  );
}

export function OperationalToolbar({ children }: { children: ReactNode }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <div className="flex flex-wrap items-center gap-2">{children}</div>;
  return <div className={styles.operationalToolbar}>{children}</div>;
}

export function ActionButton({ children, onClick, tone = 'primary', disabled = false, type = 'button', title }: { children: ReactNode; onClick?: () => void; tone?: 'primary' | 'success' | 'warning' | 'danger' | 'secondary'; disabled?: boolean; type?: 'button' | 'submit'; title?: string }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) {
    const variant = { primary: 'default', success: 'positive', warning: 'commercial', danger: 'danger', secondary: 'secondary' } as const;
    return <OriginalButton data-action-tone={tone} title={title} type={type} disabled={disabled} onClick={onClick} variant={variant[tone]} size="sm">{children}</OriginalButton>;
  }
  const palette = {
    primary: { bg: workspaceTheme.blue, color: '#fff', border: workspaceTheme.blue },
    success: { bg: workspaceTheme.green, color: '#fff', border: workspaceTheme.green },
    warning: { bg: workspaceTheme.orange, color: '#172033', border: workspaceTheme.orange },
    danger: { bg: '#fff', color: workspaceTheme.red, border: '#fecaca' },
    secondary: { bg: '#fff', color: workspaceTheme.text, border: workspaceTheme.borderStrong },
  }[tone];
  return <button className="owner-ref-hook-action-button" data-action-tone={tone} title={title} type={type} disabled={disabled} onClick={onClick} style={{ border: `1px solid ${palette.border}`, background: disabled ? '#e2e8f0' : palette.bg, color: disabled ? '#64748b' : palette.color, borderRadius: '4px', padding: '0 12px', height: '32px', fontSize: '12px', fontWeight: 600, cursor: disabled ? 'not-allowed' : 'pointer', boxShadow: tone === 'secondary' || tone === 'danger' ? 'none' : compactShadow, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px', whiteSpace: 'nowrap' }}>{children}</button>;
}

export function KpiGrid({ children }: { children: ReactNode }) {
  return <ExchangeKpiStrip>{children}</ExchangeKpiStrip>;
}

export function ExchangeKpiStrip({ children }: { children: ReactNode }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" aria-label="Operational key performance indicators">{children}</section>;
  return (
    <section className={styles.exchangeKpiStrip} aria-label="Operational key performance indicators">
      {children}
    </section>
  );
}

/** Trend / delta indicator for a KpiCard. Direction controls the arrow glyph; sentiment controls colour. */
export type KpiTrend = {
  /** Display text, e.g. "+12 %" or "−3". */
  delta: string;
  /** Arrow direction only — independent of whether the change is good or bad. */
  direction: 'up' | 'down' | 'neutral';
  /**
   * Semantic presentation tone, derived from the metric's business meaning.
   * An upward movement can be negative (e.g. overdue invoices) and a downward
   * movement can be positive (e.g. incident count). Defaults to `'neutral'`
   * when omitted so that callers must be explicit about good/bad.
   */
  sentiment?: 'positive' | 'negative' | 'neutral';
  /** Optional context label, e.g. "vs last month". */
  label?: string;
};

/** Colour lookup keyed by semantic sentiment, not by arrow direction. */
export const SENTIMENT_COLORS: Record<NonNullable<KpiTrend['sentiment']>, string> = {
  positive: workspaceTheme.green,
  negative: workspaceTheme.red,
  neutral: workspaceTheme.muted,
};

export const TREND_ARROWS: Record<KpiTrend['direction'], string> = {
  up: '↑',
  down: '↓',
  neutral: '→',
};

export type WorkspaceCardTone = 'blue' | 'green' | 'orange' | 'red' | 'purple' | 'navy';

const WORKSPACE_CARD_TONES: Record<WorkspaceCardTone, string> = {
  blue: workspaceTheme.blue,
  green: workspaceTheme.green,
  orange: workspaceTheme.orange,
  red: workspaceTheme.red,
  purple: workspaceTheme.purple,
  navy: workspaceTheme.navy,
};

function getWorkspaceCardStyle({
  tone,
  interactive,
  minHeight = '72px',
  maxHeight = '80px',
}: {
  tone: WorkspaceCardTone;
  interactive: boolean;
  minHeight?: string;
  maxHeight?: string;
}): CSSProperties {
  return {
    textAlign: 'left',
    background: workspaceTheme.surface,
    border: `1px solid ${workspaceTheme.border}`,
    borderLeft: `3px solid ${WORKSPACE_CARD_TONES[tone]}`,
    borderRadius: '4px',
    padding: '8px 10px',
    minHeight,
    maxHeight,
    boxShadow: compactShadow,
    cursor: interactive ? 'pointer' : 'default',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    overflow: 'hidden',
    width: '100%',
  };
}

export function KpiCard({
  label,
  value,
  detail,
  tone = 'blue',
  onClick,
  icon,
  trend,
  ariaLabel,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  tone?: WorkspaceCardTone;
  onClick?: () => void;
  icon?: ReactNode;
  /** Optional trend / delta indicator shown below the value. */
  trend?: KpiTrend;
  /** Accessible label for the card. Defaults to the label text when omitted. */
  ariaLabel?: string;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) {
    const originalTone = { blue: 'primary', green: 'success', orange: 'warning', red: 'danger', purple: 'accent', navy: 'primary' } as const;
    const TrendIcon = trend?.direction === 'up' ? ArrowUpRight : trend?.direction === 'down' ? ArrowDownRight : Minus;
    const trendTone = trend?.sentiment === 'positive' ? 'text-emerald-600' : trend?.sentiment === 'negative' ? 'text-red-600' : 'text-muted-foreground';
    return <OriginalKpiCard label={label} value={value} iconContent={icon} tone={originalTone[tone]} onClick={onClick} ariaLabel={ariaLabel ?? label} sharedMetric
      hint={trend ? undefined : detail}
      trendContent={trend ? <span className={'flex flex-wrap items-center gap-1 ' + trendTone}><TrendIcon aria-hidden="true" className="size-3.5"/><span>{trend.delta}</span>{trend.label ? <span className="text-muted-foreground">{trend.label}</span> : null}</span> : undefined}/>;
  }
  const color = WORKSPACE_CARD_TONES[tone];
  /*
   * Section 8 numeric contract:
   * tile height: 72px target, max 80px
   * padding: 8px 10px
   * label: 11px / 14px / 600
   * value: 22px / 26px / 700
   * accent bar: 3px left border
   * No min-height 100px+.
   */
  const cardStyle = getWorkspaceCardStyle({ tone, interactive: Boolean(onClick) });
  const computedAriaLabel = ariaLabel ?? label;
  const content = (
    <>
      <div style={{ color: workspaceTheme.muted, fontSize: '11px', fontWeight: 600, lineHeight: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
        <span>{label}</span>
        {icon && <span aria-hidden="true" style={{ color, fontSize: '12px', flexShrink: 0 }}>{icon}</span>}
      </div>
      <div style={{ color: workspaceTheme.text, fontSize: '22px', fontWeight: 700, lineHeight: '26px', whiteSpace: 'nowrap' }}>{value}</div>
      {(detail || trend) && (
        <div style={{ fontSize: '11px', lineHeight: '14px', color: workspaceTheme.muted, display: 'flex', alignItems: 'center', gap: '4px' }}>
          {trend && (
            <>
              <span aria-hidden="true" style={{ color: SENTIMENT_COLORS[trend.sentiment ?? 'neutral'], fontWeight: 900 }}>{TREND_ARROWS[trend.direction]}</span>
              <span style={{ color: SENTIMENT_COLORS[trend.sentiment ?? 'neutral'], fontWeight: 700 }}>{trend.delta}</span>
              {trend.label && <span>{trend.label}</span>}
            </>
          )}
          {!trend && detail}
        </div>
      )}
    </>
  );
  if (!onClick) return <div data-workspace-kpi-card="true" role="group" aria-label={computedAriaLabel} style={cardStyle}>{content}</div>;
  return <button data-workspace-kpi-card="true" aria-label={computedAriaLabel} onClick={onClick} type="button" style={cardStyle}>{content}</button>;
}

export function ActionCard({
  label,
  description,
  actionLabel = 'Open',
  tone = 'navy',
  onClick,
  icon,
  ariaLabel,
}: {
  label: string;
  description?: ReactNode;
  actionLabel?: ReactNode;
  tone?: WorkspaceCardTone;
  onClick?: () => void;
  icon?: ReactNode;
  ariaLabel?: string;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) {
    const originalTone = { blue: 'primary', green: 'success', orange: 'warning', red: 'danger', purple: 'accent', navy: 'primary' } as const;
    return <OriginalKpiCard label={label} value={actionLabel} iconContent={icon} tone={originalTone[tone]} onClick={onClick} ariaLabel={ariaLabel ?? label}
      hint={<span className="flex items-center justify-between gap-2"><span>{description}</span><ArrowRight className="size-4 shrink-0" aria-hidden="true"/></span>}/>;
  }
  const color = WORKSPACE_CARD_TONES[tone];
  const cardStyle = getWorkspaceCardStyle({ tone, interactive: Boolean(onClick) });
  const computedAriaLabel = ariaLabel ?? label;
  const content = (
    <>
      <div style={{ color: workspaceTheme.muted, fontSize: '11px', fontWeight: 600, lineHeight: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
        <span style={{ minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
        {icon && <span aria-hidden="true" style={{ color, fontSize: '12px', flexShrink: 0 }}>{icon}</span>}
      </div>
      <div style={{ color: workspaceTheme.text, fontSize: '22px', fontWeight: 700, lineHeight: '26px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{actionLabel}</div>
      {description ? (
        <div style={{ fontSize: '11px', lineHeight: '14px', color: workspaceTheme.muted, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
          <span style={{ minWidth: 0 }}>{description}</span>
          <span aria-hidden="true" style={{ color, fontSize: '14px', fontWeight: 700, flexShrink: 0 }}>→</span>
        </div>
      ) : (
        <div style={{ fontSize: '11px', lineHeight: '14px', color: workspaceTheme.muted, display: 'flex', justifyContent: 'flex-end' }}>
          <span aria-hidden="true" style={{ color, fontSize: '14px', fontWeight: 700, flexShrink: 0 }}>→</span>
        </div>
      )}
    </>
  );
  if (!onClick) return <div role="group" aria-label={computedAriaLabel} style={cardStyle}>{content}</div>;
  return <button aria-label={computedAriaLabel} onClick={onClick} type="button" style={cardStyle}>{content}</button>;
}

export function Panel({ title, description, actions, children, style, flush = false }: { title?: string; description?: string; actions?: ReactNode; children: ReactNode; style?: CSSProperties; flush?: boolean }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <OriginalPanel title={title} description={description} actions={actions} style={style} bodyClassName={flush ? 'p-0' : 'p-4'}>{children}</OriginalPanel>;
  return (
    <section className="xdrive-panel" style={{ background: workspaceTheme.surface, border: `1px solid ${workspaceTheme.border}`, borderRadius: '4px', boxShadow: compactShadow, overflow: 'hidden', ...style }}>
      {(title || description || actions) && <div className="xdrive-panel__header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '8px 10px', minHeight: '36px', borderBottom: `1px solid ${workspaceTheme.border}`, flexWrap: 'wrap', background: workspaceTheme.surfaceMuted }}><div>{title && <h2 className="xdrive-panel__title" style={{ margin: 0, color: workspaceTheme.text, fontSize: '13px', fontWeight: 600, lineHeight: '18px' }}>{title}</h2>}{description && <p className="xdrive-panel__description" style={{ margin: '2px 0 0', color: workspaceTheme.muted, fontSize: '11px', lineHeight: '14px' }}>{description}</p>}</div>{actions && <div className="xdrive-panel__actions" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>{actions}</div>}</div>}
      <div className={`xdrive-panel__body${flush ? ' xdrive-panel__body--flush' : ''}`} style={{ padding: flush ? 0 : '10px' }}>{children}</div>
    </section>
  );
}

/**
 * OperationalPageLayout
 *
 * Top-level page frame derived from CX reference measurements:
 * - Viewport: 1920×1080
 * - App frame padding: 12px
 * - Max content width: 1480px
 * - Two-panel variant: shared 165px search aside + 1fr main content
 *
 * Use `searchPanel` to render the left OperationalFilters sidebar.
 * Omit `searchPanel` for full-width single-panel pages (e.g. Dashboard).
 */
export function OperationalPageLayout({
  children,
  searchPanel,
  maxWidth,
  style,
}: {
  children: ReactNode;
  /** Optional left search/filter panel. When provided, the layout switches to
   *  the shared 165px aside + flexible main two-column grid. */
  searchPanel?: ReactNode;
  maxWidth?: number;
  style?: CSSProperties;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <OriginalPageContainer style={{ ...(typeof maxWidth === 'number' ? { maxWidth } : {}), ...style }}>
    {searchPanel ? <div className="grid gap-4 lg:grid-cols-3"><section aria-label="Search and filters" className="min-w-0">{searchPanel}</section><div className="min-w-0 space-y-4 lg:col-span-2">{children}</div></div> : children}
  </OriginalPageContainer>;
  return (
    <div
      className={`xdrive-operational-page-layout ${styles.operationalPageLayout}`}
      style={{ ...(typeof maxWidth === 'number' ? { ['--xdrive-page-max-width' as string]: `${maxWidth}px` } : {}), ...style } as CSSProperties}
    >
      {searchPanel ? (
        <div className={`xdrive-operational-page-layout__two-panel ${styles.operationalPageLayoutTwoPanel}`}>
          <aside
            className={`xdrive-operational-page-layout__search-aside ${styles.operationalPageLayoutSearchAside}`}
            aria-label="Search and filters"
          >
            {searchPanel}
          </aside>
          <main className={`xdrive-operational-page-layout__main ${styles.operationalPageLayoutMain}`}>{children}</main>
        </div>
      ) : (
        <main className={`xdrive-operational-page-layout__main ${styles.operationalPageLayoutMain}`}>{children}</main>
      )}
    </div>
  );
}

/**
 * OperationalCard
 *
 * Card primitive derived from CX reference card anatomy:
 * - Border: 1px solid #D8DEE8 (border-first, no shadow)
 * - Border-radius: 4px
 * - Header padding: 8px 12px — measured from CX diary and activity cards
 * - Body padding: 12px
 * - Footer padding: 8px 12px, background #F4F6F8
 * - Title: 14px / 600   Subtitle: 11px / 400
 *
 * Replaces ad-hoc `Panel` usage when strict CX density is required.
 */
export function OperationalCard({
  title,
  subtitle,
  actions,
  children,
  footer,
  flush = false,
  style,
  className,
  as: Tag = 'section',
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  flush?: boolean;
  style?: CSSProperties;
  className?: string;
  as?: 'section' | 'article' | 'div';
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <OriginalPanel as={Tag} title={title} description={subtitle} actions={actions} footer={footer} style={style} className={className} bodyClassName={flush ? 'p-0' : 'p-4'}>{children}</OriginalPanel>;
  return (
    <Tag className={`xdrive-operational-card ${styles.operationalCard}${className ? ` ${className}` : ''}`} style={style}>
      {(title || subtitle || actions) && (
        <div className={`xdrive-operational-card__header ${styles.operationalCardHeader}`}>
          <div className={styles.operationalCardHeaderText}>
            {title && <h3 className={styles.operationalCardTitle}>{title}</h3>}
            {subtitle && <p className={styles.operationalCardSubtitle}>{subtitle}</p>}
          </div>
          {actions && (
            <div className={styles.operationalCardHeaderActions}>{actions}</div>
          )}
        </div>
      )}
      <div className={`xdrive-operational-card__body${flush ? ' xdrive-operational-card__body--flush' : ''} ${flush ? styles.operationalCardBodyFlush : styles.operationalCardBody}`}>
        {children}
      </div>
      {footer && <div className={styles.operationalCardFooter}>{footer}</div>}
    </Tag>
  );
}

/**
 * OperationalFilterField
 *
 * Single labelled field row within an OperationalFilters panel.
 * Provides consistent label + control layout with optional clear button.
 *
 * Measurements from CX search panel:
 * - Label: 11px / 600 uppercase
 * - Input/select height: 32px (XDrive spec, CX ≈ 28–30px)
 * - Gap label→control: 2px
 * - Clearable inputs show an × button inline
 */
export function OperationalFilterField({
  label,
  htmlFor,
  children,
}: {
  label?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <div className="grid min-w-0 gap-2">{label ? <OriginalLabel htmlFor={htmlFor}>{label}</OriginalLabel> : null}{children}</div>;
  return (
    <div className={styles.operationalFilterField}>
      {label && (
        <label htmlFor={htmlFor} className={styles.operationalFilterLabel}>
          {label}
        </label>
      )}
      {children}
    </div>
  );
}

/**
 * OperationalFilterInput
 *
 * Controlled text input for use inside OperationalFilterField.
 * Optionally renders an inline × clear button (matches CX panel pattern).
 */
export function OperationalFilterInput({
  id,
  value,
  onChange,
  onClear,
  placeholder,
  type = 'text',
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  placeholder?: string;
  type?: 'text' | 'date' | 'number';
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <div className="flex min-w-0 items-center gap-2"><OriginalInput id={id} type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/>{onClear && value ? <OriginalButton type="button" size="icon-sm" variant="secondary" onClick={onClear} aria-label="Clear field"><X aria-hidden="true"/></OriginalButton> : null}</div>;
  return (
    <div className={styles.operationalFilterInputRow}>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={styles.operationalFilterInput}
      />
      {onClear && value && (
        <button
          type="button"
          onClick={onClear}
          className={styles.operationalFilterClearBtn}
          aria-label="Clear field"
        >
          ×
        </button>
      )}
    </div>
  );
}

/**
 * OperationalFilterSelect
 *
 * Controlled select for use inside OperationalFilterField.
 */
export function OperationalFilterSelect({
  id,
  value,
  onChange,
  options,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <NativeSelect className="w-full" id={id} value={value} onChange={e=>onChange(e.target.value)}>{options.map(opt=><NativeSelectOption key={opt.value} value={opt.value}>{opt.label}</NativeSelectOption>)}</NativeSelect>;
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={styles.operationalFilterSelect}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

/**
 * OperationalFilters
 *
 * Full search/filter panel derived from CX reference measurements:
 *
 * CX Search Panel anatomy (screenshots: Diary, Loads pages):
 * - Panel width:  220px (spec: "left filter rail: 220px")
 * - Background:   #ffffff, border: 1px solid #D8DEE8
 * - Header:       8px 10px padding, uppercase 12px/600 title, #F4F6F8 background
 * - Body:         8px 10px padding, 6px gap between fields
 * - Footer:       8px 10px padding, 4px gap between buttons
 * - Search btn:   32px height, full-width, #35a853 green
 * - Clear btn:    32px height, full-width, secondary (white + border)
 *
 * Compose fields using OperationalFilterField, OperationalFilterInput,
 * OperationalFilterSelect as children.
 */
export function OperationalFilters({
  title = 'Search Panel',
  children,
  onSearch,
  onClear,
  saveAsDefault,
  onSaveAsDefaultChange,
  footer,
}: {
  /** Panel heading. Defaults to "Search Panel". */
  title?: string;
  /** Filter fields — compose with OperationalFilterField. */
  children?: ReactNode;
  /** Called when the Search button is pressed. */
  onSearch?: (e: FormEvent<HTMLFormElement>) => void;
  /** Called when the Clear button is pressed. */
  onClear?: () => void;
  /** "Save as Default" checkbox state. */
  saveAsDefault?: boolean;
  onSaveAsDefaultChange?: (checked: boolean) => void;
  /** Optional custom footer content rendered below the buttons. */
  footer?: ReactNode;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <aside aria-label={title}><OriginalPanel title={title} bodyClassName="p-4"><form onSubmit={e=>{e.preventDefault();onSearch?.(e);}} className="space-y-4">
    <div className="grid gap-3">{children}</div><div className="grid gap-3 border-t pt-3">
      {onSaveAsDefaultChange !== undefined ? <OriginalLabel><input type="checkbox" checked={!!saveAsDefault} onChange={e=>onSaveAsDefaultChange(e.target.checked)} className="size-4"/>Save as Default</OriginalLabel> : null}
      {onSearch ? <OriginalButton type="submit" variant="positive">Search</OriginalButton> : null}
      {onClear ? <OriginalButton type="button" variant="secondary" onClick={onClear}>Clear</OriginalButton> : null}
      {footer}
    </div></form></OriginalPanel></aside>;
  return (
    <aside className={`xdrive-operational-filters ${styles.operationalFilters}`} aria-label={title}>
      <div className={styles.operationalFiltersHeader}>
        <h2 className={styles.operationalFiltersTitle}>{title}</h2>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSearch?.(e);
        }}
      >
        <div className={styles.operationalFiltersBody}>{children}</div>
        <div className={styles.operationalFiltersFooter}>
          {onSaveAsDefaultChange !== undefined && (
            <label className={styles.operationalFiltersSaveRow}>
              <input
                type="checkbox"
                checked={!!saveAsDefault}
                onChange={(e) => onSaveAsDefaultChange(e.target.checked)}
                className={styles.operationalFiltersSaveCheckbox}
              />
              Save as Default
            </label>
          )}
          {onSearch && (
            <button type="submit" className={styles.operationalFiltersSearchBtn}>
              Search
            </button>
          )}
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              className={styles.operationalFiltersClearBtn}
            >
              Clear
            </button>
          )}
          {footer}
        </div>
      </form>
    </aside>
  );
}

export function FinancialSummaryPanel({
  items,
}: {
  items: Array<{ label: string; detail?: string; value: ReactNode; color: string; background: string }>;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <OriginalPanel bodyClassName="divide-y">{items.map(item=><div key={item.label} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" style={{background:item.background,color:item.color}}><div className="min-w-0"><div className="text-sm font-medium">{item.label}</div>{item.detail ? <div className="text-xs">{item.detail}</div> : null}</div><strong className="text-sm font-semibold tabular-nums">{item.value}</strong></div>)}</OriginalPanel>;
  return (
    <div className={styles.financialSummaryPanel}>
      {items.map((item) => (
        <div key={item.label} className={styles.financialSummaryRow} style={{ ['--xdrive-finance-row-bg' as const]: item.background, ['--xdrive-finance-row-color' as const]: item.color } as CSSProperties}>
          <span className={styles.financialSummaryLabel}>
            {item.label}
            {item.detail && <span className={styles.financialSummaryDetail}>{item.detail}</span>}
          </span>
          <strong className={styles.financialSummaryValue}>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

export function OperationalMetricList({
  items,
}: {
  items: Array<{ label: string; value: ReactNode; tone?: StatusBadgeTone }>;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <dl className="divide-y">{items.map(item=><div key={item.label} className="flex flex-wrap items-center justify-between gap-2 py-2"><dt className="text-sm text-muted-foreground">{item.label}</dt><dd>{typeof item.value==='string'||typeof item.value==='number'?<StatusBadge value={String(item.value)} tone={item.tone}/>:item.value}</dd></div>)}</dl>;
  return (
    <div className={styles.operationalMetricList}>
      {items.map((item) => (
        <div key={item.label} className={styles.operationalMetricRow}>
          <span className={styles.operationalMetricLabel}>{item.label}</span>
          {typeof item.value === 'string' || typeof item.value === 'number'
            ? <StatusBadge value={String(item.value)} tone={item.tone} />
            : item.value}
        </div>
      ))}
    </div>
  );
}

export function OperationalLinkList({
  items,
  showTrailingArrow = true,
  compact = false,
}: {
  items: Array<{ key: string; label: ReactNode; meta?: ReactNode; value?: ReactNode; onClick?: () => void }>;
  showTrailingArrow?: boolean;
  compact?: boolean;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <div className="divide-y">{items.map(item=>{
    const content=<><span className="min-w-0 flex-1 text-left"><span className={compact?'text-xs font-medium':'text-sm font-medium'}>{item.label}</span>{item.meta ? <span className="block text-xs text-muted-foreground">{item.meta}</span> : null}</span>{item.value!=null ? <span>{item.value}</span> : showTrailingArrow ? <ArrowRight className="size-4 shrink-0" aria-hidden="true"/> : null}</>;
    return item.onClick ? <OriginalButton key={item.key} variant="ghost" className="h-auto w-full justify-between whitespace-normal py-2" onClick={item.onClick}>{content}</OriginalButton> : <div key={item.key} className="flex items-center justify-between gap-2 py-2">{content}</div>;
  })}</div>;
  return (
    <div className={compact ? styles.operationalLinkListCompact : styles.operationalLinkList}>
      {items.map((item) => {
        const content = (
          <>
            <span className={styles.operationalLinkCopy}>
              <span className={compact ? styles.operationalLinkLabelCompact : styles.operationalLinkLabel}>{item.label}</span>
              {item.meta ? <span className={styles.operationalLinkMeta}>{item.meta}</span> : null}
            </span>
            {item.value != null
              ? <span className={styles.operationalLinkValue}>{item.value}</span>
              : showTrailingArrow ? <span aria-hidden="true" className={styles.operationalLinkArrow}>→</span> : null}
          </>
        );

        if (!item.onClick) {
          return (
            <div key={item.key} className={compact ? styles.operationalLinkRowCompact : styles.operationalLinkRow}>
              {content}
            </div>
          );
        }

        return (
          <button key={item.key} type="button" onClick={item.onClick} className={compact ? styles.operationalLinkButtonCompact : styles.operationalLinkButton}>
            {content}
          </button>
        );
      })}
    </div>
  );
}

export function ComplianceSummaryPanel({
  rows,
  total,
}: {
  rows: Array<{ label: string; count: number; color: string; background: string; border: string }>;
  total: number;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) {
    if (total <= 0) return <EmptyState compact title="No compliance documents on record."/>;
    return <div className="space-y-3"><div className="divide-y">{rows.map(row=><div key={row.label} className="flex items-center gap-2 py-2 text-sm"><span className="size-2.5 shrink-0 rounded-full border" style={{background:row.background,borderColor:row.border}}/><span className="flex-1">{row.label}</span><strong className="tabular-nums" style={{color:row.color}}>{row.count}</strong><span className="text-xs text-muted-foreground">{Math.round(row.count/total*100)}%</span></div>)}</div><div className="flex h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">{rows.filter(row=>row.count>0).map(row=><div key={row.label} style={{width:(row.count/total*100)+'%',background:row.color}}/>)}</div></div>;
  }
  if (total <= 0) {
    return <div className={styles.complianceSummaryEmpty}>No compliance documents on record.</div>;
  }
  return (
    <div>
      <div className={styles.complianceSummaryRows}>
        {rows.map((row) => {
          const pct = Math.round((row.count / total) * 100);
          return (
            <div key={row.label} className={styles.complianceSummaryRow}>
              <div className={styles.complianceSummaryDot} style={{ ['--xdrive-dot-bg' as const]: row.background, ['--xdrive-dot-border' as const]: row.border } as CSSProperties} />
              <span className={styles.complianceSummaryLabel}>{row.label}</span>
              <strong className={styles.complianceSummaryCount} style={{ color: row.color }}>{row.count}</strong>
              <span className={styles.complianceSummaryPct}>{pct}%</span>
            </div>
          );
        })}
      </div>
      <div className={styles.complianceSummaryMeter}>
        {rows.filter((row) => row.count > 0).map((row) => (
          <div key={`bar-${row.label}`} style={{ width: `${(row.count / total) * 100}%`, background: row.color }} />
        ))}
      </div>
    </div>
  );
}

export function TwoColumn({ children, rightWidth = 'minmax(290px, 1fr)' }: { children: ReactNode; rightWidth?: string }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <div className="grid items-start gap-4 lg:grid-cols-2" data-hercules-two-column style={rightWidth !== 'minmax(290px, 1fr)' ? { ['--hercules-columns' as const]: 'minmax(0,1fr) ' + rightWidth } as CSSProperties : undefined}>{children}</div>;
  return <div style={{ display: 'grid', gridTemplateColumns: `minmax(0, 0.79fr) ${rightWidth}`, gap: '12px', alignItems: 'start' }} className="xdrive-two-column">{children}</div>;
}

export function QuickActionGrid({
  actions,
}: {
  actions: Array<{ key: string; label: string; onClick: () => void; trailing?: ReactNode }>;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <div className="grid gap-2 sm:grid-cols-2">{actions.map(action=><OriginalButton key={action.key} variant="secondary" className="justify-between whitespace-normal" onClick={action.onClick}><span>{action.label}</span>{action.trailing ?? <ArrowRight aria-hidden="true"/>}</OriginalButton>)}</div>;
  return (
    <div className={styles.quickActionGrid}>
      {actions.map((action) => (
        <button
          key={action.key}
          type="button"
          onClick={action.onClick}
          className={styles.quickActionButton}
        >
          <span>{action.label}</span>
          {action.trailing ?? <span aria-hidden="true">→</span>}
        </button>
      ))}
    </div>
  );
}

export function DateRangeSelector({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <NativeSelect aria-label="Date range" value={value} onChange={event=>onChange(event.target.value)}>{options.map(option=><NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}</NativeSelect>;
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={styles.selectorControl}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function SavedViewSelector({
  value,
  onChange,
  options,
  label = 'Saved view',
}: {
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  label?: string;
}) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <OriginalLabel><span>{label}</span><NativeSelect value={value} onChange={event=>onChange(event.target.value)}>{options.map(option=><NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}</NativeSelect></OriginalLabel>;
  return (
    <label className={styles.savedViewSelector}>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className={styles.selectorControl}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function WorkspaceActivityFeed({
  items,
  error,
  classNames,
  labelColor,
  timeColor,
  background,
  onItemClick,
}: {
  items: Array<{ id: string; label: string; reference: string | null; created_at: string; href?: string | null }>;
  error: string;
  classNames: {
    root: string;
    title: string;
    track: string;
    item: string;
    time: string;
    error: string;
  };
  labelColor: string;
  timeColor: string;
  background: string;
  onItemClick?: (href: string, itemId: string) => void;
}) {
  if (items.length === 0 && !error) return null;
  return (
    <div className={`${styles.workspaceActivityFeed} ${classNames.root}`} style={{ ['--xdrive-feed-bg' as const]: background } as CSSProperties} aria-live="polite" aria-label="Activity feed">
      <div className={`${styles.workspaceActivityFeedTitle} ${classNames.title}`} style={{ color: labelColor }}>
        ● ACTIVITY
      </div>
      {items.length > 0 ? (
        <div className={`${styles.workspaceActivityFeedTrack} ${classNames.track}`}>
          {[...items, ...items].map((item, index) => {
            const time = new Date(item.created_at).toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'UTC',
            });
            const text = `${item.label}${item.reference ? ` – ${item.reference}` : ''}`;
            return (
              <span key={`${item.id}-${index}`} className={`${styles.workspaceActivityFeedItem} ${classNames.item}`}>
                <span className={`${styles.workspaceActivityFeedTime} ${classNames.time}`} style={{ color: timeColor }}>
                  {time}
                </span>
                {item.href ? (
                  <button
                    type="button"
                    className={styles.workspaceActivityFeedItemButton}
                    onClick={() => onItemClick?.(item.href as string, item.id)}
                    aria-label={`Open activity item ${text}`}
                  >
                    {text}
                  </button>
                ) : (
                  text
                )}
              </span>
            );
          })}
        </div>
      ) : (
        <div className={classNames.error}>{error}</div>
      )}
    </div>
  );
}

/** Explicit tone values for StatusBadge — keyed by semantic intent, never inferred from display text. */
export type StatusBadgeTone = 'green' | 'blue' | 'orange' | 'red' | 'grey' | 'purple';

type StatusBadgeColorPalette = { bg: string; color: string; border: string };

/** Deterministic colour palette lookup for StatusBadge — keyed by explicit tone. */
export const STATUS_BADGE_COLORS: Record<StatusBadgeTone, StatusBadgeColorPalette> = {
  green:  { bg: '#ecfdf3', color: '#166534', border: '#bbf7d0' },
  blue:   { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  orange: { bg: '#fffbeb', color: '#92400e', border: '#fde68a' },
  red:    { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' },
  grey:   { bg: '#f8fafc', color: '#475569', border: '#e2e8f0' },
  purple: { bg: '#faf5ff', color: '#7e22ce', border: '#e9d5ff' },
};

export function StatusBadge({ value, tone, ariaLabel }: { value: string; tone?: StatusBadgeTone; ariaLabel?: string }) {
  const originalSurface = useOriginalWorkspaceSurface();
  const normalised = String(value || 'unknown').trim().toLowerCase();
  const resolvedTone: StatusBadgeTone = tone ?? (normalised.includes('delivered') || normalised.includes('completed') || normalised.includes('active') || normalised.includes('approved') || normalised === 'paid' || normalised === 'ready' ? 'green' : normalised.includes('late') || normalised.includes('overdue') || normalised.includes('failed') || normalised.includes('cancel') || normalised.includes('error') || normalised.includes('dispute') ? 'red' : normalised.includes('pending') || normalised.includes('waiting') || normalised.includes('quoted') ? 'orange' : normalised.includes('draft') ? 'grey' : 'blue');
  const colors = STATUS_BADGE_COLORS[resolvedTone];
  const label = normalised.replace(/[_-]+/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
  if (originalSurface) {
    const originalTone = { green: 'success', blue: 'primary', orange: 'warning', red: 'danger', grey: 'neutral', purple: 'accent' } as const;
    return <OriginalStatusBadge tone={originalTone[resolvedTone]} ariaLabel={ariaLabel} dot={false}>{label}</OriginalStatusBadge>;
  }
  return <span className="xdrive-status-badge" aria-label={ariaLabel} style={{ display: 'inline-flex', alignItems: 'center', border: `1px solid ${colors.border}`, background: colors.bg, color: colors.color, borderRadius: '999px', padding: '0.18rem 0.45rem', fontSize: '0.7rem', fontWeight: 800, whiteSpace: 'nowrap' }}>{label}</span>;
}

/** Semantic tone values for SemanticStatusBadge — keyed by intent, never inferred from display text. */
export type SemanticStatusBadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

type SemanticStatusBadgeColorPalette = { bg: string; color: string; border: string };

/** Deterministic colour palette for SemanticStatusBadge — keyed by explicit semantic tone only. */
export const SEMANTIC_STATUS_BADGE_COLORS: Record<SemanticStatusBadgeTone, SemanticStatusBadgeColorPalette> = {
  neutral: { bg: '#f8fafc', color: '#475569', border: '#e2e8f0' },
  info:    { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  success: { bg: '#ecfdf3', color: '#166534', border: '#bbf7d0' },
  warning: { bg: '#fffbeb', color: '#92400e', border: '#fde68a' },
  danger:  { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' },
};

/**
 * Explicit-only status badge. Presentation is derived solely from `tone`; the
 * supplied `label` is rendered verbatim and never inspected for semantic meaning.
 * Omitting `tone` resolves to `neutral` — never to a colour inferred from text.
 */
export function SemanticStatusBadge({ label, tone = 'neutral', ariaLabel }: { label: string; tone?: SemanticStatusBadgeTone; ariaLabel?: string }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <OriginalStatusBadge tone={tone} ariaLabel={ariaLabel} dot={false}>{label}</OriginalStatusBadge>;
  const colors = SEMANTIC_STATUS_BADGE_COLORS[tone];
  return <span className="xdrive-status-badge" aria-label={ariaLabel} style={{ display: 'inline-flex', alignItems: 'center', border: `1px solid ${colors.border}`, background: colors.bg, color: colors.color, borderRadius: '999px', padding: '0.18rem 0.45rem', fontSize: '0.7rem', fontWeight: 800, whiteSpace: 'nowrap' }}>{label}</span>;
}

export function EmptyState({ title, description, action, icon, compact = false }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode; compact?: boolean }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <Empty className={compact ? 'p-6' : undefined} data-compact={String(compact)}>
    <EmptyHeader><EmptyMedia variant="icon">{icon ?? <SearchX aria-hidden="true"/>}</EmptyMedia><EmptyTitle>{title}</EmptyTitle>{description ? <EmptyDescription>{description}</EmptyDescription> : null}</EmptyHeader>
    {action ? <EmptyContent>{action}</EmptyContent> : null}
  </Empty>;
  const defaultIcon = <div className="owner-ref-hook-empty-state__icon" style={{ width: '38px', height: '38px', borderRadius: '10px', background: '#eff6ff', color: workspaceTheme.blue, display: 'grid', placeItems: 'center', margin: '0 auto 0.58rem', fontWeight: 900 }}>X</div>;
  if (compact) {
    return (
      <div className="owner-ref-hook-empty-state owner-ref-hook-empty-state--compact" data-compact="true" style={{ padding: '10px', color: workspaceTheme.muted, fontSize: '12px' }}>
        <div className="xdrive-empty-state__content" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span aria-hidden="true">—</span>
          <span className="owner-ref-hook-empty-state__title" style={{ fontWeight: 600, color: workspaceTheme.text }}>{title}</span>
          {action && <span className="owner-ref-hook-empty-state__action" style={{ marginLeft: '4px' }}>{action}</span>}
        </div>
        {description && <p className="xdrive-empty-state__description" style={{ margin: '4px 0 0 16px', fontSize: '11px', color: workspaceTheme.muted, lineHeight: 1.4 }}>{description}</p>}
      </div>
    );
  }
  return <div className="owner-ref-hook-empty-state" data-compact="false" style={{ minHeight: '160px', display: 'grid', placeItems: 'center', textAlign: 'center', padding: '1.7rem' }}><div className="owner-ref-hook-empty-state__content">{icon ?? defaultIcon}<h3 className="owner-ref-hook-empty-state__title" style={{ margin: 0, color: workspaceTheme.text, fontSize: '0.95rem' }}>{title}</h3>{description && <p className="xdrive-empty-state__description" style={{ margin: '0.3rem auto 0', color: workspaceTheme.muted, fontSize: '0.78rem', maxWidth: '500px', lineHeight: 1.45 }}>{description}</p>}{action && <div className="owner-ref-hook-empty-state__action" style={{ marginTop: '0.72rem' }}>{action}</div>}</div></div>;
}

// ─── Standardized state primitives ──────────────────────────────────────────

/** Number of skeleton lines to show in `LoadingState` when no explicit count is supplied. */
export const LOADING_STATE_DEFAULT_ROWS = 3;

/**
 * Presentation-only loading state. Renders labelled skeleton bars and an
 * accessible `role="status"` region. No data fetching or side-effects.
 *
 * @param label  Screen-reader / visible label (e.g. "Loading shipments…"). Defaults to "Loading…".
 * @param rows   Number of skeleton content bars to render. Defaults to `LOADING_STATE_DEFAULT_ROWS`.
 */
export function LoadingState({ label = 'Loading\u2026', rows = LOADING_STATE_DEFAULT_ROWS }: { label?: string; rows?: number }) {
  const originalSurface = useOriginalWorkspaceSurface();
  const safeRows = Math.max(1, rows);
  if (originalSurface) return <div role="status" aria-busy="true" aria-label={label} className="flex flex-col items-center gap-3 p-6">
    <div className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner aria-hidden="true"/>{label}</div>
    <div className="w-full max-w-sm space-y-2">{Array.from({ length: safeRows }, (_, i) => <Skeleton key={i} aria-hidden="true" className={i % 2 === 0 ? 'h-3 w-full' : 'h-3 w-3/4'}/>)}</div>
  </div>;
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className="xdrive-loading-state"
      style={{ minHeight: '160px', display: 'grid', placeItems: 'center', padding: '1.7rem' }}
    >
      <div style={{ width: '100%', maxWidth: '420px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.9rem', justifyContent: 'center' }}>
          <span
            aria-hidden="true"
            className="xdrive-loading-spinner"
            style={{
              display: 'inline-block',
              width: '18px',
              height: '18px',
              borderRadius: '50%',
              border: `3px solid ${workspaceTheme.border}`,
              borderTopColor: workspaceTheme.blue,
              animation: 'xdrive-spin 0.8s linear infinite',
            }}
          />
          <span style={{ color: workspaceTheme.muted, fontSize: '0.78rem', fontWeight: 700 }}>{label}</span>
        </div>
        {Array.from({ length: safeRows }, (_, i) => (
          <div
            key={i}
            className="xdrive-skeleton-bar"
            aria-hidden="true"
            style={{
              height: '12px',
              borderRadius: '6px',
              background: workspaceTheme.surfaceMuted,
              marginBottom: '0.5rem',
              width: i % 2 === 0 ? '100%' : '72%',
            }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Presentation-only error state. Caller supplies the error message explicitly;
 * no business logic, retry mechanism, or auth session access.
 * Optional `onRetry` renders an accessible retry button supplied by the caller.
 * Optional `action` renders a caller-supplied ReactNode (e.g. a link) after the retry button.
 *
 * @param message  Required error description to display.
 * @param onRetry  Optional retry callback. When supplied, a retry button is rendered.
 * @param action   Optional caller-supplied ReactNode (e.g. "Go back" link). Rendered only when explicitly supplied.
 */
export function ErrorState({ message, onRetry, action, icon }: { message: string; onRetry?: () => void; action?: ReactNode; icon?: ReactNode }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <OriginalAlert variant="destructive">{icon ?? <AlertTriangle aria-hidden="true"/>}<AlertTitle>Something went wrong</AlertTitle><AlertDescription>{message}</AlertDescription>{onRetry || action ? <div className="flex flex-wrap items-center gap-2">{onRetry ? <OriginalButton size="sm" variant="secondary" onClick={onRetry}>Retry</OriginalButton> : null}{action}</div> : null}</OriginalAlert>;
  const defaultIcon = (
    <div
      aria-hidden="true"
      style={{
        width: '38px',
        height: '38px',
        borderRadius: '10px',
        background: '#fef2f2',
        color: workspaceTheme.red,
        display: 'grid',
        placeItems: 'center',
        margin: '0 auto 0.58rem',
        fontWeight: 900,
        fontSize: '1.1rem',
      }}
    >
      !
    </div>
  );
  return (
    <div
      role="alert"
      className="xdrive-error-state"
      style={{ minHeight: '160px', display: 'grid', placeItems: 'center', textAlign: 'center', padding: '1.7rem' }}
    >
      <div>
        {icon ?? defaultIcon}
        <h3 style={{ margin: 0, color: workspaceTheme.text, fontSize: '0.9rem' }}>Something went wrong</h3>
        <p style={{ margin: '0.3rem auto 0', color: workspaceTheme.muted, fontSize: '0.74rem', maxWidth: '500px', lineHeight: 1.45 }}>{message}</p>
        {onRetry && (
          <div style={{ marginTop: '0.72rem' }}>
            <button
              type="button"
              onClick={onRetry}
              style={{
                border: `1px solid ${workspaceTheme.border}`,
                background: workspaceTheme.surface,
                color: workspaceTheme.blue,
                borderRadius: '8px',
                padding: '0.4rem 0.9rem',
                fontSize: '0.72rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Retry
            </button>
          </div>
        )}
        {action && <div style={{ marginTop: '0.72rem' }}>{action}</div>}
      </div>
    </div>
  );
}

/**
 * Presentation-only permission-denied state. Derives no permissions itself;
 * caller supplies `reason` text and an optional `action` element (e.g. a link
 * to request access). No auth session, role, company or Supabase access.
 *
 * @param reason  Optional explanation shown beneath the heading. Defaults to a generic message.
 * @param action  Optional ReactNode rendered as a CTA (e.g. "Request Access" link/button).
 */
export type PermissionDeniedStateProps = {
  reason?: string;
  action?: ReactNode;
  icon?: ReactNode;
};

export function PermissionDeniedState({ reason, action, icon }: PermissionDeniedStateProps) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <OriginalAlert>{icon ?? <ShieldAlert aria-hidden="true"/>}<AlertTitle>Access restricted</AlertTitle><AlertDescription>{reason ?? 'You do not have permission to view this content.'}</AlertDescription>{action ? <div>{action}</div> : null}</OriginalAlert>;
  const defaultIcon = (
    <div
      aria-hidden="true"
      style={{
        width: '38px',
        height: '38px',
        borderRadius: '10px',
        background: '#fffbeb',
        color: workspaceTheme.amber,
        display: 'grid',
        placeItems: 'center',
        margin: '0 auto 0.58rem',
        fontWeight: 900,
        fontSize: '1.1rem',
      }}
    >
      ⊘
    </div>
  );
  return (
    <div
      role="alert"
      className="xdrive-permission-denied-state"
      style={{ minHeight: '160px', display: 'grid', placeItems: 'center', textAlign: 'center', padding: '1.7rem' }}
    >
      <div>
        {icon ?? defaultIcon}
        <h3 style={{ margin: 0, color: workspaceTheme.text, fontSize: '0.9rem' }}>Access restricted</h3>
        <p style={{ margin: '0.3rem auto 0', color: workspaceTheme.muted, fontSize: '0.74rem', maxWidth: '500px', lineHeight: 1.45 }}>
          {reason ?? 'You do not have permission to view this content.'}
        </p>
        {action && <div style={{ marginTop: '0.72rem' }}>{action}</div>}
      </div>
    </div>
  );
}

/**
 * Variant-controlled shared state primitive. `variant` alone selects ARIA semantics,
 * visual structure and interactivity. No auth, role, company, workspace or Supabase logic.
 *
 * - `'loading'`    → role="status"; non-interactive skeleton; never shows an action.
 * - `'empty'`      → caller-supplied title/description preserved verbatim; optional icon/action.
 * - `'error'`      → role="alert"; caller message preserved verbatim; optional icon/retry/action.
 * - `'permission'` → role="alert"; optional reason; optional icon/action; derives no permissions.
 *
 * Delegates to `LoadingState`, `EmptyState`, `ErrorState` or `PermissionDeniedState`; does
 * not duplicate their visual implementations and preserves all backward-compatible exports.
 */
export type WorkspaceStateProps =
  | { variant: 'loading'; label?: string; rows?: number }
  | { variant: 'empty'; title?: string; description?: string; icon?: ReactNode; action?: ReactNode }
  | { variant: 'error'; message: string; icon?: ReactNode; onRetry?: () => void; action?: ReactNode }
  | { variant: 'permission'; reason?: string; icon?: ReactNode; action?: ReactNode };

export function WorkspaceState(props: WorkspaceStateProps) {
  switch (props.variant) {
    case 'loading':
      return <LoadingState label={props.label} rows={props.rows} />;
    case 'empty':
      return <EmptyState title={props.title ?? 'No records found'} description={props.description} icon={props.icon} action={props.action} />;
    case 'error':
      return <ErrorState message={props.message} icon={props.icon} onRetry={props.onRetry} action={props.action} />;
    case 'permission':
      return <PermissionDeniedState reason={props.reason} icon={props.icon} action={props.action} />;
  }
}

// DataTable is the compatibility adapter for caller-rendered cells. A JSX cell
// stringifies to "[object Object]", which is not a valid unique row identity.
// Extract the same visible reference a user sees, including nested elements.
function dataTableCellIdentity(cell: ReactNode): string {
  if (typeof cell === 'string' || typeof cell === 'number' || typeof cell === 'bigint') return String(cell);
  if (Array.isArray(cell)) return cell.map(dataTableCellIdentity).filter(Boolean).join(' ');
  if (isValidElement<{ children?: ReactNode; id?: string; value?: string | number; 'aria-label'?: string }>(cell)) {
    return dataTableCellIdentity(cell.props.children)
      || String(cell.props.id ?? cell.props.value ?? cell.props['aria-label'] ?? '');
  }
  return '';
}

export function DataTable({ columns, rows, empty }: { columns: string[]; rows: ReactNode[][]; empty?: ReactNode }) {
  return (
    <OperationalTable
      columns={columns.map((column, index) => ({
        id: `column-${index}`,
        header: column,
        cell: (row: ReactNode[]) => row[index] ?? '—',
        isAction: /action/i.test(column),
      }))}
      rows={rows}
      getRowKey={(row) => row.map(dataTableCellIdentity).filter(Boolean).join('|')}
      empty={empty}
    />
  );
}

export function AlertBanner({ tone = 'warning', children }: { tone?: 'warning' | 'danger' | 'success' | 'info'; children: ReactNode }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) {
    const colors = { warning: 'text-amber-800', danger: 'text-destructive', success: 'text-emerald-700', info: 'text-cyan-800' } as const;
    return <OriginalAlert variant={tone === 'danger' ? 'destructive' : 'default'} data-alert-tone={tone} className={colors[tone]}>{tone === 'warning' || tone === 'danger' ? <AlertTriangle aria-hidden="true"/> : null}{children}</OriginalAlert>;
  }
  const alertStyles = { warning: { bg: '#fffbeb', border: '#fde68a', color: '#92400e' }, danger: { bg: '#fef2f2', border: '#fecaca', color: '#991b1b' }, success: { bg: '#f0fdf4', border: '#bbf7d0', color: '#166534' }, info: { bg: '#eff6ff', border: '#bfdbfe', color: '#1e40af' } }[tone];
  return <div className="xdrive-alert-banner" style={{ background: alertStyles.bg, border: `1px solid ${alertStyles.border}`, color: alertStyles.color, borderRadius: '8px', padding: '0.65rem 0.78rem', fontSize: '0.76rem', fontWeight: 650, marginBottom: '0.75rem', lineHeight: 1.45 }}>{children}</div>;
}

export function QuickActions({ actions }: { actions: Array<{ label: string; description?: string; onClick: () => void; badge?: ReactNode }> }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <div className="grid gap-2">{actions.map(action=><OriginalButton key={action.label} variant="secondary" className="h-auto w-full justify-between whitespace-normal py-3" onClick={action.onClick}><span className="min-w-0 text-left"><strong className="block">{action.label}</strong>{action.description ? <span className="block text-xs text-muted-foreground">{action.description}</span> : null}</span><span className="flex items-center gap-2">{action.badge}<ArrowRight aria-hidden="true"/></span></OriginalButton>)}</div>;
  return <div style={{ display: 'grid', gap: '0.38rem' }}>{actions.map((action) => <button key={action.label} type="button" onClick={action.onClick} style={{ width: '100%', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', alignItems: 'center', gap: '0.55rem', border: `1px solid ${workspaceTheme.border}`, borderRadius: '8px', padding: '0.58rem 0.64rem', background: workspaceTheme.surfaceSoft, color: workspaceTheme.text, textAlign: 'left', cursor: 'pointer' }}><span><strong style={{ display: 'block', fontSize: '0.73rem' }}>{action.label}</strong>{action.description && <small style={{ color: workspaceTheme.muted, fontSize: '0.65rem' }}>{action.description}</small>}</span><span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>{action.badge}<span aria-hidden="true">→</span></span></button>)}</div>;
}

export function ProgressSteps({ steps, currentIndex }: { steps: string[]; currentIndex: number }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <ol className="flex min-w-0 gap-2 overflow-x-auto">{steps.map((step,index)=><li key={step} aria-current={index===currentIndex?'step':undefined} className="min-w-20 flex-1 space-y-2"><span aria-hidden="true" className={'block h-1.5 rounded-full '+(index<=currentIndex?'bg-primary':'bg-muted')}/><span className={index===currentIndex?'text-xs font-semibold text-primary':'text-xs text-muted-foreground'}>{step}</span></li>)}</ol>;
  return <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(steps.length, 1)}, minmax(72px,1fr))`, gap: '0.3rem', overflowX: 'auto', paddingBottom: '0.2rem' }}>{steps.map((step, index) => { const complete = index < currentIndex; const current = index === currentIndex; return <div key={step} style={{ minWidth: '72px' }}><div style={{ height: '4px', borderRadius: '999px', background: complete || current ? workspaceTheme.blue : '#e2e8f0' }} /><div style={{ marginTop: '0.32rem', fontSize: '0.61rem', color: current ? workspaceTheme.blue : complete ? workspaceTheme.text : workspaceTheme.muted, fontWeight: current ? 850 : 650 }}>{step}</div></div>; })}</div>;
}

export function SettingsLayout({ navigation, activeId, onNavigate, children }: { navigation: Array<{ id: string; label: string; description?: string }>; activeId: string; onNavigate: (id: string) => void; children: ReactNode }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <div className="grid gap-4 lg:grid-cols-3"><aside aria-label="Settings sections"><OriginalPanel bodyClassName="grid gap-2 p-3">{navigation.map(item=><OriginalButton key={item.id} variant={item.id===activeId?'default':'secondary'} className="h-auto w-full justify-start whitespace-normal py-2 text-left" aria-current={item.id===activeId?'page':undefined} onClick={()=>onNavigate(item.id)}><span><strong className="block">{item.label}</strong>{item.description?<span className="block text-xs">{item.description}</span>:null}</span></OriginalButton>)}</OriginalPanel></aside><div className="min-w-0 lg:col-span-2">{children}</div></div>;
  return <div className="xdrive-settings-layout" style={{ display: 'grid', gridTemplateColumns: '230px minmax(0,1fr)', gap: '0.8rem', alignItems: 'start' }}><aside style={{ background: '#fff', border: `1px solid ${workspaceTheme.border}`, borderRadius: '9px', padding: '0.45rem', position: 'sticky', top: '72px' }}>{navigation.map((item) => { const active = item.id === activeId; return <button key={item.id} type="button" onClick={() => onNavigate(item.id)} style={{ width: '100%', border: 0, borderLeft: `3px solid ${active ? workspaceTheme.blue : 'transparent'}`, borderRadius: '7px', background: active ? '#eff6ff' : 'transparent', color: active ? workspaceTheme.blue : workspaceTheme.text, padding: '0.58rem 0.62rem', textAlign: 'left', cursor: 'pointer', marginBottom: '0.15rem' }}><strong style={{ display: 'block', fontSize: '0.72rem' }}>{item.label}</strong>{item.description && <small style={{ display: 'block', color: workspaceTheme.muted, marginTop: '0.1rem', fontSize: '0.62rem', lineHeight: 1.3 }}>{item.description}</small>}</button>; })}</aside><div style={{ minWidth: 0 }}>{children}</div></div>;
}

export function FormSection({ title, description, children, actions }: { title: string; description?: string; children: ReactNode; actions?: ReactNode }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) return <OriginalPanel title={title} description={description} actions={actions} bodyClassName="p-4">{children}</OriginalPanel>;
  return <section style={{ background: '#fff', border: `1px solid ${workspaceTheme.border}`, borderRadius: '9px', marginBottom: '0.75rem', overflow: 'hidden' }}><div style={{ padding: '0.75rem 0.85rem', borderBottom: `1px solid ${workspaceTheme.border}`, display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'flex-start', flexWrap: 'wrap' }}><div><h2 style={{ margin: 0, fontSize: '0.9rem', color: workspaceTheme.text }}>{title}</h2>{description && <p style={{ margin: '0.2rem 0 0', color: workspaceTheme.muted, fontSize: '0.7rem', lineHeight: 1.4 }}>{description}</p>}</div>{actions}</div><div style={{ padding: '0.85rem' }}>{children}</div></section>;
}

// ─── Action Centre primitives ────────────────────────────────────────────────
// Presentation-only; no role, company, workspace, route, permission or
// data-fetching logic. Callers supply all data; these components only render.

/** Priority levels for an Action Centre item. */
export type ActionCentreItemPriority = 'critical' | 'high' | 'medium' | 'low';

/** Status values for an Action Centre item. */
export type ActionCentreItemStatus = 'open' | 'in_progress' | 'resolved';

/** Optional call-to-action rendered only when explicitly supplied by the caller. Exactly one action must be provided. */
export type ActionCentreItemCta =
  /** Link variant — renders an anchor; `onClick` must be absent. */
  | { label: string; href: string; onClick?: never }
  /** Button variant — renders a button; `href` must be absent. */
  | { label: string; onClick: () => void; href?: never };

/** Data contract for a single Action Centre item. Contains only display fields. */
export type ActionCentreItem = {
  /** Stable, unique identifier for the item (used as React key). */
  id: string;
  /** Primary heading text. */
  title: string;
  /** Optional supporting description. */
  description?: string;
  /** Explicit priority — presentation colour is derived from this field, not from the title text. */
  priority: ActionCentreItemPriority;
  /** Explicit status — presentation colour is derived from this field, not from the title text. */
  status: ActionCentreItemStatus;
  /** Pre-formatted due label/date string, e.g. "Due 3 Aug" or "Overdue 2d". Never parsed by the component. */
  dueLabel?: string;
  /** Pre-formatted entity or reference label, e.g. "Job #JB-1042" or "Invoice INV-88". */
  entityLabel?: string;
  /** Pre-formatted assignee label, e.g. "J. Smith". */
  assigneeLabel?: string;
  /** Optional CTA rendered only when explicitly supplied. */
  cta?: ActionCentreItemCta;
};

type BadgePalette = { bg: string; color: string; border: string };

/** Colour lookup for priority badges — keyed by explicit priority, never inferred from text. */
export const ACTION_CENTRE_PRIORITY_COLORS: Record<ActionCentreItemPriority, BadgePalette> = {
  critical: { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' },
  high:     { bg: '#fffbeb', color: '#92400e', border: '#fde68a' },
  medium:   { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  low:      { bg: '#f8fafc', color: '#475569', border: '#e2e8f0' },
};

/** Colour lookup for status badges — keyed by explicit status, never inferred from text. */
export const ACTION_CENTRE_STATUS_COLORS: Record<ActionCentreItemStatus, BadgePalette> = {
  open:        { bg: '#fffbeb', color: '#92400e', border: '#fde68a' },
  in_progress: { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  resolved:    { bg: '#f0fdf4', color: '#166534', border: '#bbf7d0' },
};

/** Human-readable labels for priority and status fields. */
export const ACTION_CENTRE_PRIORITY_LABELS: Record<ActionCentreItemPriority, string> = {
  critical: 'Critical',
  high:     'High',
  medium:   'Medium',
  low:      'Low',
};

export const ACTION_CENTRE_STATUS_LABELS: Record<ActionCentreItemStatus, string> = {
  open:        'Open',
  in_progress: 'In Progress',
  resolved:    'Resolved',
};

/** Renders a single Action Centre item as a card. Presentation-only; no data fetching. */
export function ActionCentreItemCard({ item }: { item: ActionCentreItem }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (originalSurface) {
    const priorityTone={critical:'danger',high:'warning',medium:'info',low:'neutral'} as const;
    const statusTone={open:'warning',in_progress:'primary',resolved:'success'} as const;
    return <OriginalPanel as="article" ariaLabel={item.title} title={item.title} description={item.description}
      actions={<><OriginalStatusBadge tone={priorityTone[item.priority]}>{ACTION_CENTRE_PRIORITY_LABELS[item.priority]}</OriginalStatusBadge><OriginalStatusBadge tone={statusTone[item.status]}>{ACTION_CENTRE_STATUS_LABELS[item.status]}</OriginalStatusBadge></>}
      bodyClassName="space-y-3 p-4">
      {item.dueLabel || item.entityLabel || item.assigneeLabel ? <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">{item.entityLabel?<span>{item.entityLabel}</span>:null}{item.dueLabel?<span>{item.dueLabel}</span>:null}{item.assigneeLabel?<span>{item.assigneeLabel}</span>:null}</div>:null}
      {item.cta ? item.cta.href ? <Link href={item.cta.href} className={buttonVariants({variant:'secondary',size:'sm'})}>{item.cta.label}<ArrowRight aria-hidden="true"/></Link> : <OriginalButton variant="secondary" size="sm" onClick={item.cta.onClick}>{item.cta.label}<ArrowRight aria-hidden="true"/></OriginalButton> : null}
    </OriginalPanel>;
  }
  const priorityPalette = ACTION_CENTRE_PRIORITY_COLORS[item.priority];
  const statusPalette = ACTION_CENTRE_STATUS_COLORS[item.status];
  return (
    <article aria-label={item.title} className={styles.actionCentreItem}>
      <span
        aria-hidden="true"
        className={styles.actionCentreItemRail}
        style={{ ['--xdrive-action-rail' as const]: priorityPalette.color } as CSSProperties}
      />
      <div className={styles.actionCentreItemHeader}>
        <div className={styles.actionCentreItemContent}>
          <div className={styles.actionCentreItemTitle}>{item.title}</div>
          {item.description && <div className={styles.actionCentreItemDescription}>{item.description}</div>}
        </div>
        <div className={styles.actionCentreItemBadges}>
          <span
            className={`xdrive-action-centre-badge ${styles.actionCentreBadge}`}
            style={{
              ['--xdrive-action-badge-bg' as const]: priorityPalette.bg,
              ['--xdrive-action-badge-color' as const]: priorityPalette.color,
              ['--xdrive-action-badge-border' as const]: priorityPalette.border,
            } as CSSProperties}
          >
            {ACTION_CENTRE_PRIORITY_LABELS[item.priority]}
          </span>
          <span
            className={`xdrive-action-centre-badge ${styles.actionCentreBadge}`}
            style={{
              ['--xdrive-action-badge-bg' as const]: statusPalette.bg,
              ['--xdrive-action-badge-color' as const]: statusPalette.color,
              ['--xdrive-action-badge-border' as const]: statusPalette.border,
            } as CSSProperties}
          >
            {ACTION_CENTRE_STATUS_LABELS[item.status]}
          </span>
        </div>
      </div>
      {(item.dueLabel || item.entityLabel || item.assigneeLabel) && (
        <div className={styles.actionCentreMeta}>
          {item.entityLabel && <span className={styles.actionCentreMetaValue}>{item.entityLabel}</span>}
          {item.dueLabel && <span className={styles.actionCentreDue}>{item.dueLabel}</span>}
          {item.assigneeLabel && <span className={styles.actionCentreMetaValue}>→ {item.assigneeLabel}</span>}
        </div>
      )}
      {item.cta && (
        <div className={styles.actionCentreCta}>
          {item.cta.href ? (
            <a href={item.cta.href} className={styles.actionCentreLinkAnchor}>{item.cta.label} →</a>
          ) : (
            <button type="button" onClick={item.cta.onClick} className={styles.actionCentreLinkButton}>{item.cta.label} →</button>
          )}
        </div>
      )}
    </article>
  );
}

/** Renders a list of Action Centre items. Handles empty state. Presentation-only; no data fetching. */
export function ActionCentreList({ items, empty }: { items: ActionCentreItem[]; empty?: ReactNode }) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (items.length === 0) return <>{empty ?? <EmptyState title="No action items" description="There are no outstanding action items at this time." />}</>;
  return (
    <div className={originalSurface ? "grid gap-3" : styles.actionCentreList}>
      {items.map((item) => <ActionCentreItemCard key={item.id} item={item} />)}
    </div>
  );
}

// ─── Operational Table primitives ────────────────────────────────────────────
// Presentation-only reusable typed table contract. Callers supply typed rows,
// column definitions, cell renderers and stable row keys. No role, company,
// permission, status-colour mapping, sorting, filtering or data-fetching logic.

/** Horizontal alignment for an OperationalTable column. */
export type OperationalTableAlign = 'left' | 'center' | 'right';

/** Definition for a single column in an OperationalTable. */
export type OperationalTableColumn<TRow> = {
  /** Stable unique id for the column (used as React key). */
  id: string;
  /** Header text rendered inside `<th scope="col">`. */
  header: string;
  /** Render function returning the cell content for a given row. Returns only caller-supplied content. */
  cell: (row: TRow) => ReactNode;
  /** Horizontal alignment of the column header and cells. Defaults to `'left'`. */
  align?: OperationalTableAlign;
  /** Optional CSS width hint applied to the column, e.g. `'120px'` or `'10%'`. */
  width?: string;
  /** Enables table-header sorting affordance for this column. */
  sortable?: boolean;
  /** Extracts a sortable value used when `sortable` is enabled. */
  sortValue?: (row: TRow) => string | number | null | undefined;
  /** Marks this as a canonical action column. */
  isAction?: boolean;
  /** Renders plain string content as canonical status badges. */
  semanticStatus?: boolean;
};

export type OperationalTableSort = {
  columnId: string;
  direction: 'asc' | 'desc';
};

/** Props for OperationalTable. */
export type OperationalTableProps<TRow> = {
  /** Column definitions in the order they should appear. */
  columns: OperationalTableColumn<TRow>[];
  /** Rows of caller-supplied authorised data to render. */
  rows: TRow[];
  /** Returns a stable unique key string for each row. Must not use the row index. */
  getRowKey: (row: TRow) => string;
  /** Optional accessible `<caption>` text for the table. */
  caption?: string;
  /** Custom empty-table content. Defaults to a standard empty-state message. */
  empty?: ReactNode;
  /** Loading state before rows are available. */
  loading?: boolean;
  /** Error text for failed data load. */
  error?: string | null;
  /** Retry handler for error state. */
  onRetry?: () => void;
  /** Optional search/filter/action slots rendered above the table. */
  searchSlot?: ReactNode;
  filterSlot?: ReactNode;
  actionsSlot?: ReactNode;
  /** Optional result count shown in the toolbar. */
  resultsCount?: number;
  /** Controlled sort state. */
  sort?: OperationalTableSort | null;
  /** Sort change callback. */
  onSortChange?: (next: OperationalTableSort | null) => void;
};

/** Reusable, accessible, presentation-only operational data table. */
export function OperationalTable<TRow>({
  columns,
  rows,
  getRowKey,
  caption,
  empty,
  loading,
  error,
  onRetry,
  searchSlot,
  filterSlot,
  actionsSlot,
  resultsCount,
  sort,
  onSortChange,
}: OperationalTableProps<TRow>) {
  const originalSurface = useOriginalWorkspaceSurface();
  if (loading) return <WorkspaceState variant="loading" label="Loading records…" rows={5} />;
  if (error) return <WorkspaceState variant="error" message={error} onRetry={onRetry} />;
  if (rows.length === 0) {
    return <>{empty ?? <EmptyState title="No records found" />}</>;
  }
  const activeSortColumn = sort ? columns.find((column) => column.id === sort.columnId) : null;
  const sortedRows =
    activeSortColumn?.sortable && activeSortColumn.sortValue && sort
      ? rows.slice().sort((left, right) => {
        const leftValue = activeSortColumn.sortValue?.(left);
        const rightValue = activeSortColumn.sortValue?.(right);
        if (leftValue === rightValue) return 0;
        const safeLeft = leftValue ?? '';
        const safeRight = rightValue ?? '';
        const result =
          typeof safeLeft === 'number' && typeof safeRight === 'number'
            ? safeLeft - safeRight
            : String(safeLeft).localeCompare(String(safeRight), 'en-GB', {
              numeric: true,
              sensitivity: 'base',
            });
        return sort.direction === 'asc' ? result : result * -1;
      })
      : rows;
  if (originalSurface) return <OriginalPanel bodyClassName="p-0">
    {(searchSlot || filterSlot || actionsSlot || typeof resultsCount === 'number') ? <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
      <div className="flex flex-wrap items-center gap-2">{searchSlot}{filterSlot}</div>
      <div className="flex flex-wrap items-center gap-2">{typeof resultsCount === 'number' ? <span>{resultsCount.toLocaleString('en-GB')} results</span> : null}{actionsSlot}</div>
    </div> : null}
    <OriginalTable style={{ minWidth: Math.max(columns.length * 138, 440) }}>
      {caption ? <TableCaption>{caption}</TableCaption> : null}
      <TableHeader><TableRow>{columns.map(col => <TableHead key={col.id} scope="col" aria-sort={col.sortable ? (sort?.columnId === col.id ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none') : undefined} style={{ textAlign: col.align ?? 'left', ...(col.width ? { width: col.width } : {}) }}>
        {col.sortable ? <OriginalButton size="sm" variant="ghost" aria-label={'Sort by ' + col.header} onClick={() => {
          if (!onSortChange) return;
          if (!sort || sort.columnId !== col.id) onSortChange({ columnId: col.id, direction: 'asc' });
          else if (sort.direction === 'asc') onSortChange({ columnId: col.id, direction: 'desc' });
          else onSortChange(null);
        }}>{col.header}<span aria-hidden="true">{sort?.columnId === col.id ? (sort.direction === 'asc' ? '↑' : '↓') : '↕'}</span></OriginalButton> : col.header}
      </TableHead>)}</TableRow></TableHeader>
      <TableBody>{sortedRows.map(row => <TableRow key={getRowKey(row)}>{columns.map(col => {
        const content = col.cell(row);
        return <TableCell key={col.id} style={{ textAlign: col.align ?? 'left' }}>{col.semanticStatus && typeof content === 'string' ? <StatusBadge value={content}/> : content}</TableCell>;
      })}</TableRow>)}</TableBody>
    </OriginalTable>
  </OriginalPanel>;
  return (
    <section className={`xdrive-operational-table-container ${styles.operationalTableContainer}`}>
      {(searchSlot || filterSlot || actionsSlot || typeof resultsCount === 'number') && (
        <div className={styles.operationalTableToolbar}>
          <div className={styles.operationalTableFilters}>
            {searchSlot}
            {filterSlot}
          </div>
          <div className={styles.operationalTableMeta}>
            {typeof resultsCount === 'number' && <span>{resultsCount.toLocaleString('en-GB')} results</span>}
            {actionsSlot}
          </div>
        </div>
      )}
      <div className={styles.operationalTableScroll} style={{ overflowX: 'auto' }}>
        <table
          className={`xdrive-operational-table ${styles.operationalTable} ${styles.operationalTableMinWidth}`}
          style={{ ['--xdrive-operational-table-min-width' as const]: `${Math.max(columns.length * 138, 440)}px` } as CSSProperties}
        >
        {caption && (
          <caption className={styles.operationalTableCaption}>
            {caption}
          </caption>
        )}
        <thead>
          <tr className={styles.operationalTableHeaderRow}>
            {columns.map((col) => (
              <th
                key={col.id}
                scope="col"
                className={`xdrive-operational-table__head-cell ${styles.operationalTableHeadCell} ${col.isAction ? styles.operationalTableActionHeadCell : ''}`}
                style={{ textAlign: col.align ?? 'left', ...(col.width ? { width: col.width } : {}) }}
              >
                {col.sortable ? (
                  <button
                    type="button"
                    className={styles.operationalTableSortButton}
                    onClick={() => {
                      if (!onSortChange) return;
                      if (!sort || sort.columnId !== col.id) {
                        onSortChange({ columnId: col.id, direction: 'asc' });
                        return;
                      }
                      if (sort.direction === 'asc') {
                        onSortChange({ columnId: col.id, direction: 'desc' });
                        return;
                      }
                      onSortChange(null);
                    }}
                    aria-label={`Sort by ${col.header}`}
                  >
                    {col.header}
                    <span aria-hidden="true" className={styles.operationalTableSortGlyph}>
                      {sort?.columnId === col.id ? (sort.direction === 'asc' ? '↑' : '↓') : '↕'}
                    </span>
                  </button>
                ) : (
                  col.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((row) => (
            <tr key={getRowKey(row)} className={styles.operationalTableRow}>
              {columns.map((col) => (
                <td
                  key={col.id}
                  className={`xdrive-operational-table__cell ${styles.operationalTableCell} ${col.isAction ? styles.operationalTableActionCell : ''}`}
                  style={{ textAlign: col.align ?? 'left' }}
                >
                  {(() => {
                    const content = col.cell(row);
                    if (!col.semanticStatus || typeof content !== 'string') return content;
                    return <StatusBadge value={content} />;
                  })()}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        </table>
      </div>
    </section>
  );
}
