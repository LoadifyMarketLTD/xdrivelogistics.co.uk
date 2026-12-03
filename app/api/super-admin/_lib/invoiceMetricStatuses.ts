/** Hosted invoice_status enum values verified against the canonical invoice display contract.
 * A draft or void record is not an issued receivable. Keep the legacy unpaid-ledger
 * count separate from the exact issued-outstanding count.
 */
export const ISSUED_OUTSTANDING_INVOICE_STATUSES = ['sent', 'overdue', 'Submitted', 'Approved', 'Disputed'];
export const OUTSTANDING_INVOICE_PAYMENT_STATUSES = ['unpaid', 'partially_paid', 'overdue', 'disputed'];

export function isIssuedOutstandingInvoice(status: unknown, paymentStatus: unknown): boolean {
  return typeof status === 'string' && ISSUED_OUTSTANDING_INVOICE_STATUSES.includes(status)
    && typeof paymentStatus === 'string' && OUTSTANDING_INVOICE_PAYMENT_STATUSES.includes(paymentStatus);
}
