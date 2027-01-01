import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "../lib/utils";
import type { Tone } from "../lib/status";
type RoutePath = string;

const ICON_TONE: Record<Tone, string> = {
  success: "bg-emerald-50 text-emerald-600",
  warning: "bg-amber-50 text-amber-600",
  danger: "bg-red-50 text-red-600",
  info: "bg-cyan-50 text-cyan-700",
  primary: "bg-blue-50 text-blue-600",
  neutral: "bg-slate-100 text-slate-600",
  accent: "bg-orange-50 text-orange-600",
};

export default function KpiCard({
  label,
  value,
  icon: Icon,
  iconContent,
  trendContent,
  onClick,
  onSelect,
  selected,
  ariaLabel,
  sharedMetric = false,
  valueWrap = false,
  tone = "primary",
  delta,
  deltaGood = true,
  hint,
  to,
}: {
  label: string;
  /** Pass null when the figure is unavailable: shows "Unavailable", never a zero. */
  value: ReactNode;
  icon?: LucideIcon;
  iconContent?: ReactNode;
  trendContent?: ReactNode;
  onClick?: () => void;
  onSelect?: () => void;
  selected?: boolean;
  ariaLabel?: string;
  sharedMetric?: boolean;
  valueWrap?: boolean;
  tone?: Tone;
  /** Percentage change versus the previous period. */
  delta?: number;
  /** Whether an increase is good news (false for delays, overdue, etc.). */
  deltaGood?: boolean;
  hint?: ReactNode;
  /** Drill-down destination. */
  to?: RoutePath;
}) {
  const up = (delta ?? 0) >= 0;
  const good = up === deltaGood;
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span data-hercules-kpi-label className="min-w-0 whitespace-normal break-words text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
        {Icon || iconContent ? <span aria-hidden="true" className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", ICON_TONE[tone])}>
          {Icon ? <Icon className="size-3.5" /> : iconContent}
        </span> : null}
      </div>
      <div className="flex items-end justify-between gap-2">
        {value === null ? (
          <span className="text-sm font-medium text-muted-foreground">Unavailable</span>
        ) : (
          <span className={cn(valueWrap ? "min-w-0 break-words" : "truncate", "text-2xl font-semibold tracking-tight")}>{value}</span>
        )}
        {delta !== undefined ? (
          <span className={cn("flex shrink-0 items-center gap-0.5 text-xs font-medium", good ? "text-emerald-600" : "text-red-600")}>
            {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {Math.abs(delta).toFixed(1)}%
          </span>
        ) : null}
      </div>
      {trendContent ? <div className="text-xs text-muted-foreground">{trendContent}</div> : null}
      {hint != null ? (typeof hint === "string" || typeof hint === "number" ? <span className="-mt-1 min-w-0 whitespace-normal break-words text-xs text-muted-foreground">{hint}</span> : <div className="-mt-1 min-w-0 whitespace-normal break-words text-xs text-muted-foreground">{hint}</div>) : null}
    </>
  );
  const cls = "flex min-w-0 flex-col gap-2.5 rounded-xl border bg-card p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]";
  if (onSelect) return <button type="button" aria-pressed={selected} onClick={onSelect} aria-label={ariaLabel} data-workspace-kpi-card={sharedMetric ? "true" : undefined} className={cn(cls, "w-full cursor-pointer text-left transition-all hover:border-primary/40 hover:shadow-md hover:shadow-blue-900/5 aria-pressed:border-primary focus-visible:outline focus-visible:outline-2")}>{body}</button>;
  if (to) {
    return (
      <Link href={to} aria-label={ariaLabel} data-workspace-kpi-card={sharedMetric ? "true" : undefined} className={cn(cls, "cursor-pointer transition-all hover:border-primary/40 hover:shadow-md hover:shadow-blue-900/5")}>
        {body}
      </Link>
    );
  }
  if (onClick) return <button type="button" onClick={onClick} aria-label={ariaLabel} data-workspace-kpi-card={sharedMetric ? "true" : undefined} className={cn(cls, "w-full cursor-pointer text-left transition-all hover:border-primary/40 hover:shadow-md hover:shadow-blue-900/5")}>{body}</button>;
  return <div className={cls} role={ariaLabel ? "group" : undefined} aria-label={ariaLabel} data-workspace-kpi-card={sharedMetric ? "true" : undefined}>{body}</div>;
}
