import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import DataTable, { type Column } from "@/components/data-table.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { countBy, matches } from "@/lib/collections.ts";
import { formatDateTime } from "@/lib/format.ts";
import { PLATFORM_PARTY } from "@/domain/roles.ts";
import type { PlatformUser, UserStatus } from "@/domain/types.ts";

export const Route = createFileRoute("/_app/admin/users")({
  head: () => ({ meta: [{ title: "Identity and access | XDrive Governance" }] }),
  component: UsersPage,
});

const TONE: Record<UserStatus, "success" | "warning" | "danger"> = { active: "success", pending: "warning", suspended: "danger" };
type Filter = "all" | UserStatus | "no_mfa";

function UsersPage() {
  const { data: all, run } = useOps();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const counts = countBy(all.users, (u) => u.status);
  const rows = all.users.filter((u) => (filter === "all" || (filter === "no_mfa" ? !u.mfa : u.status === filter)) && matches(search, u.name, u.email, u.party, u.role));

  const columns: Column<PlatformUser>[] = [
    { key: "name", header: "User", sortValue: (u) => u.name, cell: (u) => <div className="flex flex-col"><span className="font-medium">{u.name}</span><span className="text-xs text-muted-foreground">{u.email}</span></div> },
    { key: "party", header: "Company", sortValue: (u) => u.party, cell: (u) => u.party, className: "max-md:hidden" },
    { key: "role", header: "Role", sortValue: (u) => u.role, cell: (u) => u.role },
    { key: "mfa", header: "MFA", cell: (u) => <StatusBadge tone={u.mfa ? "success" : "warning"} dot={false}>{u.mfa ? "On" : "Off"}</StatusBadge>, className: "max-lg:hidden" },
    { key: "last", header: "Last active", sortValue: (u) => u.lastActiveAt, cell: (u) => formatDateTime(u.lastActiveAt), className: "max-xl:hidden" },
    { key: "status", header: "Status", sortValue: (u) => u.status, cell: (u) => <StatusBadge tone={TONE[u.status]}>{u.status[0].toUpperCase() + u.status.slice(1)}</StatusBadge> },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (u) =>
        u.party === PLATFORM_PARTY ? (
          <span className="text-xs text-muted-foreground">Platform account</span>
        ) : u.status === "active" ? (
          <Button size="sm" variant="ghost" onClick={() => run({ type: "setUserStatus", userId: u.id, status: "suspended" }, `${u.name} suspended`)}>Suspend</Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => run({ type: "setUserStatus", userId: u.id, status: "active" }, `${u.name} activated`)}>{u.status === "pending" ? "Approve" : "Reinstate"}</Button>
        ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Platform governance"
        title="Identity and Access"
        description="Accounts across every tenant. Changes here are simulated; in production they map to XDrive's own identity provider and Row Level Security roles, never a duplicate user store."
      />
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Name, email, company, role…"
          value={filter}
          onChange={setFilter}
          filters={[
            { value: "all", label: "All", count: all.users.length },
            { value: "active", label: "Active", count: counts.active ?? 0 },
            { value: "pending", label: "Pending", count: counts.pending ?? 0 },
            { value: "suspended", label: "Suspended", count: counts.suspended ?? 0 },
            { value: "no_mfa", label: "Without MFA", count: all.users.filter((u) => !u.mfa).length },
          ]}
        />
        <DataTable rows={rows} columns={columns} rowKey={(u) => u.id} pageSize={15} />
      </Panel>
    </PageContainer>
  );
}
