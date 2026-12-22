import type { DocumentIssuer } from "@/domain/issuer.ts";

/**
 * Configuration for the single demonstration tenant this lab runs as. Not a
 * platform-wide value: a production adapter loads the issuing company's own
 * record (from XDrive's system of record) per document.
 *
 * Company number and jurisdiction carried over from the V5 reference footer.
 * No VAT registration number has been supplied, so none is printed.
 */
export const DEMO_TENANT_ISSUER: DocumentIssuer = {
  legalName: "XDrive Logistics Ltd",
  companyNumber: "13171804",
  vatNumber: null,
  registeredIn: "England and Wales",
};
