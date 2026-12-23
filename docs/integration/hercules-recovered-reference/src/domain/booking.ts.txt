import { ASSUMPTIONS } from "./assumptions.ts";
import { ROLES, type Actor } from "./roles.ts";
import type { Job, JobEvent, JobEventKind, Load, Quote, Stop } from "./types.ts";

export { SLOT_MS as QUARTER_HOUR, roundToSlot as roundToQuarter } from "./assumptions.ts";

/** Who performed a recorded action, in the shape job history stores. */
export type EventActor = { id: string; name: string };

export const SYSTEM_ACTOR: EventActor = { id: "system", name: "System" };

/** Display identity of a persona: the driver's name for drivers, else the company. */
export const eventActor = (actor: Actor, driverName?: string): EventActor => ({
  id: actor.id,
  name: actor.role === "company_driver" ? (driverName ?? "Driver") : actor.name || actor.party || ROLES[actor.role].label,
});

export function makeEvent(
  at: string,
  kind: JobEventKind,
  label: string,
  detail: string,
  by: EventActor,
  source: JobEvent["source"] = "recorded",
  stopId?: string,
): JobEvent {
  return { at, kind, label, detail, by: by.name, actorId: by.id, source, ...(stopId ? { stopId } : {}) };
}

/**
 * Creates the booking for an awarded quote. Shared by the demo generator and
 * the award command so the two cannot drift apart.
 *
 * Pricing: the carrier price is the accepted quote. A direct booking charges
 * the shipper the same amount. A brokered booking has no customer charge
 * until the broker enters one: XDrive has not confirmed any margin rule.
 */
export function bookingFromLoad({
  load,
  quote,
  reference,
  at,
  brokered,
  by,
  source = "recorded",
}: {
  load: Load;
  quote: Quote;
  reference: string;
  at: string;
  brokered: boolean;
  by: EventActor;
  source?: JobEvent["source"];
}): Job {
  const stops: Stop[] = load.stops.map((s) => ({ ...s, id: `${s.id}_job`, status: "pending", outcomeAt: null, outcomeReason: null }));
  return {
    id: `job_${load.id}`,
    reference,
    loadId: load.id,
    customer: load.customer,
    bookedBy: load.postedBy,
    carrier: quote.carrier,
    driverId: null,
    vehicleId: null,
    origin: load.origin,
    destination: load.destination,
    stops,
    collectionAt: load.collectionAt,
    deliveryAt: load.deliveryAt,
    etaAt: load.deliveryAt,
    status: "offer_pending",
    valuePence: quote.amountPence,
    chargePence: brokered ? null : quote.amountPence,
    chargeSource: brokered ? null : "direct",
    distanceMiles: load.distanceMiles,
    progress: 0,
    vehicleType: load.vehicleType,
    paymentTermsDays: load.paymentTermsDays ?? ASSUMPTIONS.paymentTermsDays.value,
    collectionPhotos: [],
    events: [
      makeEvent(at, "quote_accepted", "Quote accepted", `${quote.carrier} at ${(quote.amountPence / 100).toFixed(2)} GBP`, by, source),
      makeEvent(at, "awarded", "Awarded", `${load.reference} awarded to ${quote.carrier}`, by, source),
      makeEvent(at, "booking_created", "Booking offer sent", `Awaiting acceptance by ${quote.carrier}`, SYSTEM_ACTOR, source),
    ],
  };
}
