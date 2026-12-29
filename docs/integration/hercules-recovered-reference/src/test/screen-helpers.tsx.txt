// Shared helpers for screen-level tests (jsdom). Not shipped in the app bundle.
import type { ReactNode } from "react";
import axe from "axe-core";
import { render } from "@testing-library/react";
import { vi } from "vitest";
import { OpsContext, type OpsContextValue } from "@/hooks/use-ops.ts";
import { generateDemoData } from "@/lib/demo/generate.ts";
import { buildIndexes } from "@/lib/ops-index.ts";
import { actorIdentity } from "@/domain/ops-store.ts";
import { can, ROLES, type Role } from "@/domain/roles.ts";
import { scopeData } from "@/domain/scope.ts";

export const TEST_NOW = Date.UTC(2026, 11, 6, 10, 0);

/** The same tenant-scoped context the app builds, with `run` replaced by a spy. */
export function opsValue(role: Role, run: OpsContextValue["run"] = vi.fn(() => true)): OpsContextValue {
  const all = generateDemoData(TEST_NOW);
  const actor = ROLES[role].persona;
  const data = scopeData(all, actor);
  const me = actorIdentity(actor, all);
  return {
    data,
    index: buildIndexes(data, me),
    actor,
    auth: null,
    me,
    can: (p) => can(role, p),
    setRole: vi.fn(),
    run,
    anchor: TEST_NOW,
    source: "demo",
  };
}

export function renderWithOps(ui: ReactNode, value: OpsContextValue) {
  return render(<OpsContext value={value}>{ui}</OpsContext>);
}

/**
 * Runs axe-core on a rendered tree. jsdom has no layout engine, so colour
 * contrast is excluded here; it is checked visually instead.
 */
export async function axeViolations(root: Element = document.body) {
  const result = await axe.run(root, {
    rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
  });
  return result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}
