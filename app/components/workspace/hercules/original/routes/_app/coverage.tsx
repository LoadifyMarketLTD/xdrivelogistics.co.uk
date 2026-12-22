import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import StatusBadge from "../../components/status-badge";
import { cn } from "../../lib/utils";
import { BUSINESS_VALUES, COVERAGE, GATES, type AreaStatus, type GateResult } from "./-components/coverage-data";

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

export default function CoveragePage() {
  const count = (s: AreaStatus) => COVERAGE.filter((m) => m.status === s).length;
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Platform"
        title="Coverage Register"
        meta={<StatusBadge tone="warning">Not release ready</StatusBadge>}
        description="Status of each workspace area against gates G01–G08. PASS needs recorded evidence. Security, end-to-end and visual gates stay Not tested until they are exercised with real accounts."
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
      <Panel title="Business values and their authority" description="Read from the XDrive code that applies them.">
        <ul className="divide-y">
          {BUSINESS_VALUES.map((v) => (
            <li key={v.id} className="grid gap-1 p-4 text-sm md:grid-cols-[1.2fr_1fr_0.8fr_1.6fr] md:gap-4">
              <span className="font-medium">{v.label}</span>
              <span className="font-mono text-xs break-words">{v.value}</span>
              <span className="text-xs"><StatusBadge tone="success">Applied by XDrive</StatusBadge> <span className="text-muted-foreground">{v.owner}</span></span>
              <span className="text-xs text-muted-foreground">{v.note}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </PageContainer>
  );
}
