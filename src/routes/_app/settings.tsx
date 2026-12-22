import { createFileRoute } from "@tanstack/react-router";
import { Check, Minus } from "lucide-react";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { useAuth } from "@/hooks/use-auth.ts";
import { useOps } from "@/hooks/use-ops.ts";
import { ROLE_ORDER, ROLES, type Permission } from "@/domain/roles.ts";
import { cn } from "@/lib/utils.ts";
import LoadAlertSettings from "./-components/load-alert-settings.tsx";

export const Route = createFileRoute("/_app/settings")({
  head: () => ({ meta: [{ title: "Settings | XDrive Operations" }] }),
  component: SettingsPage,
});

const MATRIX: Array<{ p: Permission; label: string }> = [
  { p: "load.post", label: "Post loads" },
  { p: "quote.submit", label: "Submit quotes" },
  { p: "quote.award", label: "Accept and award quotes" },
  { p: "job.assign", label: "Assign drivers" },
  { p: "job.progress", label: "Update job status" },
  { p: "job.cancel", label: "Cancel jobs" },
  { p: "pod.capture", label: "Capture POD" },
  { p: "invoice.manage", label: "Raise and manage invoices" },
  { p: "invoice.pay", label: "Pay invoices" },
  { p: "finance.view", label: "View prices and finance" },
  { p: "document.submit", label: "Submit compliance documents" },
];

function SettingsPage() {
  const { user } = useAuth();
  const { data, actor, index } = useOps();
  const me = actor.driverId ? index.driverById.get(actor.driverId) : undefined;
  const company = data.companies.find((c) => c.name === actor.party);
  const roles = ROLE_ORDER.filter((r) => r !== "super_admin");

  return (
    <PageContainer>
      <PageHeader eyebrow="Account" title="Settings" description="Profile, notification preferences, load alerts, team permissions and private groups for your workspace." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Profile" description="Signed in with Hercules Auth. The workspace persona is a demonstration switch." bodyClassName="grid gap-3 p-4 text-sm sm:grid-cols-2">
          <Field label="Signed-in account" value={user?.email || "Not signed in"} />
          <Field label="Workspace persona" value={`${actor.name || me?.name || ""} · ${ROLES[actor.role].label}`} />
          <Field label="Company" value={actor.party} />
          <Field label="Company number" value={company?.companyNumber ?? "-"} />
          <Field label="Verification" value={company ? company.verification : "-"} />
          <Field label="Plan" value={company ? `${company.plan} (no commission)` : "-"} />
        </Panel>
        <Panel title="Notifications" description="Delivery channels. Demo only: nothing is sent." bodyClassName="divide-y">
          {(["Push", "Email", "SMS"] as const).map((ch) => (
            <div key={ch} className="flex items-center justify-between px-4 py-3 text-sm">
              <span>{ch} notifications</span>
              <StatusBadge tone={me?.preferences.notifyBy.includes(ch) || (!me && ch !== "SMS") ? "success" : "neutral"}>
                {me?.preferences.notifyBy.includes(ch) || (!me && ch !== "SMS") ? "On" : "Off"}
              </StatusBadge>
            </div>
          ))}
          {me ? (
            <div className="px-4 py-3 text-xs text-muted-foreground">
              Preferred lanes: {me.preferences.lanes.join(", ")} · max radius {me.preferences.maxRadiusMiles} mi
            </div>
          ) : null}
        </Panel>
      </div>

      {me ? <LoadAlertSettings key={me.id} driver={me} /> : null}

      <Panel title="Role permissions" description="What each workspace role can do. Enforced on every action in this prototype; production enforces the same rules server-side.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-muted/60 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-2 text-left">Permission</th>
                {roles.map((r) => <th key={r} className={cn("px-2 py-2 text-center", r === actor.role && "text-primary")}>{ROLES[r].short}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y">
              {MATRIX.map((m) => (
                <tr key={m.p}>
                  <td className="px-4 py-2 font-medium">{m.label}</td>
                  {roles.map((r) => (
                    <td key={r} className={cn("px-2 py-2 text-center", r === actor.role && "bg-accent/50")}>
                      {ROLES[r].permissions.includes(m.p) ? <Check className="mx-auto size-4 text-xd-deep-green" aria-label="Allowed" /> : <Minus className="mx-auto size-4 text-muted-foreground/40" aria-label="Not allowed" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Private groups" description="Trusted networks for private load posting and invitations.">
        <ul className="divide-y">
          {data.groups.map((g) => (
            <li key={g.id} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <span className="font-medium">{g.name}</span>
              <span className="text-xs text-muted-foreground">
                {g.owner === actor.party ? "You own this group" : `Owned by ${g.owner}`} · {g.members.length} members: {g.members.join(", ")}
              </span>
            </li>
          ))}
          {data.groups.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">You are not in any private groups.</li> : null}
        </ul>
      </Panel>
    </PageContainer>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border p-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="truncate pt-0.5 font-medium">{value}</p>
    </div>
  );
}
