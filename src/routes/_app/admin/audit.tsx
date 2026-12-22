import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import DataTable, { type Column } from "@/components/data-table.tsx";
import ExportMenu from "@/components/export-menu.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { matches } from "@/lib/collections.ts";
import { formatDateTime } from "@/lib/format.ts";
import type { AuditEntry } from "@/domain/types.ts";

export const Route = createFileRoute("/_app/admin/audit")({
  head: () => ({ meta: [{ title: "Audit log | XDrive Governance" }] }),
  component: AuditPage,
});

type Filter = "all" | "success" | "denied" | "recorded" | "demo_generated";

const FILTERS: Record<Filter, { label: string; test: (a: AuditEntry) => boolean }> = {
  all: { label: "All", test: () => true },
  success: { label: "Allowed", test: (a) => a.outcome === "success" },
  denied: { label: "Denied", test: (a) => a.outcome === "denied" },
  recorded: { label: "Recorded", test: (a) => a.source === "recorded" },
  demo_generated: { label: "Generated", test: (a) => a.source === "demo_generated" },
};

const AUTHORISED: Record<AuditEntry["authorisedBy"], string> = {
  client_demo: "Demo role, not server-authorised",
  server: "Server-authorised",
  demo_generated: "Generated history",
};

function AuditPage() {
  const { data } = useOps();
  const [filter, setFilter] = useState<Filter>("all");
  const [party, setParty] = useState("all");
  const [search, setSearch] = useState("");
  const parties = [...new Set(data.audit.map((a) => a.party))].sort();
  const rows = data.audit.filter(
    (a) => FILTERS[filter].test(a) && (party === "all" || a.party === party) && matches(search, a.actorName, a.actorId, a.authEmail, a.roleLabel, a.action, a.entity, a.detail),
  );

  const columns: Column<AuditEntry>[] = [
    { key: "at", header: "When", sortValue: (a) => a.at, cell: (a) => <span className="tabular-nums">{formatDateTime(a.at)}</span> },
    {
      key: "actor",
      header: "Actor",
      sortValue: (a) => a.actorName,
      cell: (a) => (
        <div className="flex min-w-0 flex-col">
          <span className="font-medium">{a.actorName}</span>
          <span className="text-xs text-muted-foreground">{a.roleLabel} · {a.party}</span>
          <span className="font-mono text-[10px] text-muted-foreground">{a.actorId}</span>
        </div>
      ),
    },
    {
      key: "identity",
      header: "Signed-in account",
      className: "max-xl:hidden",
      cell: (a) => (
        <div className="flex flex-col text-xs">
          <span className="max-w-48 truncate">{a.authEmail ?? <span className="text-muted-foreground">None</span>}</span>
          <span className="text-muted-foreground">{AUTHORISED[a.authorisedBy]}</span>
        </div>
      ),
    },
    { key: "action", header: "Action", sortValue: (a) => a.action, cell: (a) => a.action },
    { key: "entity", header: "Record", cell: (a) => <span className="font-mono text-xs">{a.entity}</span>, className: "max-md:hidden" },
    { key: "detail", header: "Detail", cell: (a) => <span className="line-clamp-2 text-xs text-muted-foreground">{a.detail}</span>, className: "max-lg:hidden" },
    {
      key: "outcome",
      header: "Outcome",
      sortValue: (a) => a.outcome,
      cell: (a) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge tone={a.outcome === "denied" ? "danger" : "success"}>{a.outcome === "denied" ? "Denied" : "Allowed"}</StatusBadge>
          <StatusBadge tone={a.source === "recorded" ? "info" : "warning"} dot={false}>{a.source === "recorded" ? "Recorded" : "Generated"}</StatusBadge>
        </div>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Platform governance"
        title="Audit Log"
        description="Actions in this session are recorded with the persona, the signed-in account and how the role was authorised, including blocked attempts. Generated entries are demonstration history. Append-only for this session; not persisted."
        actions={
          <ExportMenu
            disabled={rows.length === 0}
            table={() => ({
              filename: "xdrive-audit-demo",
              title: "Audit log",
              header: ["When (UTC)", "Source", "Actor id", "Actor", "Role", "Company", "Signed-in account", "Authorised by", "Action", "Record", "Detail", "Outcome"],
              rows: rows.map((a) => [a.at, a.source, a.actorId, a.actorName, a.roleLabel, a.party, a.authEmail, AUTHORISED[a.authorisedBy], a.action, a.entity, a.detail, a.outcome]),
            })}
          />
        }
      />
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Actor, account, action, record…"
          value={filter}
          onChange={setFilter}
          filters={(Object.keys(FILTERS) as Filter[]).map((f) => ({ value: f, label: FILTERS[f].label, count: data.audit.filter(FILTERS[f].test).length }))}
        />
        <div className="flex items-center gap-2 border-b px-4 py-2 text-xs">
          <label htmlFor="audit-party" className="text-muted-foreground">Company</label>
          <NativeSelect id="audit-party" size="sm" value={party} onChange={(e) => setParty(e.target.value)}>
            <NativeSelectOption value="all">All companies</NativeSelectOption>
            {parties.map((p) => <NativeSelectOption key={p} value={p}>{p}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <DataTable rows={rows} columns={columns} rowKey={(a) => a.id} initialSort={{ key: "at", dir: "desc" }} pageSize={20} />
      </Panel>
    </PageContainer>
  );
}
