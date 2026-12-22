import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SearchCode } from "lucide-react";
import JobSheet from "@/components/job-sheet.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty.tsx";
import { Input } from "@/components/ui/input.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { matches } from "@/lib/collections.ts";
import { formatDateTime, formatMoney } from "@/lib/format.ts";
import { INVOICE_STATUS, JOB_STATUS, LOAD_STATUS, QUOTE_STATUS } from "@/lib/status.ts";

export const Route = createFileRoute("/_app/admin/inspector")({
  head: () => ({ meta: [{ title: "Record inspector | XDrive Governance" }] }),
  component: InspectorPage,
});

/** One search across loads, quotes, jobs and invoices for every tenant. */
function InspectorPage() {
  const { data: all, index } = useOps();
  const [q, setQ] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const term = q.trim();
  const loads = term ? all.loads.filter((l) => matches(term, l.reference, l.postedBy, l.customer, l.origin.city, l.destination.city)).slice(0, 10) : [];
  const quotes = term ? all.quotes.filter((x) => matches(term, x.carrier, index.loadById.get(x.loadId)?.reference)).slice(0, 10) : [];
  const jobs = term ? all.jobs.filter((j) => matches(term, j.reference, j.carrier, j.customer, j.bookedBy)).slice(0, 10) : [];
  const invoices = term ? all.invoices.filter((i) => matches(term, i.number, i.issuer, i.customer)).slice(0, 10) : [];
  const total = loads.length + quotes.length + jobs.length + invoices.length;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Platform governance"
        title="Record Inspector"
        description="Find any load, quote, job or invoice by reference or company, across all tenants."
        toolbar={<Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="XD-L49012, XD-J…, INV-…, or a company name" className="h-9 w-full max-w-xl" />}
      />
      {!term ? (
        <Empty className="py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon"><SearchCode /></EmptyMedia>
            <EmptyTitle>Search the whole network</EmptyTitle>
            <EmptyDescription>Try a load reference such as {all.loads[0]?.reference} or a company such as {all.companies[0]?.name}.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : total === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No records match "{term}".</p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title={`Loads (${loads.length})`}>
            <ul className="divide-y">
              {loads.map((l) => (
                <li key={l.id}>
                  <Link to="/loads" search={{ load: l.id }} className="flex cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-sm hover:bg-muted/40">
                    <span className="truncate"><span className="font-mono text-xs">{l.reference}</span> · {l.postedBy} · {l.origin.city} → {l.destination.city}</span>
                    <StatusBadge tone={LOAD_STATUS[l.status].tone}>{LOAD_STATUS[l.status].label}</StatusBadge>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={`Jobs (${jobs.length})`}>
            <ul className="divide-y">
              {jobs.map((j) => (
                <li key={j.id}>
                  <button type="button" onClick={() => setJobId(j.id)} className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left text-sm hover:bg-muted/40">
                    <span className="truncate"><span className="font-mono text-xs">{j.reference}</span> · {j.carrier} for {j.customer}</span>
                    <StatusBadge tone={JOB_STATUS[j.status].tone}>{JOB_STATUS[j.status].label}</StatusBadge>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={`Quotes (${quotes.length})`}>
            <ul className="divide-y">
              {quotes.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <span className="truncate">{x.carrier} · {index.loadById.get(x.loadId)?.reference} · {formatMoney(x.amountPence)} · {formatDateTime(x.submittedAt)}</span>
                  <StatusBadge tone={QUOTE_STATUS[x.status].tone}>{QUOTE_STATUS[x.status].label}</StatusBadge>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={`Invoices (${invoices.length})`}>
            <ul className="divide-y">
              {invoices.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <span className="truncate"><span className="font-mono text-xs">{i.number}</span> · {i.issuer} → {i.customer} · {formatMoney(i.netPence + i.vatPence)}</span>
                  <StatusBadge tone={INVOICE_STATUS[i.status].tone}>{INVOICE_STATUS[i.status].label}</StatusBadge>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
    </PageContainer>
  );
}
