'use client';

import { useEffect, useState, type ReactNode } from 'react';
import PageHeader from './hercules/original/components/page-header';

export function RegisterHeaderClock({ showZone = false }: { showZone?: boolean }) {
  const [value, setValue] = useState('');
  useEffect(() => {
    const update = () => setValue(new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London',
      ...(showZone ? { timeZoneName: 'short' } : {}),
    }));
    update();
    const interval = window.setInterval(update, 15000);
    return () => window.clearInterval(interval);
  }, [showZone]);
  return <small>{value}</small>;
}

type Props = { title: ReactNode; summary?: ReactNode; controls?: ReactNode; actions?: ReactNode; tabs?: ReactNode; pagination?: ReactNode; subtabs?: ReactNode; className?: string };

/** Diary-derived page/register header. Slots contain only existing page-specific controls. */
export function OperationalRegisterHeader({ title, summary, controls, actions, tabs, pagination, subtabs, className = '' }: Props) {
  const actionSlots = controls != null || actions != null ? <>{controls}{actions}</> : undefined;
  const toolbar = tabs != null || pagination != null ? <>
    {tabs != null && <div className="min-w-0 flex-1 overflow-x-auto">{tabs}</div>}
    {pagination != null && <div className="ml-auto flex flex-wrap items-center gap-2">{pagination}</div>}
  </> : undefined;
  return <PageHeader registerHeader title={title} titleAsSlot={typeof title !== 'string' && typeof title !== 'number'}
    className={className} meta={summary} actions={actionSlots} toolbar={toolbar}
    secondaryToolbar={subtabs != null && subtabs !== false ? subtabs : undefined} />;
}
