/**
 * Legal identity printed on generated documents. It belongs to the tenant
 * that issues the document, never to the platform: each company supplies its
 * own. Missing values are left off the document, never invented.
 */
export type DocumentIssuer = {
  legalName: string;
  /** Companies House number, or null when not supplied. */
  companyNumber: string | null;
  /** VAT registration number, or null when not supplied. */
  vatNumber: string | null;
  /** Registration jurisdiction, e.g. "England and Wales", or null. */
  registeredIn: string | null;
};

/** One-line footer from only the fields the issuer actually supplied. */
export function issuerFooter(issuer: DocumentIssuer): string {
  return [
    issuer.legalName,
    issuer.companyNumber ? `Company No. ${issuer.companyNumber}` : null,
    issuer.vatNumber ? `VAT No. ${issuer.vatNumber}` : null,
    issuer.registeredIn ? `Registered in ${issuer.registeredIn}` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" · ");
}
