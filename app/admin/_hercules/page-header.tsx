import type { ReactNode } from "react";
import { cn } from "./class-names";

/**
 * Canonical page header, modelled on the Transport Diary header: compact
 * eyebrow + title row, one-line description, actions right-aligned, and an
 * optional toolbar row (date navigation, view tabs) under a hairline.
 * Commercial workspace header; no demo identity or data.
 */
export default function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  toolbar,
  meta,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  /** Secondary row: date navigation, view switchers, filters. */
  toolbar?: ReactNode;
  /** Small inline facts shown after the title (counts, status). */
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <header data-hercules-page-header data-xd-register-header className={cn("flex flex-col gap-3 border-b pb-4", className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          {eyebrow ? <p data-hercules-eyebrow className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">{eyebrow}</p> : null}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-balance md:text-2xl">{title}</h1>
            {meta}
          </div>
          {description ? <p className="max-w-3xl text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {toolbar ? <div className="flex flex-wrap items-center gap-2">{toolbar}</div> : null}
    </header>
  );
}
