"use client";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { MapPin } from "lucide-react";
import LifecycleTimeline from "./lifecycle-timeline";
import StatusBadge from "./status-badge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "./ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { formatDateTime } from "../lib/format";
import type { LifecycleStage } from "../lib/lifecycle";
import type { Tone } from "../lib/status";

export type JobSheetTab = "overview" | "stops" | "lifecycle" | "activity";
export type JobSheetActivity = { id: string; label: string; at: string | null; detail: string };

/** Original slide-over: XDrive loads the authorised record and supplies every value. */
export default function JobSheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent closeLabel="Close job details" className="w-full gap-0 overflow-x-hidden overflow-y-auto p-0 sm:max-w-xl">{children}</SheetContent>
    </Sheet>
  );
}

/** Title block for the states where no authorised record is available yet. */
export function JobSheetMessage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SheetHeader className="p-5">
      <SheetTitle className="pr-8 font-mono text-lg">{title}</SheetTitle>
      <SheetDescription asChild><div>{children}</div></SheetDescription>
    </SheetHeader>
  );
}

export function JobSheetDetail({
  status,
  reference,
  description,
  tab = "overview",
  notice,
  overview,
  stops,
  stages,
  activity,
  actions,
}: {
  status: { label: string; tone: Tone };
  reference: string;
  description: ReactNode;
  tab?: JobSheetTab;
  notice?: ReactNode;
  overview: ReactNode;
  stops: ReactNode;
  stages: LifecycleStage[];
  activity: JobSheetActivity[];
  actions?: ReactNode;
}) {
  return (
    <>
      <SheetHeader className="border-b p-5">
        <div className="flex flex-wrap items-center gap-2 pr-8">
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        </div>
        <SheetTitle className="pt-2 font-mono text-lg">{reference}</SheetTitle>
        <SheetDescription>{description}</SheetDescription>
        {notice}
      </SheetHeader>

      <Tabs defaultValue={tab} className="gap-0">
        <TabsList variant="line" className="grid w-full grid-cols-4 rounded-none border-b px-3 sm:px-5">
          <TabsTrigger value="overview" className="min-w-0 cursor-pointer px-1 text-xs sm:text-sm">Overview</TabsTrigger>
          <TabsTrigger value="stops" className="min-w-0 cursor-pointer px-1 text-xs sm:text-sm"><span className="sm:hidden">Stops</span><span className="max-sm:hidden">Stops/POD</span></TabsTrigger>
          <TabsTrigger value="lifecycle" className="min-w-0 cursor-pointer px-1 text-xs sm:text-sm">Lifecycle</TabsTrigger>
          <TabsTrigger value="activity" className="min-w-0 cursor-pointer px-1 text-xs sm:text-sm">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-5 p-5">{overview}</TabsContent>
        <TabsContent value="stops" className="space-y-3 p-5">{stops}</TabsContent>
        <TabsContent value="lifecycle" className="p-5">
          <LifecycleTimeline stages={stages} />
        </TabsContent>
        <TabsContent value="activity" className="space-y-3 p-5">
          {activity.length ? (
            <ol className="relative space-y-4 border-l pl-5">
              {activity.map((e) => (
                <li key={e.id} className="relative">
                  <span className="absolute top-1 -left-[25px] size-2.5 rounded-full border-2 border-card bg-primary ring-2 ring-primary/20" />
                  <p className="flex items-center gap-2 text-sm font-medium">{e.label}</p>
                  <p className="text-xs text-muted-foreground">{e.at ? `${formatDateTime(e.at)} · ` : ""}{e.detail}</p>
                </li>
              ))}
            </ol>
          ) : <p className="p-6 text-center text-sm text-muted-foreground">No tracking history recorded.</p>}
        </TabsContent>
      </Tabs>

      {actions ? <div className="sticky bottom-0 flex flex-wrap gap-2 border-t bg-card p-4">{actions}</div> : null}
    </>
  );
}

export function StopCard({ index, kind, timing, place, contact, note, children }: {
  index: number; kind: "collection" | "delivery"; timing: string; place: string; contact: string; note?: string | null; children?: ReactNode;
}) {
  return (
    <div className="rounded-lg border p-3">
      <div className="flex min-w-0 flex-1 gap-2.5">
        <MapPin className={`mt-0.5 size-4 shrink-0 ${kind === "collection" ? "text-primary" : "text-xd-deep-green"}`} />
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Stop {index} · {kind === "collection" ? "Collection" : "Delivery"} · {timing}</p>
          <p className="font-medium break-words">{place}</p>
          <p className="text-xs text-muted-foreground">{contact}</p>
          {note ? <p className="pt-1 text-xs break-words">{note}</p> : null}
        </div>
      </div>
      {children}
    </div>
  );
}

export function InfoTile({ icon: Icon, label, value, sub }: { icon: LucideIcon; label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border bg-muted/30 p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" />
        {label}
      </p>
      <div className="truncate pt-1 text-sm font-medium">{value}</div>
      {sub ? <p className="truncate text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}
