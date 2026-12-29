import { TERMINAL_JOB_STATUSES } from "@/domain/lifecycle.ts";
import type {
  Company,
  Driver,
  Invoice,
  Job,
  Load,
  OpsData,
  ProofOfDelivery,
  Quote,
  Vehicle,
} from "@/domain/types.ts";

const byId = <T extends { id: string }>(items: T[]) => new Map(items.map((i) => [i.id, i]));

function groupBy<T>(items: T[], key: (item: T) => string | null) {
  const m = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    if (k === null) continue;
    const list = m.get(k);
    if (list) list.push(item);
    else m.set(k, [item]);
  }
  return m;
}

/**
 * Fast lookups over the tenant-scoped dataset only. Records outside the
 * persona's scope are never reachable through these maps.
 */
export function buildIndexes(data: OpsData, me: string) {
  return {
    driverById: byId<Driver>(data.drivers),
    vehicleById: byId<Vehicle>(data.vehicles),
    companyByName: new Map<string, Company>(data.companies.map((c) => [c.name, c])),
    loadById: byId<Load>(data.loads),
    jobById: byId<Job>(data.jobs),
    invoiceById: byId<Invoice>(data.invoices),
    podsByJobId: groupBy<ProofOfDelivery>(data.pods, (p) => p.jobId),
    invoicesByJobId: groupBy<Invoice>(data.invoices, (i) => i.jobId),
    jobByLoadId: new Map<string, Job>(data.jobs.filter((j) => j.loadId).map((j) => [j.loadId ?? "", j])),
    /** Quotes visible to this persona, by load. */
    quotesByLoadId: groupBy<Quote>(data.quotes, (q) => q.loadId),
    openAlerts: data.alerts.filter((a) => !a.acknowledged),
    docsExpiring: data.documents.filter((d) => d.status === "expiring" || d.status === "expired"),
    unreadConversations: data.conversations.filter((c) => c.unreadBy.includes(me)),
    awaitingDriver: data.jobs.filter((j) => j.status === "awaiting_driver"),
    activeJobs: data.jobs.filter((j) => !TERMINAL_JOB_STATUSES.includes(j.status)),
  };
}

export type OpsIndexes = ReturnType<typeof buildIndexes>;
