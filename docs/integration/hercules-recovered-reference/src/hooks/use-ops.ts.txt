import { createContext, useContext } from "react";
import type { OpsData } from "@/domain/types.ts";
import type { OpsIndexes } from "@/lib/ops-index.ts";
import type { AuthIdentity, OpsCommand } from "@/domain/ops-store.ts";
import type { Actor, Permission, Role } from "@/domain/roles.ts";

export type OpsContextValue = {
  /** Records the current persona may see (tenant-scoped). */
  data: OpsData;
  index: OpsIndexes;
  actor: Actor;
  /** Signed-in account behind every action, recorded in the audit log. */
  auth: AuthIdentity | null;
  /** Display identity of the persona: company name, or driver name. */
  me: string;
  can: (permission: Permission) => boolean;
  setRole: (role: Role) => void;
  /**
   * Runs a guarded command. Shows a toast with the outcome and returns
   * whether it succeeded. Denied attempts are written to the audit log.
   */
  run: (command: OpsCommand, success?: string) => boolean;
  /** Fixed reference time the demo dataset was generated against. */
  anchor: number;
  source: "demo" | "live";
};

export const OpsContext = createContext<OpsContextValue | null>(null);

export function useOps(): OpsContextValue {
  const ctx = useContext(OpsContext);
  if (!ctx) throw new Error("useOps must be used inside OpsDataProvider");
  return ctx;
}
