'use client';
import { OperationalRegisterHeader } from "./OperationalRegisterHeader";


import type { ReactNode } from 'react';


export function DashboardHomeHeader({
  eyebrow,
  title,
  description,
  badge,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  badge?: string;
  actions?: ReactNode;
}) {
  return (
    <OperationalRegisterHeader className="xdrive-dashboard-home-header" title={<h1 className="xdrive-dashboard-home-header__title">{title}</h1>} summary={<><small>{eyebrow}</small>{badge && <strong>{badge}</strong>}<span>{description}</span></>} actions={actions} />
  );
}
