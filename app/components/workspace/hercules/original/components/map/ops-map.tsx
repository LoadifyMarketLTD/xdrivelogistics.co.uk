"use client";
import dynamic from "next/dynamic";
import { Skeleton } from "../ui/skeleton";
import type { OpsMapProps } from "./ops-map-types";

// Leaflet touches `window` on import, so it loads only in the browser.
const OpsMapInner = dynamic(() => import("./ops-map-inner"), {
  ssr: false,
  loading: () => <Skeleton className="h-full min-h-[380px] w-full rounded-none" />,
});

export default function OpsMap(props: OpsMapProps) {
  return <OpsMapInner {...props} />;
}
