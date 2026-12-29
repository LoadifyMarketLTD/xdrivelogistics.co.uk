import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, BadgeCheck, Building2, Database, FileWarning, Gavel, PlugZap, ScrollText, ShieldAlert, Truck, Users } from "lucide-react";
import KpiCard from "@/components/kpi-card.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { countBy } from "@/lib/collections.ts";
import { formatDateTime, formatNumber } from "@/lib/format.ts";
import type { RoutePath } from "@/router.tsx";

export const Route = createFileRoute("/_app/admin/")({
  head: () => ({ meta: [{ title: "Platform health | XDrive Governance" }] }),
  component: PlatformHealthPage,
});

function PlatformHealthPage() {
  const { data: all, index } = useOps();
  const companies = countBy(all.companies, (c) => c.verification);
  const docsInReview = all.documents.filter((d) => d.status === "in_review");
  const disputes = all.pods.filter((p) => p.status === "disputed");
  const overdue = all.invoices.filter((i) => i.status === "overdue");
  const denied = all.audit.filter((a) => a.outcome === "denied");
  const suspended = all.users.filter((u) => u.status === "suspended");
  const pendingUsers = all.users.filter((u) => u.status === "pending");

  const actions: Array<{ label: string; count: number; to: RoutePath; tone: "danger" | "warning" | "accent" | "info"; detail: string }> = [
    { label: "Companies awaiting verification", count: companies.pending ?? 0, to: "/admin/approvals", tone: "accent", detail: "Onboarding queue" },
    { label: "Documents awaiting review", count: docsInReview.length, to: "/admin/approvals", tone: "warning", detail: "Compliance queue" },
    { label: "Disputed proof of delivery", count: disputes.length, to: "/pod", tone: "danger", detail: "Blocks invoicing" },
    { label: "Overdue invoices across network", count: overdue.length, to: "/finance", tone: "danger", detail: "Buyer payment risk" },
    { label: "Denied actions (audit)", count: denied.length, to: "/admin/audit", tone: "info", detail: "Permission checks working" },
    { label: "User accounts pending", count: pendingUsers.length, to: "/admin/users", tone: "warning", detail: "Identity and access" },
  ];

  const services = [
    { name: "Prototype data layer", state: "Demonstration", tone: "accent" as const, note: "Deterministic demo data held in this browser session." },
    { name: "XDrive platform API", state: "Not connected", tone: "neutral" as const, note: "Read-only connection prepared; awaiting API base URL and token." },
    { name: "XDrive Supabase (read-only)", state: "Not connected", tone: "neutral" as const, note: "Awaiting project URL and read-only key. No writes are ever made." },
    { name: "Hercules Auth", state: "Operational", tone: "success" as const, note: "Identity for this console. XDrive accounts are not duplicated." },
    { name: "Payments (Stripe / Pay by Bank)", state: "Not connected", tone: "neutral" as const, note: "Readiness only. No transactions possible." },
  ];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Platform governance"
        title="Platform Health and Action Centre"
        description="Super Admin view across every tenant: what needs a decision now, and the honest state of each connected service."
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Companies" value={formatNumber(all.companies.length)} icon={Building2} to="/admin/companies" hint={`${companies.verified ?? 0} verified`} />
        <KpiCard label="Drivers" value={formatNumber(all.drivers.length)} icon={Truck} to="/admin/drivers" />
        <KpiCard label="Users" value={formatNumber(all.users.length)} icon={Users} to="/admin/users" hint={`${suspended.length} suspended`} />
        <KpiCard label="Live jobs" value={formatNumber(index.activeJobs.length)} icon={Activity} tone="info" to="/admin/inspector" />
        <KpiCard label="Compliance actions" value={formatNumber(docsInReview.length + all.documents.filter((d) => d.status === "expired").length)} icon={FileWarning} tone="warning" to="/admin/approvals" />
        <KpiCard label="Disputes" value={formatNumber(disputes.length)} icon={Gavel} tone="danger" to="/pod" />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <Panel title="Action centre" description="Queues ordered by urgency. Each opens the screen where the decision is made.">
          <ul className="divide-y">
            {actions.map((a) => (
              <li key={a.label}>
                <Link to={a.to} className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-muted/40">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{a.label}</span>
                    <span className="block text-xs text-muted-foreground">{a.detail}</span>
                  </span>
                  <StatusBadge tone={a.count ? a.tone : "success"}>{a.count ? formatNumber(a.count) : "Clear"}</StatusBadge>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Service status" description="Never shown as healthy unless verified." actions={<Link to="/integrations" className="cursor-pointer text-xs font-medium text-primary hover:underline">Integrations</Link>}>
          <ul className="divide-y">
            {services.map((s) => (
              <li key={s.name} className="flex items-start gap-3 px-4 py-3">
                {s.name.startsWith("XDrive") ? <PlugZap className="mt-0.5 size-4 text-muted-foreground" /> : <Database className="mt-0.5 size-4 text-muted-foreground" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{s.name}</span>
                  <span className="block text-xs text-muted-foreground">{s.note}</span>
                </span>
                <StatusBadge tone={s.tone}>{s.state}</StatusBadge>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel title="Recent security events" description="Denied actions and account changes" actions={<Link to="/admin/audit" className="cursor-pointer text-xs font-medium text-primary hover:underline">Full audit log</Link>}>
        <ul className="divide-y">
          {[...denied, ...all.audit.filter((a) => a.action === "Changed permissions")].slice(0, 6).map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              {a.outcome === "denied" ? <ShieldAlert className="size-4 text-xd-danger" /> : a.action === "Changed permissions" ? <BadgeCheck className="size-4 text-xd-royal" /> : <ScrollText className="size-4" />}
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{a.actorName}</span> · {a.action} · {a.entity}
                <span className="text-muted-foreground"> · {a.detail}</span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(a.at)}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </PageContainer>
  );
}
