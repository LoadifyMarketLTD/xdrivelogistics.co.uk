import { describe, expect, it } from 'vitest';

import {
  COMMERCIAL_PAYMENT_MODEL,
  XDRIVE_STANDARD_PLANS,
  XDRIVE_FREE_ONBOARDING_END,
  resolveMembershipTrialEnd,
  deferMembershipCheckout,
  isStandardMembershipPlan,
} from '../lib/commercialBilling';

describe('XDrive commercial billing contract', () => {
  it('keeps the agreed standard monthly prices in pence', () => {
    expect(XDRIVE_STANDARD_PLANS['owner-driver'].monthlyAmountPence).toBe(2999);
    expect(XDRIVE_STANDARD_PLANS['customer-shipper'].monthlyAmountPence).toBe(2999);
    expect(XDRIVE_STANDARD_PLANS['small-carrier'].monthlyAmountPence).toBe(5999);
    expect(XDRIVE_STANDARD_PLANS.broker.monthlyAmountPence).toBe(7999);
    expect(XDRIVE_STANDARD_PLANS['growing-carrier'].monthlyAmountPence).toBe(12999);
    expect(XDRIVE_STANDARD_PLANS.fleet.monthlyAmountPence).toBe(24999);
  });

  it('applies the common fixed free window to every new or existing standard subscription', () => {
    expect(XDRIVE_FREE_ONBOARDING_END).toBe('2027-03-31T23:00:00.000Z');
    for (const plan of Object.keys(XDRIVE_STANDARD_PLANS)) {
      expect(isStandardMembershipPlan(plan)).toBe(true);
      expect(resolveMembershipTrialEnd(new Date('2027-01-02T12:00:00Z'))?.toISOString()).toBe(XDRIVE_FREE_ONBOARDING_END);
      expect(resolveMembershipTrialEnd(new Date('2027-02-15T12:00:00Z'))?.toISOString()).toBe(XDRIVE_FREE_ONBOARDING_END);
    }
    expect(resolveMembershipTrialEnd(new Date(XDRIVE_FREE_ONBOARDING_END))).toBeNull();
    expect(resolveMembershipTrialEnd(new Date('2027-04-02T00:00:00Z'))).toBeNull();
  });
  it('defers Stripe Checkout safely near the cutoff instead of falling back to paid onboarding', () => {
    const end = new Date(XDRIVE_FREE_ONBOARDING_END);
    expect(deferMembershipCheckout(new Date('2027-03-28T00:00:00Z'),end)).toBe(false);
    expect(deferMembershipCheckout(new Date('2027-03-30T00:00:00Z'),end)).toBe(true);
    expect(deferMembershipCheckout(new Date(XDRIVE_FREE_ONBOARDING_END),null)).toBe(false);
  });

  it('keeps transport money outside XDrive custody and applies no job fee', () => {
    expect(COMMERCIAL_PAYMENT_MODEL.transportChargeModel).toBe('stripe_connect_direct_charge');
    expect(COMMERCIAL_PAYMENT_MODEL.platformCustodiesTransportFunds).toBe(false);
    expect(COMMERCIAL_PAYMENT_MODEL.xdriveJobCommissionPence).toBe(0);
    expect(COMMERCIAL_PAYMENT_MODEL.xdriveBookingFeePence).toBe(0);
  });

  it('rejects enterprise/custom as a standard self-service subscription', () => {
    expect(isStandardMembershipPlan('enterprise')).toBe(false);
    expect(isStandardMembershipPlan('fleet')).toBe(true);
  });
});
