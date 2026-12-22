import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Building2, FileCheck2, FileWarning, IdCard, Truck } from "lucide-react";
import DataTable, { type Column } from "@/components/data-table.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { countBy, matches } from "@/lib/collections.ts";
import { COMPLIANCE_RULES } from "@/domain/compliance-rules.ts";
import { formatDay, formatNumber, formatPct } from "@/lib/format.ts";
import { COMPLIANCE_STATUS } from "@/lib/status.ts";
import type { ComplianceDocument, ComplianceEntity, ComplianceStatus } from "@/domain/types.ts";
import ResubmitDocumentButton from "./-components/resubmit-document-button.tsx";
import ReviewDocumentButtons from "./-components/review-document-buttons.tsx";

export const Route = createFileRoute("/_app/compliance")({
  head: () => ({ meta: [{ title: "Compliance | XDrive Operations" }] }),
  component: CompliancePage,
});

type Filter = "all" | ComplianceStatus;
const ENTITY: Record<ComplianceEntity, { label: string; icon: typeof Truck }> = {
  company: { label: "Company", icon: Building2 },
  driver: { label: "Driver", icon: IdCard },
  vehicle: { label: "Vehicle", icon: Truck },
};
const DAY = 86_400_000;

function CompliancePage() {
  const { data, anchor, can } = useOps();
  const [filter, setFilter] = useState<Filter>("all");
  const [entity, setEntity] = useState<ComplianceEntity | "all">("all");
  const [search, setSearch] = useState("");
  const counts = countBy(data.documents, (d) => d.status);
  const rows = data.documents.filter((d) => (filter === "all" || d.status === filter) && (entity === "all" || d.entity === entity) && matches(search, d.entityName, d.type, d.ownerParty));
  const daysLeft = (d: ComplianceDocument) => Math.round((Date.parse(d.expiresAt) - anchor) / DAY);

  const columns: Column<ComplianceDocument>[] = [
    {
      key: "entity",
      header: "Holder",
      sortValue: (d) => d.entityName,
      cell: (d) => {
        const E = ENTITY[d.entity];
        return (
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><E.icon className="size-4" /></span>
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{d.entityName}</span>
              <span className="truncate text-xs text-muted-foreground">{E.label} · {d.ownerParty}</span>
            </div>
          </div>
        );
      },
    },
    { key: "type", header: "Document", sortValue: (d) => d.type, cell: (d) => d.type },
    { key: "uploaded", header: "Uploaded", sortValue: (d) => d.uploadedAt, cell: (d) => formatDay(d.uploadedAt), className: "max-lg:hidden" },
    {
      key: "expires",
      header: "Expires",
      sortValue: (d) => d.expiresAt,
      cell: (d) => {
        const n = daysLeft(d);
        return (
          <div className="flex flex-col">
            <span>{formatDay(d.expiresAt)}</span>
            <span className={n < 0 ? "text-xs text-xd-danger" : n < 30 ? "text-xs text-[#8A5A00]" : "text-xs text-muted-foreground"}>{n < 0 ? `${-n} days ago` : `in ${n} days`}</span>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      sortValue: (d) => d.status,
      cell: (d) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge tone={COMPLIANCE_STATUS[d.status].tone}>{COMPLIANCE_STATUS[d.status].label}</StatusBadge>
          {d.rejectionReason ? <span className="max-w-52 truncate text-[11px] text-xd-danger">{d.rejectionReason}</span> : null}
        </div>
      ),
    },
    {
      key: "action",
      header: "",
      align: "right",
      cell: (d) =>
        d.status === "in_review" && can("document.review") ? (
          <ReviewDocumentButtons doc={d} />
        ) : (d.status === "expired" || d.status === "expiring" || d.status === "rejected") && can("document.submit") ? (
          <ResubmitDocumentButton doc={d} />
        ) : d.status === "in_review" ? (
          <span className="text-xs text-muted-foreground">With XDrive compliance</span>
        ) : null,
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Business"
        title="Compliance and Documents"
        description="Company, driver and vehicle documents against configurable rules. Uploads go to XDrive compliance for approval; rejected documents carry a reason and can be resubmitted."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Compliance rate" value={data.documents.length ? formatPct(((counts.valid ?? 0) / data.documents.length) * 100) : null} icon={FileCheck2} tone="success" />
        <KpiCard label="Expiring in 30 days" value={formatNumber(counts.expiring ?? 0)} icon={FileWarning} tone="warning" />
        <KpiCard label="Expired or rejected" value={formatNumber((counts.expired ?? 0) + (counts.rejected ?? 0))} icon={FileWarning} tone="danger" hint="Action needed" />
        <KpiCard label="Awaiting review" value={formatNumber(counts.in_review ?? 0)} icon={IdCard} tone="info" />
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Holder, company or document…"
          value={filter}
          onChange={setFilter}
          filters={[
            { value: "all", label: "All", count: data.documents.length },
            ...(Object.keys(COMPLIANCE_STATUS) as ComplianceStatus[]).map((s) => ({ value: s, label: COMPLIANCE_STATUS[s].label, count: counts[s] ?? 0 })),
          ]}
        >
          <div className="flex shrink-0 rounded-lg bg-muted p-0.5">
            {(["all", "company", "driver", "vehicle"] as const).map((e) => (
              <button key={e} type="button" onClick={() => setEntity(e)} className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium ${entity === e ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
                {e === "all" ? "All" : ENTITY[e].label}
              </button>
            ))}
          </div>
        </TableToolbar>
        <DataTable rows={rows} columns={columns} rowKey={(d) => d.id} initialSort={{ key: "expires", dir: "asc" }} />
      </Panel>
      <Panel title="Document rules" description="UNCONFIRMED prototype defaults based on common UK practice, not legal advice. XDrive compliance confirms the final, configurable set. Effects are shown for review only and are not enforced.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/60 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-2 text-left">Document</th>
                <th className="px-4 py-2 text-left">Applies to</th>
                <th className="px-4 py-2 text-left">Basis</th>
                <th className="px-4 py-2 text-left">Effect if missing</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {COMPLIANCE_RULES.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2 font-medium">{r.type}</td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {ENTITY[r.entity].label}
                    {r.driverKinds.length === 1 ? ` (${r.driverKinds[0] === "employed" ? "employed drivers" : "owner drivers"})` : ""}
                    {r.vehicleTypes.length ? ` · ${r.vehicleTypes.join(", ")}` : ""}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">{r.basis}</td>
                  <td className="px-4 py-2">
                    <span className="flex flex-wrap gap-1">
                      {r.blocking ? <StatusBadge tone="danger" dot={false}>Proposed: blocks work</StatusBadge> : <StatusBadge tone="warning" dot={false}>Proposed: warning</StatusBadge>}
                      {!r.confirmed ? <StatusBadge tone="neutral" dot={false}>Unconfirmed</StatusBadge> : null}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </PageContainer>
  );
}
