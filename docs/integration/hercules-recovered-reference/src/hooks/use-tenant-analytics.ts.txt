import { useMemo } from "react";
import { buildAnalytics, type TenantAnalytics } from "@/domain/analytics.ts";
import { useOps } from "@/hooks/use-ops.ts";

/** Analytics over the current workspace's own records only (never network data). */
export function useTenantAnalytics(weeks = 4): TenantAnalytics {
  const { data, actor, anchor } = useOps();
  return useMemo(() => buildAnalytics(data, actor, anchor, weeks), [data, actor, anchor, weeks]);
}
