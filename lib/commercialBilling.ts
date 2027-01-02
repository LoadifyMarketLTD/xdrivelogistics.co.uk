// Owner-approved common launch promotion, 31 March inclusive in Europe/London.
export const XDRIVE_FREE_ONBOARDING_END = '2027-03-31T23:00:00.000Z' as const;
export const XDRIVE_FREE_ONBOARDING_LABEL = 'Free through 31 March 2027' as const;
export function resolveMembershipTrialEnd(now: Date): Date | null {
  const end = new Date(XDRIVE_FREE_ONBOARDING_END);
  return now < end ? end : null;
}
export function deferMembershipCheckout(now: Date, trialEnd: Date | null) {
  // Stripe Checkout requires a trial end at least 48 hours in the future.
  // Leave a short transport/request buffer; never substitute a paying session.
  return trialEnd !== null && trialEnd.getTime() - now.getTime() < 48 * 60 * 60 * 1000 + 60 * 1000;
}

export type StandardMembershipPlanId =
  | 'owner-driver'
  | 'customer-shipper'
  | 'small-carrier'
  | 'broker'
  | 'growing-carrier'
  | 'fleet';

export const XDRIVE_STANDARD_PLANS: Record<StandardMembershipPlanId, {
  label: string;
  monthlyAmountPence: number;
  stripePriceEnv: string;
}> = {
  'owner-driver': { label: 'Owner Driver', monthlyAmountPence: 2999, stripePriceEnv: 'STRIPE_PRICE_OWNER_DRIVER' },
  'customer-shipper': { label: 'Customer / Shipper', monthlyAmountPence: 2999, stripePriceEnv: 'STRIPE_PRICE_CUSTOMER_SHIPPER' },
  'small-carrier': { label: 'Small Carrier', monthlyAmountPence: 5999, stripePriceEnv: 'STRIPE_PRICE_SMALL_CARRIER' },
  broker: { label: 'Broker', monthlyAmountPence: 7999, stripePriceEnv: 'STRIPE_PRICE_BROKER' },
  'growing-carrier': { label: 'Growing Carrier', monthlyAmountPence: 12999, stripePriceEnv: 'STRIPE_PRICE_GROWING_CARRIER' },
  fleet: { label: 'Fleet', monthlyAmountPence: 24999, stripePriceEnv: 'STRIPE_PRICE_FLEET' },
};

export const isStandardMembershipPlan = (value: unknown): value is StandardMembershipPlanId =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(XDRIVE_STANDARD_PLANS, value);

export const getStripePriceId = (planId: StandardMembershipPlanId) => {
  const envName = XDRIVE_STANDARD_PLANS[planId].stripePriceEnv;
  const value = process.env[envName]?.trim();
  if (!value) throw new Error(`${envName} is not configured.`);
  return value;
};

export const COMMERCIAL_PAYMENT_MODEL = Object.freeze({
  membershipRevenueRecipient: 'xdrive',
  transportChargeModel: 'stripe_connect_direct_charge',
  xdriveJobCommissionPence: 0,
  xdriveBookingFeePence: 0,
  platformCustodiesTransportFunds: false,
});
