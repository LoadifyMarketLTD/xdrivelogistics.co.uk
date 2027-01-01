import type { ReactNode } from "react";
import { cn } from "../lib/utils";

/**
 * Canonical page header, modelled on the Transport Diary header: compact
 * eyebrow + title row, one-line description, actions right-aligned, and an
 * optional toolbar row (date navigation, view tabs) under a hairline.
 * The demo label lives once in the top bar, so headers stay uncluttered.
 */
export default function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  toolbar,
  meta,
  className,
  registerHeader = false,
  titleAsSlot = false,
  secondaryToolbar,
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
  /** Compatibility for real register headings/slots, without nesting headings. */
  registerHeader?: boolean;
  titleAsSlot?: boolean;
  secondaryToolbar?: ReactNode;
}) {
  const Root = registerHeader ? "header" : "div";
  const titleClassName = "text-xl font-semibold tracking-tight text-balance md:text-2xl";
  return (
    <Root data-xd-register-header={registerHeader ? true : undefined} data-hercules-page-header={registerHeader ? true : undefined} className={cn("flex flex-col gap-3 border-b pb-4", className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          {eyebrow ? <p data-hercules-eyebrow={registerHeader ? true : undefined} className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">{eyebrow}</p> : null}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {titleAsSlot ? <div className={titleClassName} data-hercules-register-title>{title}</div> : <h1 className={titleClassName}>{title}</h1>}
            {meta}
          </div>
          {description ? <p className="max-w-3xl text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {toolbar ? <div className="flex flex-wrap items-center gap-2">{toolbar}</div> : null}
      {secondaryToolbar ? <div className="flex flex-wrap items-center gap-2">{secondaryToolbar}</div> : null}
    </Root>
  );
}
