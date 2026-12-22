import type { DashboardJob } from "../components/job-list";
import type { WorkspaceJob } from "../../../useCompanyWorkspaceData";
import { normalizedJobStatus, workspaceJobOperationalLabel } from "../../../../../../lib/jobs/workspaceJobStage";
import { tone } from "../../my-loads-detail-adapter";

const validDate = (value: string | null | undefined) => (value && Number.isFinite(Date.parse(value)) ? value : null);
const place = (town: string | null | undefined, postcode: string | null | undefined, fallback: string) => {
  if (!town) return postcode || fallback;
  return postcode && !town.toUpperCase().includes(postcode.toUpperCase()) ? `${town}, ${postcode}` : town;
};

/** One assigned booking in the original dashboard job list. */
export function driverJobRow(job: WorkspaceJob): DashboardJob {
  return {
    id: job.id,
    reference: job.booking_reference || job.load_reference || job.load_ref || `XDL-${job.id.slice(0, 8).toUpperCase()}`,
    statusLabel: workspaceJobOperationalLabel(job),
    tone: tone(job),
    origin: job.pickup_location || job.pickup_postcode || "Collection not set",
    destination: job.delivery_location || job.delivery_postcode || "Delivery not set",
    collectionAt: job.pickup_datetime,
    driverName: "Assigned to you",
    etaAt: null,
    dropCount: null,
  };
}

const BEFORE_LOADED = new Set(["awarded", "allocated", "accepted", "on_my_way", "on_site_pickup"]);

/** Collection until the goods are loaded, then delivery. */
export function nextDriverStop(job: WorkspaceJob): { kind: "collection" | "delivery"; place: string; at: string | null } {
  return BEFORE_LOADED.has(normalizedJobStatus(job))
    ? { kind: "collection", place: place(job.pickup_location, job.pickup_postcode, "Collection not set"), at: validDate(job.pickup_datetime) }
    : { kind: "delivery", place: place(job.delivery_location, job.delivery_postcode, "Delivery not set"), at: validDate(job.delivery_datetime) };
}
