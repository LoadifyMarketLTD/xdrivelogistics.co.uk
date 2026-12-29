import { evidenceSummary } from "@/domain/pod-evidence.ts";
import type { Job, ProofOfDelivery } from "@/domain/types.ts";
import type { DocSection } from "./export-documents.ts";
import { exportDocumentPdf } from "./export.ts";
import { formatStamp } from "./format.ts";

/** Sections of a proof of delivery document. Pure, so tests can render it too. */
export function podSections(job: Job, pod: ProofOfDelivery): DocSection[] {
  const ev = evidenceSummary(pod);
  const stop = job.stops.findIndex((s) => s.id === pod.stopId);
  return [
    { heading: "Booking", rows: [["Job", job.reference], ["Customer", job.customer], ["Carrier", job.carrier]] },
    {
      heading: "Delivery evidence",
      rows: [
        ["Stop", `Drop ${stop} of ${job.stops.length - 1} · ${pod.location.city}, ${pod.location.region}`],
        ["Recipient", pod.recipientName ?? "-"],
        ["Captured", pod.capturedAt ? formatStamp(pod.capturedAt) : "-"],
        ["Signature", ev.signature],
        ["Photos", ev.photos],
        ["Device location", ev.location],
        ["Evidence storage", ev.storage],
        ["Exception", pod.exception === "none" ? "None" : pod.exception],
        ["Notes", pod.note],
      ],
    },
  ];
}

/** Downloadable proof of delivery for one stop, as a real PDF. */
export function downloadPod(job: Job, pod: ProofOfDelivery) {
  return exportDocumentPdf(`POD-${job.reference}-${pod.location.city}.pdf`, `Proof of delivery · ${job.reference}`, podSections(job, pod));
}

/** Printable statement as a real PDF. */
export function downloadDocument(filename: string, title: string, sections: DocSection[]) {
  return exportDocumentPdf(filename, title, sections);
}
