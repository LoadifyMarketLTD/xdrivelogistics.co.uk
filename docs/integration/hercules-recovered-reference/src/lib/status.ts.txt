import { LIVE_STATUSES } from "@/domain/job-filters.ts";
import type {
  AlertSeverity,
  ComplianceStatus,
  DriverStatus,
  GpsStatus,
  InvoiceStatus,
  JobStatus,
  LoadStatus,
  LoadVisibility,
  PodStatus,
  QuoteStatus,
  StopStatus,
  VehicleStatus,
  VerificationStatus,
} from "@/domain/types.ts";

export type Tone = "success" | "warning" | "danger" | "info" | "primary" | "neutral" | "accent";

type StatusMeta = { label: string; tone: Tone };

export const JOB_STATUS: Record<JobStatus, StatusMeta> = {
  offer_pending: { label: "Awaiting carrier", tone: "warning" },
  awaiting_driver: { label: "Awaiting driver", tone: "accent" },
  assigned: { label: "Driver assigned", tone: "neutral" },
  accepted: { label: "Driver accepted", tone: "neutral" },
  to_collection: { label: "To collection", tone: "info" },
  at_collection: { label: "At collection", tone: "info" },
  collected: { label: "Loaded", tone: "primary" },
  in_transit: { label: "To delivery", tone: "primary" },
  at_delivery: { label: "At delivery", tone: "primary" },
  delayed: { label: "Delayed", tone: "danger" },
  pod_pending: { label: "POD outstanding", tone: "warning" },
  delivered: { label: "Delivered", tone: "success" },
  partially_delivered: { label: "Partially delivered", tone: "danger" },
  failed_collection: { label: "Failed collection", tone: "danger" },
  failed_delivery: { label: "Failed delivery", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const LOAD_STATUS: Record<LoadStatus, StatusMeta> = {
  draft: { label: "Draft", tone: "neutral" },
  open: { label: "Open", tone: "info" },
  quoted: { label: "Quoted", tone: "primary" },
  awarded: { label: "Awarded", tone: "success" },
  expired: { label: "Expired", tone: "neutral" },
};

export const LOAD_VISIBILITY: Record<LoadVisibility, StatusMeta> = {
  public: { label: "Public", tone: "neutral" },
  private_group: { label: "Private group", tone: "accent" },
  direct: { label: "Direct booking", tone: "primary" },
};

export const QUOTE_STATUS: Record<QuoteStatus, StatusMeta> = {
  pending: { label: "Pending", tone: "warning" },
  accepted: { label: "Won", tone: "success" },
  declined: { label: "Unsuccessful", tone: "neutral" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
};

export const DRIVER_STATUS: Record<DriverStatus, StatusMeta> = {
  on_job: { label: "On job", tone: "primary" },
  available: { label: "Available", tone: "success" },
  on_break: { label: "On break", tone: "warning" },
  off_duty: { label: "Off duty", tone: "neutral" },
};

export const GPS_STATUS: Record<GpsStatus | "demo", StatusMeta> = {
  live: { label: "Live GPS", tone: "success" },
  stale: { label: "Stale position", tone: "warning" },
  unavailable: { label: "No GPS", tone: "neutral" },
  demo: { label: "Simulated", tone: "accent" },
};

export const VEHICLE_STATUS: Record<VehicleStatus, StatusMeta> = {
  active: { label: "Active", tone: "success" },
  idle: { label: "Idle", tone: "neutral" },
  maintenance: { label: "Maintenance", tone: "warning" },
};

export const STOP_STATUS: Record<StopStatus, StatusMeta> = {
  pending: { label: "Pending", tone: "neutral" },
  arrived: { label: "Arrived", tone: "info" },
  completed: { label: "Completed", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  skipped: { label: "Not delivered", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const POD_STATUS: Record<PodStatus, StatusMeta> = {
  captured: { label: "Captured", tone: "success" },
  awaiting: { label: "Awaiting", tone: "warning" },
  disputed: { label: "Exception", tone: "danger" },
};

export const INVOICE_STATUS: Record<InvoiceStatus, StatusMeta> = {
  ready: { label: "Ready to send", tone: "info" },
  sent: { label: "Sent", tone: "primary" },
  processing: { label: "Payment processing", tone: "accent" },
  paid: { label: "Paid", tone: "success" },
  overdue: { label: "Overdue", tone: "danger" },
  credited: { label: "Credited", tone: "neutral" },
};

export const COMPLIANCE_STATUS: Record<ComplianceStatus, StatusMeta> = {
  valid: { label: "Valid", tone: "success" },
  expiring: { label: "Expiring", tone: "warning" },
  expired: { label: "Expired", tone: "danger" },
  in_review: { label: "In review", tone: "info" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const VERIFICATION_STATUS: Record<VerificationStatus, StatusMeta> = {
  verified: { label: "Verified", tone: "success" },
  pending: { label: "Pending approval", tone: "warning" },
  restricted: { label: "Restricted", tone: "danger" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const ALERT_SEVERITY: Record<AlertSeverity, StatusMeta> = {
  critical: { label: "Critical", tone: "danger" },
  warning: { label: "Warning", tone: "warning" },
  info: { label: "Info", tone: "info" },
};

/** Live jobs are on the road or heading to collection right now (single definition in the domain layer). */
export const LIVE_JOB_STATUSES: JobStatus[] = LIVE_STATUSES;

/** Hex values for places Tailwind classes cannot reach (map markers, charts). Official XDrive colours only. */
export const TONE_HEX: Record<Tone, string> = {
  success: "#1F7A3D", // deepGreen
  warning: "#F59E0B", // warningAmber
  danger: "#C62828", // dangerRed
  info: "#0D9488", // trackingTeal
  primary: "#0E3FA9", // royalBlue
  neutral: "#4B5563", // secondaryText
  accent: "#F5A300", // xdriveGold
};
