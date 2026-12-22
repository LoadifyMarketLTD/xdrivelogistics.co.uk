import { createFileRoute } from "@tanstack/react-router";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { ASSUMPTIONS, BASIS_META } from "@/domain/assumptions.ts";
import { cn } from "@/lib/utils.ts";
import { COVERAGE, GATES, type AreaStatus, type GateResult } from "./-components/coverage-data.ts";

export const Route = createFileRoute("/_app/coverage")({
  head: () => ({ meta: [{ title: "Coverage register | XDrive Operations" }] }),
  component: CoveragePage,
});

const AREA_TONE: Record<AreaStatus, "success" | "info" | "warning"> = { VERIFIED: "success", IMPLEMENTED: "info", BLOCKED: "warning" };

const GATE_CLASS: Record<GateResult, string> = {
  PASS: "bg-xd-deep-green/15 text-xd-deep-green",
  FAIL: "bg-xd-danger/15 text-xd-danger",
  BLOCKED: "bg-xd-warning/20 text-[#8A5A00]",
  "NOT TESTED": "bg-muted text-muted-foreground",
};

function GateChip({ result, label }: { result: GateResult; label?: string }) {
  return (
    <span className={cn("inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold", GATE_CLASS[result])} title={result}>
      {label ? `${label} ` : ""}
      {result === "NOT TESTED" ? "NT" : result}
    </span>
  );
}

const display = (v: unknown): string => {
  if (Array.isArray(v)) {
    // Tax codes are objects; payment terms are plain numbers (0 = pay now).
    return v.map((t: unknown) => (typeof t === "object" && t !== null && "code" in t && "rateBp" in t ? `${String(t.code)} ${(Number(t.rateBp) / 100).toFixed(0)}%` : String(t))).join(", ");
  }
  if (v === null) return "None (must be supplied)";
  if (typeof v === "object") return Object.entries(v as Record<string, unknown>).map(([k, x]) => `${k}: ${String(x)}`).join(", ");
  return String(v);
};

function CoveragePage() {
  const count = (s: AreaStatus) => COVERAGE.filter((m) => m.status === s).length;
  const assumptions = Object.values(ASSUMPTIONS);
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Prototype"
        title="Coverage Register"
        meta={<StatusBadge tone="warning">Not release ready</StatusBadge>}
        description="R1 truth-mode status against gates G01–G08. PASS here is prototype evidence only (unit tests and visual review in this build). Security, permissions and end-to-end gates stay BLOCKED until the XDrive backend, schema and RLS exist. No production acceptance is claimed."
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Areas tracked", value: COVERAGE.length },
          { label: "Verified", value: count("VERIFIED") },
          { label: "Implemented only", value: count("IMPLEMENTED") },
          { label: "Blocked", value: count("BLOCKED") },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-4">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{s.label}</p>
            <p className="pt-1 text-2xl font-semibold">{s.value}</p>
          </div>
        ))}
      </div>
      <Panel title="Quality gates" description="Results are PASS, FAIL, NOT TESTED (NT) or BLOCKED.">
        <ul className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-4">
          {GATES.map((g) => (
            <li key={g.id} className="bg-card p-3 text-sm">
              <span className="font-mono text-xs font-semibold text-primary">{g.id}</span> <span className="font-medium">{g.name}</span>
              <p className="pt-0.5 text-xs text-muted-foreground">{g.test}</p>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Register">
        {/* Cards on small screens; a gate matrix from md up. */}
        <ul className="divide-y md:hidden">
          {COVERAGE.map((m) => (
            <li key={m.area} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium">{m.area}</p>
                <StatusBadge tone={AREA_TONE[m.status]}>{m.status}</StatusBadge>
              </div>
              <div className="flex flex-wrap gap-1">
                {GATES.map((g) => <GateChip key={g.id} label={g.id} result={m.gates[g.id] ?? "NOT TESTED"} />)}
              </div>
              <p className="text-xs text-muted-foreground">{m.evidence}</p>
            </li>
          ))}
        </ul>
        <div className="max-md:hidden overflow-x-auto">
          <table className="w-full min-w-[1080px] text-sm">
            <thead className="bg-muted/60 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-2 text-left">Area</th>
                <th className="px-3 py-2 text-left">Status</th>
                {GATES.map((g) => <th key={g.id} className="px-1.5 py-2 text-center font-mono" title={g.name}>{g.id}</th>)}
                <th className="px-4 py-2 text-left">Evidence and gaps</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {COVERAGE.map((m) => (
                <tr key={m.area} className="align-top">
                  <td className="px-4 py-2.5 font-medium">{m.area}</td>
                  <td className="px-3 py-2.5"><StatusBadge tone={AREA_TONE[m.status]}>{m.status}</StatusBadge></td>
                  {GATES.map((g) => (
                    <td key={g.id} className="px-1.5 py-2.5 text-center"><GateChip result={m.gates[g.id] ?? "NOT TESTED"} /></td>
                  ))}
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">{m.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Business values and their authority" description="Verified values were read in XDrive main at the audited commit. R2 decisions are this lab's own proposals where main is silent or contradictory: applied, but not XDrive authority until the owner signs them off. Unconfirmed values are placeholders.">
        <ul className="divide-y">
          {assumptions.map((a) => (
            <li key={a.id} className="grid gap-1 p-4 text-sm md:grid-cols-[1.2fr_1fr_0.8fr_1.6fr] md:gap-4">
              <span className="font-medium">{a.label}</span>
              <span className="font-mono text-xs break-words">{display(a.value)}</span>
              <span className="text-xs"><StatusBadge tone={BASIS_META[a.basis].tone}>{BASIS_META[a.basis].label}</StatusBadge> <span className="text-muted-foreground">{a.owner}</span></span>
              <span className="text-xs text-muted-foreground">{a.note}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </PageContainer>
  );
}
