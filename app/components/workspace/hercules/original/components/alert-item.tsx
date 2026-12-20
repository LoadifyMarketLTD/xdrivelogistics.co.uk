import Link from "next/link";
import { AlertTriangle, Info, OctagonAlert } from "lucide-react";
import { formatTime } from "../lib/format";
import { cn } from "../lib/utils";
type AlertSeverity = "critical"|"warning"|"info";
export type DashboardAlert = {id:string;severity:AlertSeverity;title:string;detail:string;at:string|null;jobId?:string;href?:string};

const ICON: Record<AlertSeverity, { icon: typeof Info; className: string }> = {
  critical: { icon: OctagonAlert, className: "bg-xd-danger/10 text-xd-danger" },
  warning: { icon: AlertTriangle, className: "bg-xd-warning/10 text-[#8A5A00]" },
  info: { icon: Info, className: "bg-xd-teal/10 text-[#0B746B]" },
};

/** Compact alert row used in the command centre feed. */
export default function AlertItem({ alert, onOpenJob }: { alert: DashboardAlert; onOpenJob?: (id: string) => void }) {
  const { icon: Icon, className } = ICON[alert.severity];
  const clickable = !!(alert.jobId && onOpenJob);
  const body = (
    <>
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", className)}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-sm font-medium">{alert.title}</p>
          <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{alert.at && Number.isFinite(Date.parse(alert.at)) ? formatTime(alert.at) : null}</span>
        </div>
        <p className="line-clamp-2 text-xs text-muted-foreground">{alert.detail}</p>
      </div>
    </>
  );
  if (clickable) {
    return (
      <button
        type="button"
        onClick={() => alert.jobId && onOpenJob?.(alert.jobId)}
        className="flex w-full cursor-pointer gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50"
      >
        {body}
      </button>
    );
  }
  return (
    <Link href={alert.href ?? "/admin/action-centre"} className="flex cursor-pointer gap-3 px-4 py-3 transition-colors hover:bg-muted/50">
      {body}
    </Link>
  );
}
