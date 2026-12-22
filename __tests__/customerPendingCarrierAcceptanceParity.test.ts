import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const customerQuotes = fs.readFileSync(path.join(root, 'app/customer/quotes/page.tsx'), 'utf8');
const customerOffers = fs.readFileSync(path.join(root, 'app/api/customer/booking-offers/route.ts'), 'utf8');
const awardRoute = fs.readFileSync(path.join(root, 'app/api/customer/bids/[id]/award/route.ts'), 'utf8');
const carrierOffers = fs.readFileSync(path.join(root, 'app/api/booking-offers/route.ts'), 'utf8');
const carrierInbox = fs.readFileSync(path.join(root, 'app/components/workspace/PendingBookingOffers.tsx'), 'utf8');

describe('customer pending carrier acceptance parity', () => {
  it('projects server-authoritative pending booking offers into Customer Quotes', () => {
    expect(customerOffers).toContain(".from('job_booking_offers')");
    expect(customerOffers).toContain(".in('buyer_company_id', companyIds)");
    expect(customerQuotes).toContain("fetch('/api/customer/booking-offers'");
    expect(customerQuotes).toContain("statusFilter === 'received'");
    expect(customerQuotes).toContain("pendingOffer?.bid_id === bid.id");
    expect(customerQuotes).toContain('Awaiting Carrier Acceptance');
    expect(customerQuotes).toContain('Offer sent - awaiting carrier');
  });

  it('never presents buyer award as an already-formed transport agreement', () => {
    const confirmation = fs.readFileSync(path.join(root, 'app/customer/quotes/BookingConfirmationFullPage.tsx'), 'utf8');
    expect(customerQuotes).toContain('<BookingConfirmationFullPage');
    expect(customerQuotes).toContain('Booking offer sent - awaiting carrier acceptance.');
    expect(confirmation).toContain('A transport agreement is formed only when the carrier accepts this offer.');
    expect(confirmation).toContain('creates a pending carrier acceptance request, not an accepted booking.');
    expect(customerQuotes).not.toContain('Selecting Confirm Award records this acknowledgement');
  });

  it('prevents duplicate award attempts while a carrier response is pending', () => {
    expect(customerQuotes).toContain('const awardLocked=Boolean(pendingOffer)');
    // Both the award and the reject controls disappear while an offer is pending.
    expect(customerQuotes).toMatch(/\{bid\.status==='submitted'&&!awardLocked&&<Button[^\n]*Review &amp; Send Offer/);
    expect(customerQuotes).toMatch(/\{bid\.status==='submitted'&&!awardLocked&&<Button[^\n]*>Reject</);
    expect(awardRoute).toContain(".from('job_booking_offers')");
    expect(awardRoute).toContain(".eq('status', 'pending')");
    expect(awardRoute).toContain('alreadyPending: true');
    expect(awardRoute).toContain("code: 'BOOKING_OFFER_ALREADY_PENDING'");
  });

  it('matches the carrier-side contract used by desktop/mobile-capable driver surfaces', () => {
    expect(carrierOffers).toContain(".from('job_booking_offers')");
    expect(carrierInbox).toContain('Booking offers awaiting your acceptance');
    expect(carrierInbox).toContain('A buyer award is not a confirmed transport booking until you accept');
    expect(carrierInbox).toContain("action:'accept'|'decline'");
  });
});
