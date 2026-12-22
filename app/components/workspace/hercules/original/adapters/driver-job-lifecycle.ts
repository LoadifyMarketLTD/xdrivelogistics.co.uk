import { resolveLifecycleStages, type LifecycleStage, type RawStage } from "../lib/lifecycle";
import { canonicalJobStatus } from "../../../../../../lib/driverDashboard";

export type TimelineEvent = { eventType: string; createdAt: string | null };
type Source = {
  status: string;
  bookedAt: string | null;
  timeline: readonly TimelineEvent[];
  pod: { generated: boolean | null; generatedAt: string | null };
};

const STOPPED = new Set(["cancelled", "failed", "driver_declined", "collection_failed", "delivery_failed", "expired"]);
const ACCEPTED_OR_LATER = new Set(["accepted", "on_my_way", "on_site_pickup", "loaded", "in_transit", "on_site_delivery", "delivered", "completed", "invoiced", "paid"]);

/** Original lifecycle stepper order, evidenced by XDrive tracking events and job records. */
export function driverJobLifecycle(source: Source): LifecycleStage[] {
  const status = canonicalJobStatus(source.status, source.status);
  const event = (...types: string[]) => {
    const found = source.timeline.find((entry) => types.includes(entry.eventType));
    return found ? { at: found.createdAt, evidence: "recorded" as const } : { evidence: null };
  };
  const awarded = event("awarded");
  const outcome = event("delivered", "completed");
  const raw: RawStage[] = [
    { key: "created", label: "Load created", ...event("created") },
    { key: "awarded", label: "Awarded", ...(awarded.evidence || !source.bookedAt ? awarded : { at: source.bookedAt, evidence: "record" as const }) },
    { key: "assigned", label: "Driver assigned", ...event("allocated") },
    // Acceptance is stored on the job itself; the tracking table only keeps a free-text note for it.
    { key: "driver_ok", label: "Driver accepted", evidence: ACCEPTED_OR_LATER.has(status) ? "record" : null },
    { key: "to_collection", label: "On my way to collection", ...event("on_my_way_to_pickup", "driver_en_route") },
    { key: "at_collection", label: "Arrived at collection", ...event("on_site_pickup", "arrived_pickup") },
    { key: "loaded", label: "Loaded", ...event("loaded", "collected") },
    { key: "to_delivery", label: "On my way to delivery", ...event("on_my_way_to_delivery", "in_transit") },
    { key: "at_delivery", label: "Arrived at delivery", ...event("on_site_delivery", "arrived_delivery") },
    { key: "delivered", label: "Delivered", ...outcome },
    { key: "pod", label: "Proof of delivery completed", at: source.pod.generatedAt, evidence: source.pod.generated === true ? "record" : null },
  ];
  return resolveLifecycleStages(raw, STOPPED.has(status));
}
