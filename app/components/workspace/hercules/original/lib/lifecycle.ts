// Stage contract of the original src/domain/lifecycle.ts. Stages are built from
// XDrive tracking events and records only; generated demo history does not exist here.
export type StageState = "done" | "current" | "todo" | "exception" | "not_recorded";
export type StageEvidence = "recorded" | "record" | null;
export type LifecycleStage = { key: string; label: string; state: StageState; at?: string; evidence: StageEvidence };
export type RawStage = { key: string; label: string; at?: string | null; evidence: StageEvidence; failed?: boolean };

/**
 * A stage is done only when evidence exists. Earlier stages without evidence
 * show "not recorded", and nothing after a stopped booking is offered as next.
 */
export function resolveLifecycleStages(raw: RawStage[], stopped: boolean): LifecycleStage[] {
  const lastEvidenced = raw.reduce((m, s, i) => (s.evidence ? i : m), -1);
  return raw.map((s, i): LifecycleStage => {
    const base = { key: s.key, label: s.label, at: s.at ?? undefined, evidence: s.evidence };
    if (s.failed) return { ...base, state: "exception" };
    if (s.evidence) return { ...base, state: "done" };
    if (i < lastEvidenced) return { ...base, state: "not_recorded" };
    if (i === lastEvidenced + 1) return { ...base, state: stopped ? "exception" : "current" };
    return { ...base, state: "todo" };
  });
}
