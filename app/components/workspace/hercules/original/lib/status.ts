export type Tone = "success" | "warning" | "danger" | "info" | "primary" | "neutral" | "accent";
export type DriverStatus = "on_job" | "available" | "on_break" | "off_duty" | "unknown";
type StatusMeta = { label: string; tone: Tone };
export const DRIVER_STATUS: Record<DriverStatus, StatusMeta> = {
  on_job: { label: "On job", tone: "primary" },
  available: { label: "Available", tone: "success" },
  on_break: { label: "On break", tone: "warning" },
  off_duty: { label: "Off duty", tone: "neutral" },
  unknown: { label: "Not recorded", tone: "neutral" },
};