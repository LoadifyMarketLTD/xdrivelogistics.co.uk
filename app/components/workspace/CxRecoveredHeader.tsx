'use client';

import type { ReactNode } from 'react';

/** Recover the common 5fce7389 page hierarchy without replacing route actions or data. */
export default function CxRecoveredHeader({
  eyebrow, title, description, actions, meta, badge, dashboard = false,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  badge?: string;
  dashboard?: boolean;
}) {
  const base = dashboard ? 'xdrive-dashboard-home-header' : 'xdrive-page-header';
  return (
    <header className={base + ' cx-recovered-header'} data-cx-primitive="page-header">
      <div className={base + '__copy cx-recovered-header__copy'}>
        <div className="cx-recovered-header__title-row">
          <h1 className={base + '__title'}>{title}</h1>
          {badge && <span className="cx-recovered-header__badge">{badge}</span>}
        </div>
        {eyebrow && <span className={base + '__eyebrow cx-recovered-header__eyebrow'}>{eyebrow}</span>}
        {description && <p className={base + '__description'}>{description}</p>}
        {meta && <div className={base + '__meta cx-recovered-header__meta'}>{meta}</div>}
      </div>
      {actions && <div className={base + '__actions cx-recovered-header__actions'}>{actions}</div>}
    </header>
  );
}
