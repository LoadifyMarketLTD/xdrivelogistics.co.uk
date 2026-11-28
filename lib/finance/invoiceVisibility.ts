export const isCustomerVisibleInvoice = (invoice: Record<string, unknown>) => {
  const status = String(invoice.status ?? '').toLowerCase();
  const paymentStatus = String(invoice.payment_status ?? '').toLowerCase();
  const deliveryState = String(invoice.delivery_state ?? '').toLowerCase();
  const amount = Number(invoice.amount ?? 0);
  const netAmount = Number(invoice.net_amount ?? 0);
  const clientName = typeof invoice.client_name === 'string' ? invoice.client_name.trim() : '';

  if (['pending', 'draft', 'cancelled'].includes(status)) return false;
  if (!(amount > 0) || !(netAmount > 0) || !clientName) return false;

  return deliveryState === 'sent' || status === 'paid' || paymentStatus === 'paid';
};
