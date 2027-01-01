'use client';
import PageContainer from "./hercules/original/components/page-container";
import PageHeader from "./hercules/original/components/page-header";


import type { CSSProperties, ReactNode } from 'react';

type VehicleRegisterShellProps = {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  ariaLabel?: string;
};

export function VehicleRegisterShell({ title, subtitle, actions, children, ariaLabel }: VehicleRegisterShellProps) {
  return (
    <PageContainer><div className="min-w-0 space-y-4" aria-label={ariaLabel}>
        <PageHeader registerHeader title={title} description={subtitle} actions={actions} />
        {children}
      </div>
    </PageContainer>
  );
}

export function VehicleRegisterSection({ children, ariaLabel, style }: { children: ReactNode; ariaLabel?: string; style?: CSSProperties }) {
  return (
    <section className="rounded-xl border bg-card p-4" aria-label={ariaLabel} style={style}>
      {children}
    </section>
  );
}

export function VehicleRegisterEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="p-12 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
