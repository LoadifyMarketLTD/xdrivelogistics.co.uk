"use client";
import type { ReactNode } from "react";
import { Check, Minus } from "lucide-react";
import Panel from "../../components/panel";
import { cn } from "../../lib/utils";
import { plural } from "../../lib/format";
import { getWorkspaceCapabilities, type WorkspaceCapability, type WorkspaceRole } from "../../../../../../../lib/workspaceRole";
import type { PrivateNetworkGroup } from "../../../../usePrivateNetworkGroups";

const ROLES: Array<{ id: WorkspaceRole; short: string }> = [
  { id: "owner_driver", short: "Owner driver" },
  { id: "company_admin", short: "Admin" },
  { id: "fleet_manager", short: "Fleet" },
  { id: "dispatcher", short: "Dispatch" },
  { id: "broker", short: "Broker" },
  { id: "customer", short: "Customer" },
  { id: "driver", short: "Driver" },
];
/** Same rows as the original matrix, read from the capabilities XDrive enforces. */
const MATRIX: Array<{ label: string; anyOf: WorkspaceCapability[] }> = [
  { label: "Post loads", anyOf: ["loads.create"] },
  { label: "Submit quotes", anyOf: ["quotes.submit"] },
  { label: "Accept and award quotes", anyOf: ["quotes.award"] },
  { label: "Assign drivers", anyOf: ["jobs.allocate"] },
  { label: "Update job status", anyOf: ["jobs.execute", "jobs.dispatch"] },
  { label: "Review POD", anyOf: ["jobs.review_pod"] },
  { label: "Raise and manage invoices", anyOf: ["invoices.customer.manage", "invoices.carrier.manage"] },
  { label: "Manage payments", anyOf: ["payments.manage"] },
  { label: "Submit compliance documents", anyOf: ["documents.own.manage", "documents.company.manage"] },
  { label: "Manage company users", anyOf: ["company.members.manage"] },
  { label: "Change workspace settings", anyOf: ["settings.manage"] },
];

export type SettingsOverviewProps = {
  profile: Array<{ label: string; value: string }>;
  role: WorkspaceRole;
  notifications: ReactNode;
  loadAlerts?: ReactNode;
  readiness?: ReactNode;
  groups: { rows: PrivateNetworkGroup[]; loading: boolean; error: string };
};

/** Body of the original Settings page. The surrounding shell adds XDrive's section switcher. */
export default function SettingsOverview({ profile, role, notifications, loadAlerts, readiness, groups }: SettingsOverviewProps) {
  // Owners and carrier administrators share the Company Admin column.
  const current = role === "company_owner" || role === "carrier_admin" ? "company_admin" : role;
  const capabilities = new Map(ROLES.map((r) => [r.id, new Set(getWorkspaceCapabilities(r.id))]));
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Profile" description="Your signed-in account and active company." bodyClassName="grid gap-3 p-4 text-sm sm:grid-cols-2">
          {profile.map((f) => (
            <Field key={f.label} {...f} />
          ))}
        </Panel>
        {notifications}
      </div>

      {readiness}
      {loadAlerts}

      <Panel title="Role permissions" description="What each workspace role can do. Your company role can limit these further. XDrive enforces the same rules on the server.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-muted/60 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-2 text-left">Permission</th>
                {ROLES.map((r) => <th key={r.id} className={cn("px-2 py-2 text-center", r.id === current && "text-primary")}>{r.short}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y">
              {MATRIX.map((m) => (
                <tr key={m.label}>
                  <td className="px-4 py-2 font-medium">{m.label}</td>
                  {ROLES.map((r) => (
                    <td key={r.id} className={cn("px-2 py-2 text-center", r.id === current && "bg-accent/50")}>
                      {m.anyOf.some((c) => capabilities.get(r.id)?.has(c)) ? <Check className="mx-auto size-4 text-xd-deep-green" aria-label="Allowed" /> : <Minus className="mx-auto size-4 text-muted-foreground/40" aria-label="Not allowed" />}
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
          {groups.rows.map((g) => (
            <li key={g.id} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <span className="font-medium">{g.name}</span>
              <span className="text-xs text-muted-foreground">
                {plural(g.members.length, "member")}{g.members.length ? `: ${g.members.map((m) => m.companyName).join(", ")}` : ""}
              </span>
            </li>
          ))}
          {groups.rows.length === 0 ? (
            <li className="p-6 text-center text-sm text-muted-foreground">{groups.loading ? "Loading private groups…" : groups.error || "Your company has no private groups."}</li>
          ) : null}
        </ul>
      </Panel>
    </>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border p-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="truncate pt-0.5 font-medium" title={value}>{value}</p>
    </div>
  );
}
