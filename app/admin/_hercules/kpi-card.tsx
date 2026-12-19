import Link from "next/link";
import type { ReactNode } from "react";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "./class-names";
type Tone = "success" | "warning" | "danger" | "info" | "primary" | "neutral" | "accent";


const ICON_TONE: Record<Tone, string> = {
  success: "bg-[#1F7A3D]/10 text-[#1F7A3D]",
  warning: "bg-[#F59E0B]/10 text-[#1F2937]",
  danger: "bg-[#C62828]/10 text-[#C62828]",
  info: "bg-[#0D9488]/10 text-[#1F2937]",
  primary: "bg-[#0E3FA9]/10 text-[#0E3FA9]",
  neutral: "bg-slate-100 text-slate-600",
  accent: "bg-[#F5A300]/10 text-[#1F2937]",
};

export default function KpiCard({
  label,
  value,
  icon,
  tone = "primary",
  delta,
  deltaGood = true,
  hint,
  to,
  onSelect, selected,
}: {
  label: string;
  /** Pass null when the figure is unavailable: shows "Unavailable", never a zero. */
  value: ReactNode;
  icon: ReactNode;
  tone?: Tone;
  /** Percentage change versus the previous period. */
  delta?: number;
  /** Whether an increase is good news (false for delays, overdue, etc.). */
  deltaGood?: boolean;
  hint?: string;
  /** Drill-down destination. */
  to?: string;
  onSelect?: () => void; selected?: boolean;
}) {
  const up = (delta ?? 0) >= 0;
  const good = up === deltaGood;
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="line-clamp-2 text-[11px] leading-tight font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", ICON_TONE[tone])}>
          <span aria-hidden="true">{icon}</span>
        </span>
      </div>
      <div className="flex items-end justify-between gap-2">
        {value === null ? (
          <span data-hercules-kpi-unavailable className="text-sm font-medium text-muted-foreground">Unavailable</span>
        ) : (
          <span data-hercules-kpi-value className="min-w-0 break-words text-2xl font-semibold tracking-tight">{value}</span>
        )}
        {delta !== undefined ? (
          <span className={cn("flex shrink-0 items-center gap-0.5 text-sm font-medium", good ? "text-[#1F7A3D]" : "text-[#C62828]")}>
            {up ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
            {Math.abs(delta).toFixed(1)}%
          </span>
        ) : null}
      </div>
      {hint ? <span className="-mt-1 truncate text-sm text-muted-foreground">{hint}</span> : null}
    </>
  );
  const cls = "flex min-w-0 flex-col gap-2.5 rounded-xl border bg-card p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]";
  if (onSelect) return <button type="button" aria-pressed={selected} onClick={onSelect} className={cn(cls, "text-left min-h-[112px] hover:border-primary/40 aria-pressed:border-primary focus-visible:outline focus-visible:outline-2")}>{body}</button>;
  if (to) {
    return (
      <Link href={to} className={cn(cls, "cursor-pointer transition-all hover:border-primary/40 hover:shadow-md hover:shadow-[#0A234F]/5")}>
        {body}
      </Link>
    );
  }
  return <div className={cls}>{body}</div>;
}
