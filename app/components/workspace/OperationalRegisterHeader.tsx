'use client';

import { useEffect, useState, type ReactNode } from 'react';
import styles from './OperationalRegisterHeader.module.css';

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
  return <header data-xd-register-header className={`${styles.header} ${className}`}>
    <div className={styles.top}>
      <div className={styles.title}>{title}</div>
      {summary != null && <div className={styles.summary}>{summary}</div>}
      {controls != null && <div className={styles.controls}>{controls}</div>}
      {actions != null && <div className={styles.actions}>{actions}</div>}
    </div>
    {(tabs != null || pagination != null) && <div className={styles.bottom}>
      {tabs != null && <div className={styles.tabs}>{tabs}</div>}
      {pagination != null && <div className={styles.pagination}>{pagination}</div>}
    </div>}
    {subtabs != null && subtabs !== false && <div className={styles.bottom}><div className={styles.tabs}>{subtabs}</div></div>}
  </header>;
}
