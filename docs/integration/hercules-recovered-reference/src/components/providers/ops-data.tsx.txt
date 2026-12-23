import { useCallback, useMemo, useReducer, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { OpsContext, type OpsContextValue } from "@/hooks/use-ops.ts";
import { generateDemoData } from "@/lib/demo/generate.ts";
import { buildIndexes } from "@/lib/ops-index.ts";
import { actorIdentity, checkCommand, opsReducer, type AuthIdentity, type OpsCommand } from "@/domain/ops-store.ts";
import { can, ROLE_COOKIE, ROLES, type Role } from "@/domain/roles.ts";
import { scopeData } from "@/domain/scope.ts";

/**
 * Holds the prototype dataset: generated demonstration data kept in memory per
 * session, so nothing ever writes to XDrive production systems. A live adapter
 * can replace `generateDemoData` without touching pages.
 */
export default function OpsDataProvider({
  anchor,
  initialRole,
  auth,
  children,
}: {
  anchor: number;
  initialRole: Role;
  auth: AuthIdentity | null;
  children: ReactNode;
}) {
  const [all, dispatch] = useReducer(opsReducer, anchor, generateDemoData);
  const [role, setRoleState] = useState<Role>(initialRole);
  const actor = ROLES[role].persona;

  const setRole = useCallback((next: Role) => {
    // Remembered across reloads so the server renders the same workspace.
    document.cookie = `${ROLE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    setRoleState(next);
  }, []);

  const run = useCallback(
    (command: OpsCommand, success?: string) => {
      const action = { ...command, actor, auth, at: new Date().toISOString() };
      const reason = checkCommand(all, action);
      dispatch(action);
      if (reason) {
        if (command.type !== "markRead") toast.error("Action not allowed", { description: reason });
        return false;
      }
      if (success) toast.success(success, { description: "Demonstration only. Nothing was sent to XDrive." });
      return true;
    },
    [actor, all, auth],
  );

  const value = useMemo((): OpsContextValue => {
    const data = scopeData(all, actor);
    const me = actorIdentity(actor, all);
    return {
      data,
      index: buildIndexes(data, me),
      actor,
      auth,
      me,
      can: (p) => can(actor.role, p),
      setRole,
      run,
      anchor,
      source: "demo",
    };
  }, [all, actor, auth, setRole, run, anchor]);

  return <OpsContext value={value}>{children}</OpsContext>;
}
