import type { PaymentTermDays, VehicleType } from "./types.ts";

/**
 * Register of business values XDrive has NOT confirmed. Every value used by
 * domain logic that would be a commercial, tax, legal or operational policy
 * lives here, with `confirmed: false` until XDrive's owner signs it off.
 * Nothing here is a rule: it is a configurable default with a stated owner.
 */
export type Assumption<T> = {
  id: string;
  label: string;
  value: T;
  confirmed: boolean;
  /** Who must confirm it (business owner, not engineering). */
  owner: string;
  note: string;
  /** Where the value comes from: an exact XDrive main source, or an R2 engineering decision. */
  basis: "unconfirmed" | "verified_main" | "r2_decision";
};

const unconfirmed = <T,>(id: string, label: string, value: T, owner: string, note: string): Assumption<T> => ({
  id,
  label,
  value,
  confirmed: false,
  owner,
  note,
  basis: "unconfirmed",
});

/** Value read in XDrive main at the audited SHA; the note names the source file. */
const verified = <T,>(id: string, label: string, value: T, owner: string, note: string): Assumption<T> => ({
  id,
  label,
  value,
  confirmed: true,
  owner,
  note,
  basis: "verified_main",
});

/**
 * R2 engineering decision where main is silent or contradictory, taken from
 * standard UK freight-exchange practice. Applied, but stays unconfirmed until
 * the XDrive owner signs it off; the note states the reasoning.
 */
const decided = <T,>(id: string, label: string, value: T, owner: string, note: string): Assumption<T> => ({
  id,
  label,
  value,
  confirmed: false,
  owner,
  note,
  basis: "r2_decision",
});

/** Payment term options offered on a booking (days; 0 = pay now). */
export type PaymentTerm = PaymentTermDays;

/** A tax code: rate in basis points so tax maths stays in integers. */
export type TaxCode = { code: string; label: string; rateBp: number };

export const ASSUMPTIONS = {
  taxCodes: verified<TaxCode[]>(
    "tax_codes",
    "VAT treatments",
    [
      { code: "standard", label: "Standard rate", rateBp: 2000 },
      { code: "reduced", label: "Reduced rate", rateBp: 500 },
      { code: "zero_rated", label: "Zero-rated", rateBp: 0 },
      // Customer self-accounts for VAT: no VAT is charged on the invoice total.
      { code: "reverse_charge", label: "Reverse charge", rateBp: 0 },
      { code: "not_registered", label: "Not VAT registered", rateBp: 0 },
    ],
    "XDrive finance",
    "XDrive main lib/invoiceVat.ts: five treatments, rates 20/5/0. Reverse charge total equals net; R1 records its VAT line as 0.",
  ),
  defaultTaxCode: unconfirmed("default_tax_code", "Default VAT treatment for new invoices", "standard", "XDrive finance", "Per-issuer VAT registration decides this in production (tenant data)."),
  paymentTermOptions: verified<PaymentTerm[]>("payment_term_options", "Payment terms offered on a booking (days, 0 = pay now)", [0, 7, 14, 30], "XDrive finance", "XDrive main payment terms: Pay now, 7, 14 or 30 days."),
  paymentTermsDays: verified<PaymentTerm>("payment_terms_days", "Default payment terms (days)", 14, "XDrive finance", "XDrive main default is 14 days."),
  paymentExtensionDays: verified("payment_extension_days", "One-off due date extension (days)", 15, "XDrive finance", "XDrive main allows one +15 day extension."),
  partialDeliveryInvoicing: decided<"agreed_price_buyer_approval">(
    "partial_delivery_invoicing",
    "Invoicing a partially delivered job",
    "agreed_price_buyer_approval",
    "XDrive commercial",
    "Main has no rule. Exchange practice: the carrier invoices the agreed price, flagged partial; the buyer must approve before payment and can dispute. No proration is invented.",
  ),
  buyerRiskNewLimits: verified("buyer_risk_new_limits", "Limits for a new (restricted) buyer", { activeCommitments: 3, exposurePence: 250_000 }, "XDrive risk", "XDrive main migration 20260926181245 and test transportBuyerRiskControls: 3 active commitments, £2,500."),
  buyerRiskReasonMin: verified("buyer_risk_reason_min", "Minimum length of a risk review reason", 5, "XDrive risk", "XDrive main: audited reason of at least 5 characters."),
  collectionPhotoMin: decided("collection_photo_min", "Photos required before Loaded", 1, "XDrive operations", "Main code allows 0; the trading terms require a photo. The stricter evidence rule is applied."),
  deliveryRule: decided<"strict">("delivery_rule", "Delivery outcome rule", "strict", "XDrive operations", "Main deliveryRouteGuard strict mode (v3): delivered only when every drop is completed. Skipped drops never count."),
  payByBankRoute: decided<"stripe_checkout_dashboard">("pay_by_bank_route", "How Pay by Bank is offered", "stripe_checkout_dashboard", "XDrive finance", "Main checkout sets no payment_method_types, so Stripe dashboard settings decide. Enable Pay by Bank there; no code path is needed."),
  maxGrossWeightKg: unconfirmed("max_gross_weight_kg", "Maximum load weight accepted on a posting (kg)", 44_000, "XDrive operations", "Upper bound for the posting form only; not a legal vehicle limit."),
  payloadKg: unconfirmed<Record<VehicleType, number>>(
    "payload_kg",
    "Typical payload by vehicle category (kg)",
    { "Small van": 600, "SWB van": 1000, "LWB van": 1300, Luton: 1100, "7.5t rigid": 2800, "18t rigid": 9000, Artic: 26000 },
    "XDrive operations",
    "Indicative values used for matching and form warnings. Real payload is per vehicle.",
  ),
  slotMinutes: unconfirmed("slot_minutes", "Booking time slot (minutes)", 15, "XDrive operations", "Stops are scheduled on this boundary."),
  dailyDrivingLimitHours: unconfirmed("daily_driving_limit_hours", "Daily driving limit shown to drivers (hours)", 9, "XDrive compliance", "Displayed as a reference only; no hours rule is enforced. GB/EU rules have extensions and breaks not modelled."),
  documentValidityDays: unconfirmed<number | null>("document_validity_days", "Expiry set on a resubmitted document", null, "XDrive compliance", "No default expiry is invented: the reviewer or the document itself must supply it."),
  quoteRange: unconfirmed("quote_range_pence", "Allowed quote amount (pence)", { min: 2_000, max: 5_000_000 }, "XDrive commercial", "Sanity bounds on quote entry."),
  brokerPricing: unconfirmed<"manual">("broker_pricing", "How a broker's customer price is set", "manual", "XDrive commercial", "No margin is derived. The broker enters the customer charge; until then it is unset."),
  podMinPhotos: verified("pod_min_photos", "Minimum photos per proof of delivery", 1, "XDrive operations", "XDrive main POD completion: 1 to 10 photos."),
  podMaxPhotos: verified("pod_max_photos", "Maximum photos per proof of delivery", 10, "XDrive operations", "XDrive main POD completion: 1 to 10 photos."),
  podPhotoMaxBytes: unconfirmed("pod_photo_max_bytes", "Maximum size per POD photo (bytes)", 10 * 1024 * 1024, "XDrive engineering", "Storage limit to be set by the Supabase Storage bucket policy."),
  podRequiresSignature: verified("pod_requires_signature", "A drawn signature is required to capture POD", true, "XDrive operations", "XDrive main POD completion requires a drawn signature."),
  loadAlertLimits: verified("load_alert_limits", "Load alert ranges and defaults", { radiusMiles: "5-300, default 30", locationAgeMinutes: "15-360, default 120", minimumBudgetGbpMax: 1_000_000, futureWindowHours: 48 }, "XDrive operations", "XDrive main migration 20260829193038 and app/api/driver/load-alert-preferences/route.ts. Enforced in domain/load-alerts.ts."),
  referenceFormats: unconfirmed("reference_formats", "Reference formats", { job: "XD-J#####", load: "XD-L#####", invoice: "INV-####" }, "XDrive operations", "Allocated client-side here; production allocates server-side (ReferenceAllocator)."),
} as const;

export type AssumptionId = keyof typeof ASSUMPTIONS;

export function taxCode(code: string): TaxCode | undefined {
  return ASSUMPTIONS.taxCodes.value.find((t) => t.code === code);
}

/** VAT in pence, rounded half-up per invoice (rounding rule itself unconfirmed). */
export function vatFor(netPence: number, code: string): number {
  const t = taxCode(code);
  if (!t) throw new Error(`Unknown tax code ${code}`);
  if (!Number.isInteger(netPence)) throw new Error("Net amount must be whole pence");
  return Math.round((netPence * t.rateBp) / 10_000);
}

export const SLOT_MS = ASSUMPTIONS.slotMinutes.value * 60_000;
export const roundToSlot = (ms: number) => Math.round(ms / SLOT_MS) * SLOT_MS;

/** Display label for where a business value comes from. */
export const BASIS_META: Record<Assumption<unknown>["basis"], { label: string; tone: "success" | "accent" | "warning" }> = {
  verified_main: { label: "Verified in XDrive main", tone: "success" },
  r2_decision: { label: "R2 decision, not XDrive authority", tone: "accent" },
  unconfirmed: { label: "Unconfirmed", tone: "warning" },
};
