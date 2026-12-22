import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import DataTable, { type Column } from "@/components/data-table.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { countBy, matches, sum } from "@/lib/collections.ts";
import { formatDay, formatMoney, formatNumber } from "@/lib/format.ts";
import { COMPLIANCE_STATUS, JOB_STATUS, VERIFICATION_STATUS, type Tone } from "@/lib/status.ts";
import { ASSUMPTIONS } from "@/domain/assumptions.ts";
import { buyerRisk } from "@/domain/commercial.ts";
import type { BuyerRiskMode, Company, CompanyType, VerificationStatus } from "@/domain/types.ts";
import { Fact, RecordList, SectionTitle } from "./-components/inspector-parts.tsx";

export const Route = createFileRoute("/_app/admin/companies")({
  validateSearch: z.object({ id: z.string().optional().catch(undefined) }),
  head: () => ({ meta: [{ title: "Companies | XDrive Governance" }] }),
  component: CompaniesPage,
});

const TYPE_LABEL: Record<CompanyType, string> = { carrier: "Carrier", owner_driver: "Owner driver", broker: "Broker", customer: "Customer" };
type Filter = "all" | CompanyType | "pending";

function CompaniesPage() {
  const { data: all } = useOps();
  const { id } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const types = countBy(all.companies, (c) => c.type);
  const rows = all.companies.filter((c) => (filter === "all" || (filter === "pending" ? c.verification === "pending" : c.type === filter)) && matches(search, c.name, c.region, c.companyNumber, c.contactEmail));
  const selected = id ? all.companies.find((c) => c.id === id) ?? null : null;

  const columns: Column<Company>[] = [
    { key: "name", header: "Company", sortValue: (c) => c.name, cell: (c) => <div className="flex flex-col"><span className="font-medium">{c.name}</span><span className="text-xs text-muted-foreground">Co. no. {c.companyNumber}</span></div> },
    { key: "type", header: "Type", sortValue: (c) => c.type, cell: (c) => TYPE_LABEL[c.type] },
    { key: "region", header: "Region", sortValue: (c) => c.region, cell: (c) => c.region, className: "max-md:hidden" },
    { key: "joined", header: "Joined", sortValue: (c) => c.joinedAt, cell: (c) => formatDay(c.joinedAt), className: "max-lg:hidden" },
    { key: "rating", header: "Rating", align: "right", sortValue: (c) => c.rating, cell: (c) => c.rating.toFixed(1), className: "max-lg:hidden" },
    { key: "status", header: "Verification", sortValue: (c) => c.verification, cell: (c) => <StatusBadge tone={VERIFICATION_STATUS[c.verification].tone}>{VERIFICATION_STATUS[c.verification].label}</StatusBadge> },
  ];

  return (
    <PageContainer>
      <PageHeader eyebrow="Platform governance" title="Company Register" description="Every tenant on the network. Open a company for its 360 view: people, fleet, work, money and compliance." />
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Name, number, region, email…"
          value={filter}
          onChange={setFilter}
          filters={[
            { value: "all", label: "All", count: all.companies.length },
            { value: "pending", label: "Pending", count: all.companies.filter((c) => c.verification === "pending").length },
            ...(Object.keys(TYPE_LABEL) as CompanyType[]).map((t) => ({ value: t, label: TYPE_LABEL[t], count: types[t] ?? 0 })),
          ]}
        />
        <DataTable rows={rows} columns={columns} rowKey={(c) => c.id} onRowClick={(c) => void navigate({ search: { id: c.id }, replace: true })} />
      </Panel>
      <Sheet open={!!selected} onOpenChange={(o) => !o && void navigate({ search: {}, replace: true })}>
        <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl">{selected ? <Company360 company={selected} key={selected.id} /> : null}</SheetContent>
      </Sheet>
    </PageContainer>
  );
}

const RISK_TONE: Record<BuyerRiskMode, Tone> = { cleared: "success", restricted: "warning", blocked: "danger" };
const BASIS_LABEL = { platform: "Platform company", override: "Super Admin review", payment_history: "Has a paid invoice", new_buyer: "New buyer: no paid invoice yet" } as const;

/** Buyer risk (XDrive main 20260926181245): derived from payment history unless a Super Admin records a reviewed override. */
function BuyerRiskPanel({ company }: { company: Company }) {
  const { data: all, run } = useOps();
  const [reason, setReason] = useState("");
  const risk = buyerRisk(all, company.name);
  const min = ASSUMPTIONS.buyerRiskReasonMin.value;
  const valid = reason.trim().length >= min;
  const set = (mode: BuyerRiskMode | null) => {
    if (run({ type: "setBuyerRisk", companyId: company.id, mode, reason }, mode ? `${company.name}: buyer risk set to ${mode}` : `${company.name}: override removed`)) setReason("");
  };
  return (
    <>
      <SectionTitle>Buyer risk</SectionTitle>
      <div className="space-y-3 rounded-xl border p-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={RISK_TONE[risk.mode]}>{risk.mode[0].toUpperCase() + risk.mode.slice(1)}</StatusBadge>
          <span className="text-xs text-muted-foreground">{BASIS_LABEL[risk.basis]}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Fact label="Active commitments" value={risk.limits ? `${risk.activeCommitments} of ${risk.limits.activeCommitments}` : formatNumber(risk.activeCommitments)} />
          <Fact label="Exposure" value={risk.limits ? `${formatMoney(risk.exposurePence)} of ${formatMoney(risk.limits.exposurePence)}` : formatMoney(risk.exposurePence)} />
        </div>
        {company.riskOverride ? <p className="text-xs text-muted-foreground">Last review by {company.riskOverride.by}, {formatDay(company.riskOverride.at)}: {company.riskOverride.reason}</p> : null}
        <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={`Audited reason (at least ${min} characters)`} maxLength={300} aria-label="Risk review reason" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="positive" disabled={!valid} onClick={() => set("cleared")}>Clear</Button>
          <Button size="sm" variant="secondary" disabled={!valid} onClick={() => set("restricted")}>Restrict</Button>
          <Button size="sm" variant="danger" disabled={!valid} onClick={() => set("blocked")}>Block</Button>
          {company.riskOverride ? <Button size="sm" variant="ghost" disabled={!valid} onClick={() => set(null)}>Remove override</Button> : null}
        </div>
      </div>
    </>
  );
}

function Company360({ company }: { company: Company }) {
  const { data: all, run } = useOps();
  const [reason, setReason] = useState("");
  const name = company.name;
  const users = all.users.filter((u) => u.party === name);
  const drivers = all.drivers.filter((d) => d.company === name);
  const vehicles = all.vehicles.filter((v) => v.operator === name);
  const jobs = all.jobs.filter((j) => j.carrier === name || j.bookedBy === name || j.customer === name);
  const loads = all.loads.filter((l) => l.postedBy === name);
  const invoicesOut = all.invoices.filter((i) => i.issuer === name);
  const invoicesIn = all.invoices.filter((i) => i.customer === name);
  const docs = all.documents.filter((d) => d.ownerParty === name);
  const overdue = invoicesIn.filter((i) => i.status === "overdue");
  const set = (status: VerificationStatus) => run({ type: "setCompanyVerification", companyId: company.id, status, reason: reason.trim() || undefined }, `${name} set to ${VERIFICATION_STATUS[status].label.toLowerCase()}`);

  return (
    <>
      <SheetHeader className="border-b p-5">
        <div className="flex gap-2">
          <StatusBadge tone={VERIFICATION_STATUS[company.verification].tone}>{VERIFICATION_STATUS[company.verification].label}</StatusBadge>
          <StatusBadge tone="neutral" dot={false}>{TYPE_LABEL[company.type]}</StatusBadge>
        </div>
        <SheetTitle className="pt-2 text-lg">{name}</SheetTitle>
        <SheetDescription>{company.contactEmail} · {company.region} · joined {formatDay(company.joinedAt)}</SheetDescription>
      </SheetHeader>
      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Fact label="Users" value={formatNumber(users.length)} />
          <Fact label="Drivers / vehicles" value={`${drivers.length} / ${vehicles.length}`} />
          <Fact label="Jobs (any side)" value={formatNumber(jobs.length)} />
          <Fact label="Loads posted" value={formatNumber(loads.length)} />
          <Fact label="Billed" value={formatMoney(sum(invoicesOut, (i) => i.netPence))} />
          <Fact label="Overdue invoices" value={overdue.length ? <span className="text-xd-danger">{overdue.length} overdue</span> : "None"} />
        </div>
        {company.rejectionReason ? <p className="rounded-lg bg-xd-danger/10 p-3 text-xs text-xd-danger">Reason on file: {company.rejectionReason}</p> : null}

        <BuyerRiskPanel company={company} />

        <SectionTitle>Verification decision</SectionTitle>
        <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required to reject or restrict)" maxLength={200} />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={company.verification === "verified"} onClick={() => set("verified")}>Verify</Button>
          <Button size="sm" variant="secondary" disabled={!reason.trim() || company.verification === "restricted"} onClick={() => set("restricted")}>Restrict</Button>
          <Button size="sm" variant="destructive" disabled={!reason.trim() || company.verification === "rejected"} onClick={() => set("rejected")}>Reject</Button>
        </div>

        <SectionTitle>Compliance ({docs.length})</SectionTitle>
        <RecordList
          items={docs.slice(0, 8)}
          empty="No documents on file."
          render={(d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="truncate">{d.type} · <span className="text-muted-foreground">{d.entityName}</span></span>
              <StatusBadge tone={COMPLIANCE_STATUS[d.status].tone}>{COMPLIANCE_STATUS[d.status].label}</StatusBadge>
            </li>
          )}
        />
        <SectionTitle>Recent jobs</SectionTitle>
        <RecordList
          items={jobs.slice(0, 6)}
          empty="No jobs yet."
          render={(j) => (
            <li key={j.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="truncate"><span className="font-mono text-xs">{j.reference}</span> · {j.origin.city} → {j.destination.city}</span>
              <StatusBadge tone={JOB_STATUS[j.status].tone}>{JOB_STATUS[j.status].label}</StatusBadge>
            </li>
          )}
        />
        <SectionTitle>Users</SectionTitle>
        <RecordList
          items={users}
          empty="No users."
          render={(u) => (
            <li key={u.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="truncate">{u.name} · <span className="text-muted-foreground">{u.role}</span></span>
              <StatusBadge tone={u.status === "active" ? "success" : u.status === "pending" ? "warning" : "danger"}>{u.status}</StatusBadge>
            </li>
          )}
        />
      </div>
    </>
  );
}
