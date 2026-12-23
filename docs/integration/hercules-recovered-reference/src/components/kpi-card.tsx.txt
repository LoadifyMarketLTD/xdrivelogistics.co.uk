import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils.ts";
import type { Tone } from "@/lib/status.ts";
import type { RoutePath } from "@/router.tsx";

const ICON_TONE: Record<Tone, string> = {
  success: "bg-xd-deep-green/10 text-xd-deep-green",
  warning: "bg-xd-warning/10 text-[#8A5A00]",
  danger: "bg-xd-danger/10 text-xd-danger",
  info: "bg-xd-teal/10 text-[#0B746B]",
  primary: "bg-xd-royal/10 text-xd-royal",
  neutral: "bg-slate-100 text-slate-600",
  accent: "bg-xd-gold/10 text-[#8A5A00]",
};

export default function KpiCard({
  label,
  value,
  icon: Icon,
  tone = "primary",
  delta,
  deltaGood = true,
  hint,
  to,
}: {
  label: string;
  /** Pass null when the figure is unavailable: shows "Unavailable", never a zero. */
  value: string | null;
  icon: LucideIcon;
  tone?: Tone;
  /** Percentage change versus the previous period. */
  delta?: number;
  /** Whether an increase is good news (false for delays, overdue, etc.). */
  deltaGood?: boolean;
  hint?: string;
  /** Drill-down destination. */
  to?: RoutePath;
}) {
  const up = (delta ?? 0) >= 0;
  const good = up === deltaGood;
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="line-clamp-2 text-[11px] leading-tight font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
        <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", ICON_TONE[tone])}>
          <Icon className="size-3.5" />
        </span>
      </div>
      <div className="flex items-end justify-between gap-2">
        {value === null ? (
          <span className="text-sm font-medium text-muted-foreground">Unavailable</span>
        ) : (
          <span className="truncate text-2xl font-semibold tracking-tight">{value}</span>
        )}
        {delta !== undefined ? (
          <span className={cn("flex shrink-0 items-center gap-0.5 text-xs font-medium", good ? "text-xd-deep-green" : "text-xd-danger")}>
            {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {Math.abs(delta).toFixed(1)}%
          </span>
        ) : null}
      </div>
      {hint ? <span className="-mt-1 truncate text-xs text-muted-foreground">{hint}</span> : null}
    </>
  );
  const cls = "flex min-w-0 flex-col gap-2.5 rounded-xl border bg-card p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]";
  if (to) {
    return (
      <Link to={to} className={cn(cls, "cursor-pointer transition-all hover:border-primary/40 hover:shadow-md hover:shadow-xd-navy/5")}>
        {body}
      </Link>
    );
  }
  return <div className={cls}>{body}</div>;
}
