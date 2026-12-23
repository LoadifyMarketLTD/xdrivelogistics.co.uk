import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { cn } from "@/lib/utils.ts";
import type { OpsMapProps } from "./ops-map-types.ts";

// Leaflet touches `window` on import, so it loads only in the browser.
const OpsMapInner = lazy(() => import("./ops-map-inner.tsx"));

export default function OpsMap(props: OpsMapProps) {
  const fallback = <Skeleton className={cn("rounded-none", props.className)} />;
  return (
    <ClientOnly fallback={fallback}>
      <Suspense fallback={fallback}>
        <OpsMapInner {...props} />
      </Suspense>
    </ClientOnly>
  );
}
