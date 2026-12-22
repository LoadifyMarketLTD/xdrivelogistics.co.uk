import { COMPANY_CONFIG } from "../../../../../../../config/company";
import { INVOICE_VAT_TREATMENTS, expectedVatRateForTreatment } from "../../../../../../../../lib/invoiceVat";

/**
 * Coverage register for the XDrive workspaces, scored against gates G01–G08.
 * A PASS needs recorded evidence. Anything not exercised stays NOT TESTED:
 * type checks and unit tests never count as a security or end-to-end result.
 */
export type GateResult = "PASS" | "FAIL" | "NOT TESTED" | "BLOCKED";
export type AreaStatus = "VERIFIED" | "IMPLEMENTED" | "BLOCKED";
type GateId = "G01" | "G02" | "G03" | "G04" | "G05" | "G06" | "G07" | "G08";

export const GATES: Array<{ id: GateId; name: string; test: string }> = [
  { id: "G01", name: "Functional", test: "Primary actions work against live services" },
  { id: "G02", name: "Visual", test: "Compared with Hercules Original at desktop and mobile" },
  { id: "G03", name: "UX", test: "Clear states, labels, reasons and next actions" },
  { id: "G04", name: "Data integrity", test: "Figures come from recorded data, unit tested" },
  { id: "G05", name: "Security and permissions", test: "Server-side authorisation and RLS, exercised with real roles" },
  { id: "G06", name: "End-to-end", test: "Real flow across UI, backend and database" },
  { id: "G07", name: "Regression", test: "Covered by the automated suite, passing" },
  { id: "G08", name: "Evidence and checkpoint", test: "Evidence recorded for the released version" },
];

type Row = { area: string; status: AreaStatus; gates: Partial<Record<GateId, GateResult>>; evidence: string };
const tested: Partial<Record<GateId, GateResult>> = { G04: "PASS", G07: "PASS" };

export const COVERAGE: Row[] = [
  { area: "Command centre", status: "IMPLEMENTED", gates: tested, evidence: "Figures use company jobs, invoices, vehicles and agreements. On-time drops, drivers on duty and 14-day deliveries are unavailable because no verified source exists." },
  { area: "Live map", status: "IMPLEMENTED", gates: tested, evidence: "Recorded GPS only, flagged stale after 20 minutes. Route lines are not drawn because jobs hold no route coordinates." },
  { area: "Finance", status: "IMPLEMENTED", gates: tested, evidence: "Balances and ageing come from recorded invoices. Mixed currencies are never combined. VAT return position is unavailable." },
  { area: "Settings", status: "IMPLEMENTED", gates: {}, evidence: "Profile, notifications, permissions and private groups read live records. SMS is not offered because XDrive does not send it." },
  { area: "Integrations", status: "IMPLEMENTED", gates: {}, evidence: "Status is reported by the server. Email, maps, Companies House and telematics have no connection test." },
  { area: "Marketplace, quotes and won work", status: "IMPLEMENTED", gates: tested, evidence: "Quote, withdraw and archive use existing authorised services." },
  { area: "Jobs, diary and tracking", status: "IMPLEMENTED", gates: tested, evidence: "Booking stages are derived from recorded status." },
  { area: "Fleet, availability and compliance", status: "IMPLEMENTED", gates: tested, evidence: "Drivers, vehicles and documents are read from company records." },
  { area: "Proof of delivery", status: "IMPLEMENTED", gates: tested, evidence: "Evidence states come from stored POD records." },
  { area: "Messenger and alerts", status: "IMPLEMENTED", gates: tested, evidence: "Conversations and operational alerts are stored in XDrive." },
];

export type BusinessValue = { id: string; label: string; value: string; owner: string; note: string };

/** Read from the code that enforces each value, so this list cannot drift from it. */
export const BUSINESS_VALUES: BusinessValue[] = [
  {
    id: "vat",
    label: "VAT treatments",
    value: INVOICE_VAT_TREATMENTS.map((t) => {
      const rate = expectedVatRateForTreatment(t);
      return `${t.replaceAll("_", " ")}${rate === null ? "" : ` ${rate}%`}`;
    }).join(", "),
    owner: "XDrive finance",
    note: "Reverse charge uses the rate recorded on the invoice.",
  },
  { id: "terms", label: "Payment terms", value: COMPANY_CONFIG.payment.terms.join(", "), owner: "XDrive finance", note: `The default is ${COMPANY_CONFIG.payment.defaultTerm}.` },
  { id: "extension", label: "Due date extension", value: `${COMPANY_CONFIG.payment.specialExtensionDays} days`, owner: "XDrive finance", note: "The only extension length accepted on an invoice." },
];
