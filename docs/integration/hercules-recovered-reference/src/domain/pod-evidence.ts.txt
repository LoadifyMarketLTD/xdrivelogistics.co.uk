import type { PodLocation, ProofOfDelivery } from "./types.ts";

/** Plain-language evidence summary. Never claims storage or verification that did not happen. */
export function evidenceSummary(pod: ProofOfDelivery) {
  const generated = pod.source === "demo_generated";
  const photos = pod.photos.length;
  return {
    signature: pod.signature ? (generated ? "Generated (no image)" : "Captured") : "None",
    photos: photos ? `${photos}${generated ? " generated (no image)" : " captured"}` : "None",
    location: locationText(pod.geo),
    storage: generated ? "Generated demonstration record" : pod.signature || photos ? (pod.signature?.persisted ? "Stored" : "This browser session only (not stored)") : "No files",
  };
}

export function locationText(geo: PodLocation): string {
  switch (geo.status) {
    case "captured":
      return `${geo.fix.lat.toFixed(5)}, ${geo.fix.lng.toFixed(5)} (±${geo.fix.accuracyM} m)`;
    case "denied":
      return "Permission denied";
    case "unavailable":
      return "Unavailable on device";
    case "demo_generated":
      return "Generated (no device fix)";
    default:
      return "Not recorded";
  }
}
