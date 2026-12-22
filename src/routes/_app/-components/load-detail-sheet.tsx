import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Copy, MessagesSquare, Paperclip, Star, Truck, X } from "lucide-react";
import DemoBadge from "@/components/demo-badge.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { ASSUMPTIONS } from "@/domain/assumptions.ts";
import { formatDateTime, formatMoney, formatNumber, formatTime } from "@/lib/format.ts";
import { JOB_STATUS, LOAD_STATUS, LOAD_VISIBILITY, QUOTE_STATUS } from "@/lib/status.ts";
import { cn } from "@/lib/utils.ts";
import type { Load } from "@/domain/types.ts";
import PostLoadDialog from "./post-load-dialog.tsx";

/** One load: carriers quote here, posters compare, award and repeat. */
export default function LoadDetailSheet({ load, onClose }: { load: Load | null; onClose: () => void }) {
  return (
    <Sheet open={!!load} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl">{load ? <LoadDetail load={load} key={load.id} /> : null}</SheetContent>
    </Sheet>
  );
}

const TIMING = { by: "By", on_time: "On time", asap: "ASAP" } as const;

function LoadDetail({ load }: { load: Load }) {
  const { index, actor, can, run } = useOps();
  const [repeat, setRepeat] = useState(false);
  const own = load.postedBy === actor.party;
  const quotes = [...(index.quotesByLoadId.get(load.id) ?? [])].sort((a, b) => a.amountPence - b.amountPence);
  const job = index.jobByLoadId.get(load.id);
  const open = load.status === "open" || load.status === "quoted";

  return (
    <>
      <SheetHeader className="border-b p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={LOAD_STATUS[load.status].tone}>{LOAD_STATUS[load.status].label}</StatusBadge>
          <StatusBadge tone={LOAD_VISIBILITY[load.visibility].tone}>
            {LOAD_VISIBILITY[load.visibility].label}
            {load.audience ? `: ${load.audience}` : ""}
          </StatusBadge>
          {load.urgent ? <StatusBadge tone="danger">Urgent</StatusBadge> : null}
          <DemoBadge />
        </div>
        <SheetTitle className="pt-2 text-lg">
          {load.origin.city} → {load.destination.city}
        </SheetTitle>
        <SheetDescription>
          <span className="font-mono">{load.reference}</span> · {load.customer}
          {load.postedBy !== load.customer ? ` via ${load.postedBy}` : ""} · {load.distanceMiles} mi (estimated)
        </SheetDescription>
      </SheetHeader>

      <div className="space-y-5 p-5">
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          <Info label="Vehicle" value={load.vehicleType} />
          <Info label="Weight" value={`${formatNumber(load.weightKg)} kg`} />
          <Info label="Pallets" value={`${load.pallets} × ${load.palletType}${load.stackable ? " · stackable" : ""}`} />
          <Info label="Cargo" value={load.cargo} />
          <Info label="Dimensions" value={load.dimensions || "Not given"} />
          <Info label="Budget" value={formatMoney(load.budgetPence)} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {load.requirements.tailLift ? <StatusBadge tone="info" dot={false}>Tail lift</StatusBadge> : null}
          {load.requirements.forklift ? <StatusBadge tone="info" dot={false}>Forklift on site</StatusBadge> : null}
          {load.requirements.handball ? <StatusBadge tone="warning" dot={false}>Handball</StatusBadge> : null}
          {load.attachments.map((a) => (
            <StatusBadge key={a} tone="neutral" dot={false}>
              <Paperclip className="size-3" /> {a}
            </StatusBadge>
          ))}
        </div>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Stops</h3>
          <ol className="relative space-y-2 border-l pl-4">
            {load.stops.map((s, i) => (
              <li key={s.id} className="relative">
                <span className={cn("absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-2 ring-card", i === 0 ? "bg-xd-royal" : "bg-xd-gold")} />
                <p className="text-sm font-medium">
                  {s.kind === "collection" ? "Collect" : "Deliver"} · {s.place.city}, {s.place.region}
                </p>
                <p className="text-xs text-muted-foreground">
                  {TIMING[s.timing]} {formatDateTime(s.at)} · {s.contactName} {s.contactPhone}
                  {s.reference ? ` · ref ${s.reference}` : ""}
                </p>
              </li>
            ))}
          </ol>
          <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">{load.notes}</p>
        </section>

        {job ? (
          <Link to="/jobs" search={{ job: job.id }} className="flex cursor-pointer items-center gap-3 rounded-lg border border-xd-light-green/40 bg-xd-deep-green/10 p-3 hover:bg-xd-deep-green/10">
            <Truck className="size-4 text-xd-deep-green" />
            <span className="flex-1 text-sm">
              Booking created: <span className="font-mono font-semibold">{job.reference}</span> · {job.carrier}
            </span>
            <StatusBadge tone={JOB_STATUS[job.status].tone}>{JOB_STATUS[job.status].label}</StatusBadge>
          </Link>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {own && load.status === "draft" ? (
            <Button size="sm" onClick={() => run({ type: "publishDraft", loadId: load.id }, "Draft published to the exchange")}>Publish draft</Button>
          ) : null}
          {own && can("load.post") ? (
            <Button size="sm" variant="secondary" onClick={() => setRepeat(true)}>
              <Copy className="size-3.5" /> Repeat load
            </Button>
          ) : null}
          {can("messenger.use") && load.status !== "draft" ? (
            <Button size="sm" variant="secondary" render={<Link to="/messenger" search={{ kind: "load", ref: load.id }} />} nativeButton={false}>
              <MessagesSquare className="size-3.5" /> {own ? "Load messages" : "Ask the poster"}
            </Button>
          ) : null}
        </div>

        {!own && can("quote.submit") ? <CarrierQuote load={load} open={open} /> : null}

        {own || actor.role === "super_admin" ? (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Compare quotes ({quotes.length})</h3>
            {quotes.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                {load.status === "draft" ? "Publish the draft to receive quotes." : "No quotes yet. Matching carriers with load alerts have been notified."}
              </p>
            ) : (
              <ul className="space-y-2">
                {quotes.map((q, i) => {
                  const diff = ((q.amountPence - load.budgetPence) / load.budgetPence) * 100;
                  return (
                    <li key={q.id} className={cn("rounded-lg border p-3", q.status === "accepted" && "border-xd-light-green/50 bg-xd-deep-green/10", (q.status === "declined" || q.status === "withdrawn") && "opacity-60")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {q.carrier}
                            {i === 0 && q.status === "pending" ? <span className="ml-2 rounded bg-xd-deep-green/15 px-1.5 py-0.5 text-[10px] font-semibold text-xd-deep-green uppercase">Lowest</span> : null}
                          </p>
                          <p className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Star className="size-3 fill-xd-warning text-xd-warning" />
                            {q.carrierRating === null ? "No rating" : q.carrierRating.toFixed(1)} · {q.note} · {formatTime(q.submittedAt)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold">{formatMoney(q.amountPence)}</p>
                          <p className={cn("text-[11px]", diff > 0 ? "text-xd-danger" : "text-xd-deep-green")}>
                            {diff > 0 ? "+" : ""}
                            {diff.toFixed(0)}% vs budget
                          </p>
                        </div>
                      </div>
                      {q.status === "pending" && open && can("quote.award") ? (
                        <div className="flex gap-2 pt-3">
                          <Button size="sm" variant="positive" className="flex-1" onClick={() => run({ type: "acceptQuote", quoteId: q.id }, `Awarded to ${q.carrier}. Booking offer sent; the carrier must accept.`)}>
                            <Check className="size-3.5" /> Accept and award
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => run({ type: "declineQuote", quoteId: q.id }, "Quote rejected")}>
                            <X className="size-3.5" /> Reject
                          </Button>
                        </div>
                      ) : (
                        <div className="pt-2">
                          <StatusBadge tone={QUOTE_STATUS[q.status].tone}>{QUOTE_STATUS[q.status].label}</StatusBadge>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : null}
      </div>
      <PostLoadDialog open={repeat} onOpenChange={setRepeat} repeatOf={load} />
    </>
  );
}

function CarrierQuote({ load, open }: { load: Load; open: boolean }) {
  const { data, actor, run } = useOps();
  const mine = data.quotes.find((q) => q.loadId === load.id && q.carrier === actor.party && q.status !== "withdrawn");
  const [amount, setAmount] = useState(String(Math.round(load.budgetPence / 100)));
  const [note, setNote] = useState("");
  const pounds = Number(amount);
  const range = ASSUMPTIONS.quoteRange.value;
  const valid = Number.isFinite(pounds) && pounds * 100 >= range.min && pounds * 100 <= range.max;

  if (mine) {
    return (
      <section className="space-y-2 rounded-lg border p-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Your quote</h3>
          <StatusBadge tone={QUOTE_STATUS[mine.status].tone}>{QUOTE_STATUS[mine.status].label}</StatusBadge>
        </div>
        <p className="text-2xl font-semibold">{formatMoney(mine.amountPence)}</p>
        <p className="text-xs text-muted-foreground">Submitted {formatDateTime(mine.submittedAt)} · {mine.note}</p>
        {mine.status === "pending" ? (
          <Button size="sm" variant="ghost" onClick={() => run({ type: "withdrawQuote", quoteId: mine.id }, "Quote withdrawn")}>Withdraw quote</Button>
        ) : null}
      </section>
    );
  }
  if (!open) return <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">This load is no longer taking quotes.</p>;
  return (
    <form
      className="space-y-3 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        run({ type: "submitQuote", loadId: load.id, amountPence: Math.round(pounds * 100), note: note.trim() || "Available as requested" }, "Quote submitted");
      }}
    >
      <h3 className="text-sm font-semibold">Submit a quote</h3>
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">£</span>
        <Input type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Quote amount in pounds" className="max-w-36" />
        <span className="text-xs text-muted-foreground">ex VAT · budget {formatMoney(load.budgetPence)}</span>
      </div>
      {!valid ? <p className="text-xs text-destructive" role="alert">Enter an amount between {formatMoney(range.min)} and {formatMoney(range.max)}.</p> : null}
      <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Vehicle on standby nearby, can collect from 08:00" maxLength={200} />
      <Button type="submit" size="sm" variant="commercial" disabled={!valid}>Submit quote</Button>
    </form>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border p-2.5">
      <p className="text-muted-foreground">{label}</p>
      <p className="truncate pt-0.5 font-medium text-foreground">{value}</p>
    </div>
  );
}
