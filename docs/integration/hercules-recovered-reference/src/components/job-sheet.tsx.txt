import { useState, type ReactElement } from "react";
import { Link } from "@tanstack/react-router";
import { Ban, Clock, FileDown, MapPin, MessagesSquare, Phone, Receipt, Truck, User } from "lucide-react";
import ReasonDialog, { type ReasonRequest } from "@/components/reason-dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import DemoBadge from "@/components/demo-badge.tsx";
import LifecycleTimeline from "@/components/lifecycle-timeline.tsx";
import PartialDeliveryNotice from "@/components/partial-delivery-notice.tsx";
import PodCaptureDialog from "@/components/pod-capture-dialog.tsx";
import ProgressBar from "@/components/progress-bar.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select.tsx";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { downloadPod } from "@/lib/download.ts";
import CollectionPhotos from "@/components/collection-photos.tsx";
import { paymentTermLabel } from "@/domain/commercial.ts";
import { formatDateTime, formatMoney, formatTime } from "@/lib/format.ts";
import { EXCEPTION_TARGETS, JOB_FLOW, lifecycleStages, nextStopStep, REASON_REQUIRED, TRANSITION_LABEL } from "@/domain/lifecycle.ts";
import { brokerMargin, priceFor } from "@/domain/pricing.ts";
import type { Stop } from "@/domain/types.ts";
import { isCarrierRole } from "@/domain/roles.ts";
import { INVOICE_STATUS, JOB_STATUS, POD_STATUS, STOP_STATUS } from "@/lib/status.ts";
import type { Job, ProofOfDelivery } from "@/domain/types.ts";

export type JobSheetTab = "overview" | "stops" | "lifecycle" | "activity";

export default function JobSheet({ jobId, onClose, tab = "overview" }: { jobId: string | null; onClose: () => void; tab?: JobSheetTab }) {
  const { index } = useOps();
  const job = jobId ? index.jobById.get(jobId) : undefined;
  return (
    <Sheet open={!!job} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-x-hidden overflow-y-auto p-0 sm:max-w-xl">{job ? <JobDetail job={job} tab={tab} /> : null}</SheetContent>
    </Sheet>
  );
}

function JobDetail({ job, tab }: { job: Job; tab: JobSheetTab }) {
  const { index, actor } = useOps();
  const [podTarget, setPodTarget] = useState<ProofOfDelivery | null>(null);
  const driver = job.driverId ? index.driverById.get(job.driverId) : undefined;
  const vehicle = job.vehicleId ? index.vehicleById.get(job.vehicleId) : undefined;
  const pods = index.podsByJobId.get(job.id) ?? [];
  const invoices = index.invoicesByJobId.get(job.id) ?? [];
  const load = job.loadId ? index.loadById.get(job.loadId) : undefined;
  const canCapture = actor.role !== "customer" && actor.role !== "broker" && actor.role !== "super_admin" && (actor.role !== "company_driver" || job.driverId === actor.driverId);
  const stages = lifecycleStages({ job, load, quotes: load ? (index.quotesByLoadId.get(load.id) ?? []) : [], pods, invoices });
  const showPrice = actor.role !== "company_driver" && actor.role !== "dispatcher" && actor.role !== "fleet_manager";
  const price = priceFor(job, actor);
  const [reason, setReason] = useState<ReasonRequest | null>(null);

  return (
    <>
      <SheetHeader className="border-b p-5">
        <div className="flex flex-wrap items-center gap-2 pr-8">
          <StatusBadge tone={JOB_STATUS[job.status].tone}>{JOB_STATUS[job.status].label}</StatusBadge>
          {job.stops.length > 2 ? <StatusBadge tone="accent">{job.stops.length - 1} drops</StatusBadge> : null}
          <DemoBadge />
        </div>
        <SheetTitle className="pt-2 font-mono text-lg">{job.reference}</SheetTitle>
        <SheetDescription>
          {job.customer}
          {job.bookedBy !== job.customer ? ` via ${job.bookedBy}` : ""} · carrier {job.carrier}
          {showPrice ? ` · ${price === null ? "charge not set" : formatMoney(price)}` : ""} · {job.distanceMiles} mi (estimated)
        </SheetDescription>
      </SheetHeader>

      <Tabs defaultValue={tab} className="gap-0">
        <TabsList variant="line" className="grid w-full grid-cols-4 rounded-none border-b px-3 sm:px-5">
          <TabsTrigger value="overview" className="min-w-0 cursor-pointer px-1 text-xs sm:text-sm">Overview</TabsTrigger>
          <TabsTrigger value="stops" className="min-w-0 cursor-pointer px-1 text-xs sm:text-sm"><span className="sm:hidden">Stops</span><span className="max-sm:hidden">Stops/POD</span></TabsTrigger>
          <TabsTrigger value="lifecycle" className="min-w-0 cursor-pointer px-1 text-xs sm:text-sm">Lifecycle</TabsTrigger>
          <TabsTrigger value="activity" className="min-w-0 cursor-pointer px-1 text-xs sm:text-sm">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-5 p-5">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>
                {job.origin.city} → {job.destination.city}
              </span>
              <span className="tabular-nums">
                ETA {formatTime(job.etaAt)}
                {job.etaAt !== job.deliveryAt ? <span className="text-xd-danger"> (booked {formatTime(job.deliveryAt)})</span> : null}
              </span>
            </div>
            <ProgressBar value={job.progress * 100} barClassName={job.status === "delayed" ? "bg-xd-danger" : undefined} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <InfoTile icon={User} label="Driver" value={driver?.name ?? "Not assigned"} sub={driver ? job.carrier : "Awaiting allocation"} />
            <InfoTile icon={Truck} label="Vehicle" value={vehicle?.registration ?? "-"} sub={job.vehicleType} />
            <InfoTile icon={Phone} label="Driver phone" value={driver?.phone ?? "-"} sub="Demo number" />
            <InfoTile icon={Clock} label="Collection" value={formatDateTime(job.collectionAt)} sub={job.origin.city} />
          </div>
          {showPrice && actor.role === "broker" && job.bookedBy === actor.party && job.customer !== actor.party ? <BrokerCharge job={job} /> : null}
          <OfferResponse job={job} onReason={setReason} />
          <CollectionPhotos job={job} />
          <AssignDriver job={job} />
          <InvoicePanel job={job} />
          <Button variant="secondary" className="w-full" render={<Link to="/messenger" search={{ kind: "booking", ref: job.id }} />} nativeButton={false}>
            <MessagesSquare className="size-4" /> Message about this booking
          </Button>
        </TabsContent>

        <TabsContent value="stops" className="space-y-3 p-5">
          {job.stops.map((s, i) => {
            const pod = pods.find((p) => p.stopId === s.id);
            return (
              <div key={s.id} className="rounded-lg border p-3">
                <div className="flex flex-col-reverse items-start gap-2 sm:flex-row sm:justify-between">
                  <div className="flex min-w-0 flex-1 gap-2.5">
                    <MapPin className={`mt-0.5 size-4 shrink-0 ${s.kind === "collection" ? "text-primary" : "text-xd-deep-green"}`} />
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">
                        Stop {i + 1} · {s.kind === "collection" ? "Collection" : "Delivery"} · {s.timing === "asap" ? "ASAP" : s.timing === "on_time" ? "On time" : "By"} {formatDateTime(s.at)}
                      </p>
                      <p className="font-medium">{s.place.city}, {s.place.region}</p>
                      <p className="text-xs text-muted-foreground">{s.contactName} · {s.contactPhone} · ref {s.reference}</p>
                    </div>
                  </div>
                  <StatusBadge tone={STOP_STATUS[s.status].tone}>{STOP_STATUS[s.status].label}</StatusBadge>
                </div>
                {s.outcomeReason ? <p className="mt-2 rounded-md bg-xd-danger/10 px-3 py-1.5 text-xs text-xd-danger">Reason: {s.outcomeReason}</p> : null}
                <StopActions job={job} stop={s} onReason={setReason} />
                {pod ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs">
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={POD_STATUS[pod.status].tone}>POD {POD_STATUS[pod.status].label}</StatusBadge>
                      <span className="text-muted-foreground">{pod.recipientName ? `Signed by ${pod.recipientName}` : pod.note}</span>
                    </span>
                    {pod.status === "awaiting" && canCapture ? (
                      <Button size="xs" onClick={() => setPodTarget(pod)}>Capture POD</Button>
                    ) : pod.status === "captured" ? (
                      <Button size="xs" variant="ghost" onClick={() => void downloadPod(job, pod)}>
                        <FileDown className="size-3" /> Download
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </TabsContent>

        <TabsContent value="lifecycle" className="p-5">
          <LifecycleTimeline stages={stages} />
        </TabsContent>

        <TabsContent value="activity" className="space-y-3 p-5">
          {job.events.some((e) => e.source === "demo_generated") ? (
            <p className="rounded-md bg-xd-warning/10 px-3 py-2 text-xs text-[#8A5A00]">Entries marked "Generated" are demonstration history, not recorded actions.</p>
          ) : null}
          <ol className="relative space-y-4 border-l pl-5">
            {[...job.events].reverse().map((e, i) => (
              <li key={`${e.at}-${i}`} className="relative">
                <span className="absolute top-1 -left-[25px] size-2.5 rounded-full border-2 border-card bg-primary ring-2 ring-primary/20" />
                <p className="flex items-center gap-2 text-sm font-medium">
                  {e.label}
                  <span className={e.source === "recorded" ? "rounded bg-xd-deep-green/15 px-1.5 text-[10px] font-semibold text-xd-deep-green uppercase" : "rounded bg-xd-warning/20 px-1.5 text-[10px] font-semibold text-[#8A5A00] uppercase"}>
                    {e.source === "recorded" ? "Recorded" : "Generated"}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(e.at)} · {e.by} · {e.detail}
                </p>
              </li>
            ))}
          </ol>
        </TabsContent>
      </Tabs>

      <JobActions job={job} onReason={setReason} />
      <PodCaptureDialog pod={podTarget} onClose={() => setPodTarget(null)} />
      <ReasonDialog request={reason} onClose={() => setReason(null)} />
    </>
  );
}

function OfferResponse({ job, onReason }: { job: Job; onReason: (r: ReasonRequest) => void }) {
  const { run, actor } = useOps();
  if (job.status !== "offer_pending") return null;
  const answerable = job.carrier === actor.party && (actor.role === "company_admin" || actor.role === "owner_driver");
  return (
    <div className="space-y-2 rounded-xl border border-[#F59E0B]/50 bg-[#F59E0B]/8 p-3">
      <p className="text-sm font-semibold">Booking offer · {paymentTermLabel(job.paymentTermsDays)}</p>
      <p className="text-xs text-muted-foreground">
        {answerable
          ? "The buyer awarded this load to you. Accept to confirm the booking, or decline with a reason to return it to the exchange."
          : `Awarded to ${job.carrier}. The booking is confirmed only when the carrier accepts.`}
      </p>
      {answerable ? (
        <div className="flex gap-2">
          <Button variant="positive" className="flex-1" onClick={() => run({ type: "respondToOffer", jobId: job.id, accept: true }, "Booking offer accepted")}>Accept booking</Button>
          <Button
            variant="danger"
            onClick={() =>
              onReason({
                title: `Decline ${job.reference}`,
                description: "The load returns to the exchange for other carriers. Your reason is recorded on the booking.",
                confirm: "Decline booking",
                options: ["No vehicle available", "Rate no longer viable", "Collection time not possible"],
                onConfirm: (reason) => run({ type: "respondToOffer", jobId: job.id, accept: false, reason }, "Booking offer declined"),
              })
            }
          >
            Decline
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function AssignDriver({ job }: { job: Job }) {
  const { data, can, run, actor } = useOps();
  const [driverId, setDriverId] = useState("");
  if (!can("job.assign") || job.carrier !== actor.party || (job.status !== "awaiting_driver" && job.status !== "assigned")) return null;
  const candidates = data.drivers.filter((d) => d.company === job.carrier);
  return (
    <div className="space-y-2 rounded-lg border border-xd-gold/40 bg-xd-gold/10 p-3">
      <p className="text-xs font-semibold text-[#8A5A00]">{job.status === "assigned" ? "Reassign driver" : "Assign a driver"}</p>
      <p className="text-xs text-[#8A5A00]">Awarding and driver assignment are separate steps. The driver must accept before the job starts.</p>
      <div className="flex gap-2">
        <NativeSelect className="w-full flex-1" value={driverId} onChange={(e) => setDriverId(e.target.value)} aria-label="Driver">
          <NativeSelectOption value="">Choose driver</NativeSelectOption>
          {candidates.map((d) => (
            <NativeSelectOption key={d.id} value={d.id}>
              {d.name} · {d.status.replace("_", " ")} · {d.location.city}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button disabled={!driverId} onClick={() => run({ type: "assignDriver", jobId: job.id, driverId }, "Driver assigned")}>Assign</Button>
      </div>
    </div>
  );
}

function InvoicePanel({ job }: { job: Job }) {
  const { index, can, run, actor } = useOps();
  if (actor.role === "company_driver" || !["delivered", "partially_delivered"].includes(job.status)) return null;
  const invoices = (index.invoicesByJobId.get(job.id) ?? []).filter((i) => i.issuer === actor.party || i.customer === actor.party);
  const mine = invoices.find((i) => i.issuer === actor.party && i.status !== "credited");
  const canIssue = can("invoice.manage") && (job.carrier === actor.party || (job.bookedBy === actor.party && job.bookedBy !== job.customer));
  if (invoices.length === 0 && !canIssue) return null;
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold"><Receipt className="size-3.5" /> Invoicing</p>
      {invoices.map((i) => (
        <div key={i.id} className="flex items-center justify-between gap-2 text-xs">
          <span className="min-w-0">
            <span className="font-mono font-medium">{i.number}</span> · {i.issuer === actor.party ? `to ${i.customer}` : `from ${i.issuer}`} · {formatMoney(i.netPence + i.vatPence)}
          </span>
          <span className="flex shrink-0 gap-1">
            {i.partial ? <StatusBadge tone="warning">Partial</StatusBadge> : null}
            <StatusBadge tone={INVOICE_STATUS[i.status].tone}>{INVOICE_STATUS[i.status].label}</StatusBadge>
          </span>
        </div>
      ))}
      {job.status === "partially_delivered" ? <PartialDeliveryNotice /> : null}
      {/* Once an invoice exists the create action is replaced by management actions. */}
      {canIssue && !mine ? (
        <Button size="sm" className="w-full" onClick={() => run({ type: "createInvoice", jobId: job.id }, "Invoice created")}>Create invoice</Button>
      ) : mine ? (
        <Button size="sm" variant="secondary" className="w-full" render={<Link to="/finance" search={{ invoice: mine.id }} />} nativeButton={false}>
          Manage {mine.number}
        </Button>
      ) : null}
    </div>
  );
}

const FAIL_OPTIONS = ["Site closed on arrival", "Recipient refused the goods", "No one available to receive", "Access not possible"];
const SKIP_OPTIONS = ["Customer cancelled this drop", "Unable to reach the site", "Goods not on board"];
const JOB_REASON_OPTIONS: Partial<Record<Job["status"], string[]>> = {
  failed_collection: ["Goods not ready at collection", "Site closed on arrival", "Load does not match the booking"],
  cancelled: ["Customer cancelled", "Carrier unable to fulfil", "Booking made in error"],
};

/** Who may work this job's stops: the assigned driver, or the carrier's operators. */
function useMayProgress(job: Job) {
  const { actor, can } = useOps();
  const isDriver = actor.driverId !== null && job.driverId === actor.driverId;
  const operator = isCarrierRole(actor.role) && job.carrier === actor.party;
  return { isDriver, operator, mayProgress: can("job.progress") && (operator || (actor.role === "company_driver" && isDriver)) };
}

/** Per-stop actions: arrive, complete, fail or skip, each recorded independently in sequence. */
function StopActions({ job, stop, onReason }: { job: Job; stop: Stop; onReason: (r: ReasonRequest) => void }) {
  const { run } = useOps();
  const { mayProgress } = useMayProgress(job);
  const next = nextStopStep(job);
  if (!mayProgress || !next || next.stop.id !== stop.id) return null;
  const city = stop.place.city;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {next.step === "arrive" ? (
        <Button size="sm" className="h-11 flex-1 sm:h-8" onClick={() => run({ type: "arriveStop", jobId: job.id, stopId: stop.id }, `Arrived at ${city}`)}>Arrived at {city}</Button>
      ) : (
        <Button size="sm" className="h-11 flex-1 sm:h-8" onClick={() => run({ type: "completeStop", jobId: job.id, stopId: stop.id }, `Drop at ${city} completed. Capture POD next.`)}>Drop completed</Button>
      )}
      {next.step === "complete" ? (
        <Button
          size="sm"
          className="h-11 sm:h-8"
          variant="destructive"
          onClick={() =>
            onReason({
              title: `Failed delivery at ${city}`,
              description: "The drop is recorded as failed. It never counts as delivered.",
              confirm: "Record failed delivery",
              options: FAIL_OPTIONS,
              onConfirm: (reason) => run({ type: "failStop", jobId: job.id, stopId: stop.id, reason }, `Failed delivery recorded at ${city}`),
            })
          }
        >
          Failed delivery
        </Button>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          className="h-11 text-destructive sm:h-8"
          onClick={() =>
            onReason({
              title: `Not delivering to ${city}`,
              description: "The drop is recorded as not delivered and the job moves to the next stop.",
              confirm: "Record not delivered",
              options: SKIP_OPTIONS,
              onConfirm: (reason) => run({ type: "skipStop", jobId: job.id, stopId: stop.id, reason }, `${city} recorded as not delivered`),
            })
          }
        >
          Not delivered
        </Button>
      )}
    </div>
  );
}

function JobActions({ job, onReason }: { job: Job; onReason: (r: ReasonRequest) => void }) {
  const { actor, can, run } = useOps();
  const { isDriver, operator, mayProgress } = useMayProgress(job);
  const actions: ReactElement[] = [];
  const push = (s: Job["status"], variant: "default" | "destructive" | "ghost") => {
    const label = TRANSITION_LABEL[s] ?? s;
    const go = (note?: string) => run({ type: "setJobStatus", jobId: job.id, status: s, note }, `${job.reference}: ${label}`);
    const onClick = REASON_REQUIRED.includes(s)
      ? () => onReason({ title: `${label} · ${job.reference}`, description: "A reason is required and is recorded on the job and every open stop.", confirm: label, options: JOB_REASON_OPTIONS[s] ?? [], onConfirm: go })
      : () => void go();
    actions.push(
      <Button key={s} variant={variant} className={variant === "default" ? "flex-1" : variant === "ghost" ? "text-destructive" : undefined} onClick={onClick}>
        {s === "cancelled" ? <Ban className="size-4" /> : null}
        {s === "cancelled" ? "Cancel" : label}
      </Button>,
    );
  };

  if (job.status === "assigned" && isDriver && can("job.respond")) {
    actions.push(
      <Button key="accept" className="flex-1" onClick={() => run({ type: "respondToJob", jobId: job.id, accept: true }, "Job accepted")}>Accept job</Button>,
      <Button key="decline" variant="secondary" onClick={() => run({ type: "respondToJob", jobId: job.id, accept: false }, "Job declined")}>Decline</Button>,
    );
  }
  if (mayProgress) {
    JOB_FLOW[job.status].filter((s) => !EXCEPTION_TARGETS.includes(s)).forEach((s) => push(s, "default"));
    JOB_FLOW[job.status].filter((s) => EXCEPTION_TARGETS.includes(s) && s !== "cancelled").forEach((s) => push(s, "destructive"));
  }
  // Cancellation is visible to everyone involved; the store enforces who may use it.
  const involved = operator || job.bookedBy === actor.party || job.customer === actor.party || isDriver;
  if (JOB_FLOW[job.status].includes("cancelled") && involved) push("cancelled", "ghost");
  if (actions.length === 0) return null;
  return <div className="sticky bottom-0 flex flex-wrap gap-2 border-t bg-card p-4">{actions}</div>;
}

/** The broker enters the customer charge; nothing is derived from a margin rule. */
function BrokerCharge({ job }: { job: Job }) {
  const { run, can } = useOps();
  const [pounds, setPounds] = useState(job.chargePence === null ? "" : String(job.chargePence / 100));
  const margin = brokerMargin(job);
  const value = Number(pounds);
  const valid = pounds.trim() !== "" && Number.isFinite(value) && value > 0;
  return (
    <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-xs">
      <div className="grid grid-cols-3 gap-2">
        <div><p className="text-muted-foreground">Customer charge</p><p className="font-semibold">{job.chargePence === null ? "Not set" : formatMoney(job.chargePence)}</p></div>
        <div><p className="text-muted-foreground">Carrier cost</p><p className="font-semibold">{formatMoney(job.valuePence)}</p></div>
        <div><p className="text-muted-foreground">Margin</p><p className="font-semibold">{margin === null ? "-" : formatMoney(margin)}</p></div>
      </div>
      {job.chargeSource === "demo_generated" ? <p className="text-[#8A5A00]">Charge is a generated demo figure.</p> : null}
      {can("invoice.manage") ? (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (valid) run({ type: "setCharge", jobId: job.id, chargePence: Math.round(value * 100) }, "Customer charge saved"); }}>
          <Input aria-label="Customer charge in pounds, excluding VAT" inputMode="decimal" value={pounds} onChange={(e) => setPounds(e.target.value)} placeholder="Charge £ ex VAT" className="h-9" />
          <Button type="submit" size="sm" disabled={!valid}>Save charge</Button>
        </form>
      ) : null}
    </div>
  );
}

function InfoTile({ icon: Icon, label, value, sub }: { icon: typeof User; label: string; value: string; sub: string }) {
  return (
    <div className="min-w-0 rounded-lg border bg-muted/30 p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" />
        {label}
      </p>
      <p className="truncate pt-1 text-sm font-medium">{value}</p>
      <p className="truncate text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}
