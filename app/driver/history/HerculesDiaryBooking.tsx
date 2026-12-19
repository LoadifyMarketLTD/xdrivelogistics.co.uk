'use client';

import type { ReactNode } from 'react';
import Panel from '../../components/workspace/hercules/panel';
import StatusBadge from '../../components/workspace/hercules/status-badge';
import { Button } from '../../components/workspace/hercules/original-button';

type DateParts = { primary: ReactNode; meta?: ReactNode };
type DetailTab = 'pod' | 'order' | 'notes' | 'history' | 'documents' | 'invoice';
const actions: { id: DetailTab; label: string }[] = [
  { id: 'pod', label: 'POD' }, { id: 'order', label: 'Order' },
  { id: 'notes', label: 'Notes' }, { id: 'history', label: 'History' },
  { id: 'documents', label: 'Documents' }, { id: 'invoice', label: 'View invoice' },
];

export function HerculesDiaryActions({ expanded, onToggle, onOpenTab, feedback, visibleTabs, disabledTabs = [], activeTab, labels = {}, children }: {
  expanded: boolean;
  onToggle: () => void;
  onOpenTab: (tab: DetailTab) => void;
  feedback?: ReactNode;
  visibleTabs: DetailTab[];
  disabledTabs?: DetailTab[];
  activeTab?: DetailTab;
  labels?: Partial<Record<DetailTab, string>>;
  children?: ReactNode;
}) {
  return <>
    <Button type="button" variant="secondary" onClick={onToggle} aria-expanded={expanded} aria-label={expanded ? 'Collapse booking' : 'Expand booking'}>{expanded ? 'Hide details' : 'Details'}</Button>
    {feedback}
    {actions.filter(action => visibleTabs.includes(action.id)).map(action => (
      <Button key={action.id} type="button" variant={expanded && activeTab === action.id ? 'default' : 'secondary'} onClick={() => onOpenTab(action.id)} disabled={disabledTabs.includes(action.id)} aria-pressed={expanded && activeTab === action.id}>
        {labels[action.id] ?? action.label}
      </Button>
    ))}
    {children}
  </>;
}

export default function HerculesDiaryBooking({ from, to, pickup, delivery, band, statusLine, statusStamp, loadId, vehicle, state, stage, expanded, footerRole, footerAriaLabel, footer, expandedContent }: {
  from: ReactNode; to: ReactNode; pickup: DateParts; delivery: DateParts;
  band: ReactNode; statusLine: ReactNode; statusStamp?: ReactNode;
  loadId: ReactNode; vehicle: string; state: string; stage: string;
  expanded: boolean; footerRole?: string; footerAriaLabel?: string;
  footer: ReactNode; expandedContent?: ReactNode;
}) {
  const tone = ['cancelled','expired','disputed','driver_declined'].includes(state) ? 'danger' : ['completed','delivered','invoiced','paid'].includes(state) || stage === 'completed' ? 'success' : stage === 'in_progress' ? 'info' : 'neutral';
  return <article data-hercules-diary-booking data-state={state} data-stage={stage}>
    <Panel>
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium text-muted-foreground">Load ID: {loadId}</span>
          <StatusBadge tone={tone}>{band}</StatusBadge>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0"><p className="text-sm text-muted-foreground">Collection</p><p className="break-words font-medium">{from}</p><p className="text-sm">{pickup.primary} {pickup.meta}</p></div>
          <div className="min-w-0"><p className="text-sm text-muted-foreground">Delivery</p><p className="break-words font-medium">{to}</p><p className="text-sm">{delivery.primary} {delivery.meta}</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"><span>{statusLine}</span><span>{vehicle}</span>{statusStamp && <span className="text-muted-foreground">{statusStamp}</span>}</div>
      </div>
      <div className="flex flex-wrap gap-2 border-t p-4" role={footerRole} aria-label={footerAriaLabel}>{footer}</div>
      {expanded && expandedContent && <div className="min-w-0 border-t p-4">{expandedContent}</div>}
    </Panel>
  </article>;
}