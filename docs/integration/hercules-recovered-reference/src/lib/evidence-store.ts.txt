import type { EvidenceItem } from "@/domain/types.ts";
import type { EvidenceStore } from "@/domain/ports.ts";

export type { EvidenceStore } from "@/domain/ports.ts";

/**
 * Session-only adapter for the EvidenceStore port: object URLs in browser
 * memory, lost on reload, and honest about it via `persisted: false`.
 * Production replaces it with a Supabase Storage adapter.
 */
export const sessionEvidenceStore: EvidenceStore = {
  put: (kind, file, capturedAt) =>
    Promise.resolve<EvidenceItem>({ kind, ref: URL.createObjectURL(file), mimeType: file.type || "application/octet-stream", bytes: file.size, capturedAt, persisted: false }),
  url: (item) => item.ref,
};
