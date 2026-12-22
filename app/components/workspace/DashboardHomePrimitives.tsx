'use client';
import type { ReactNode } from 'react';
import PageHeader from './hercules/page-header';

/** Dashboard header on the original Hercules page-header geometry. */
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
  return <PageHeader eyebrow={eyebrow} title={title} meta={badge ? <strong className="text-sm">{badge}</strong> : undefined} description={description} actions={actions} />;
}
