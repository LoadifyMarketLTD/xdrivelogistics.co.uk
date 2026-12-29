import type { ConversationKind, OpsData } from "@/domain/types.ts";
import { conversationIdFor } from "@/domain/ops-store.ts";

export type ConversationContext = { kind: ConversationKind; refId: string; subject: string; participants: string[] };

/**
 * Who belongs in a record's conversation, so "Message" buttons always open
 * the right thread with its operational context.
 */
export function conversationContext(kind: ConversationKind, refId: string, all: OpsData, me: string): ConversationContext | null {
  if (kind === "booking") {
    const job = all.jobs.find((j) => j.id === refId);
    if (!job) return null;
    const driver = all.drivers.find((d) => d.id === job.driverId)?.name;
    return { kind, refId, subject: `Booking ${job.reference}`, participants: [...new Set([me, job.carrier, job.bookedBy, ...(driver ? [driver] : [])])] };
  }
  if (kind === "load") {
    const load = all.loads.find((l) => l.id === refId);
    if (!load) return null;
    return { kind, refId, subject: `Question about ${load.reference}`, participants: [...new Set([me, load.postedBy])] };
  }
  if (kind === "quote") {
    const quote = all.quotes.find((q) => q.id === refId);
    const load = quote && all.loads.find((l) => l.id === quote.loadId);
    if (!quote || !load) return null;
    return { kind, refId, subject: `Quote on ${load.reference}`, participants: [...new Set([me, quote.carrier, load.postedBy])] };
  }
  return null;
}

/** Existing thread for a record, matching generated and newly opened ids. */
export function findConversation(all: OpsData, kind: ConversationKind, refId: string) {
  return all.conversations.find((c) => c.kind === kind && c.refId === refId) ?? all.conversations.find((c) => c.id === conversationIdFor(kind, refId));
}
