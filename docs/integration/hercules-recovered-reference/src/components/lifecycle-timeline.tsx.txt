import { AlertTriangle, Check, CircleDashed } from "lucide-react";
import { formatDateTime } from "@/lib/format.ts";
import type { LifecycleStage } from "@/domain/lifecycle.ts";
import { cn } from "@/lib/utils.ts";

const EVIDENCE_LABEL = { recorded: "Recorded", demo_generated: "Generated", record: "From record" } as const;

/**
 * Vertical stepper for one booking. Done means evidence exists; earlier steps
 * without evidence show "Not recorded" instead of being assumed.
 */
export default function LifecycleTimeline({ stages }: { stages: LifecycleStage[] }) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">A step shows done only with evidence: a recorded action, generated demo history (labelled) or its own record.</p>
      <ol className="space-y-0">
        {stages.map((s, i) => (
          <li key={s.key} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-semibold",
                  s.state === "done" && "border-primary bg-primary text-primary-foreground",
                  s.state === "current" && "border-xd-gold bg-xd-gold/10 text-[#8A5A00]",
                  s.state === "exception" && "border-xd-danger bg-xd-danger text-white",
                  s.state === "todo" && "border-border bg-card text-muted-foreground",
                  s.state === "not_recorded" && "border-dashed border-muted-foreground/60 bg-card text-muted-foreground",
                )}
              >
                {s.state === "done" ? <Check className="size-3" /> : s.state === "exception" ? <AlertTriangle className="size-3" /> : s.state === "not_recorded" ? <CircleDashed className="size-3" /> : i + 1}
              </span>
              {i < stages.length - 1 ? <span className={cn("w-0.5 flex-1", s.state === "done" ? "bg-primary" : "bg-border")} /> : null}
            </div>
            <div className="min-h-9 pb-2">
              <p className={cn("text-sm", s.state === "todo" || s.state === "not_recorded" ? "text-muted-foreground" : "font-medium", s.state === "current" && "text-[#8A5A00]", s.state === "exception" && "text-xd-danger")}>
                {s.label}
                {s.state === "current" ? <span className="ml-2 text-[10px] font-semibold uppercase">Next</span> : null}
                {s.state === "exception" ? <span className="ml-2 text-[10px] font-semibold uppercase">Stopped</span> : null}
                {s.state === "not_recorded" ? <span className="ml-2 text-[10px] font-semibold uppercase">Not recorded</span> : null}
                {s.evidence && s.state !== "exception" ? (
                  <span className={cn("ml-2 rounded px-1.5 text-[10px] font-semibold uppercase", s.evidence === "demo_generated" ? "bg-xd-warning/20 text-[#8A5A00]" : "bg-muted text-muted-foreground")}>{EVIDENCE_LABEL[s.evidence]}</span>
                ) : null}
              </p>
              {s.at ? <p className="text-xs text-muted-foreground">{formatDateTime(s.at)}</p> : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
