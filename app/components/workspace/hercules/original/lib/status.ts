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
export type GpsStatus = "live" | "stale" | "unavailable";
export const GPS_STATUS: Record<GpsStatus, StatusMeta> = {
  live: { label: "Live GPS", tone: "success" },
  stale: { label: "Stale position", tone: "warning" },
  unavailable: { label: "No GPS", tone: "neutral" },
};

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
