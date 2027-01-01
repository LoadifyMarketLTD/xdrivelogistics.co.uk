import fs from 'node:fs';
import path from 'node:path';

const customerOps = fs.readFileSync(path.join(process.cwd(), 'app/customer/CustomerOperationalPages.tsx'), 'utf8');
const customerQuotes = fs.readFileSync(path.join(process.cwd(), 'app/customer/quotes/page.tsx'), 'utf8');
const quoteRegister = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/hercules/quote-register.tsx'), 'utf8');
const customerJobDetail = fs.readFileSync(path.join(process.cwd(), 'app/customer/jobs/[id]/page.tsx'), 'utf8');
const bookingConfirmation = fs.readFileSync(path.join(process.cwd(), 'app/customer/quotes/BookingConfirmationFullPage.tsx'), 'utf8');
const customerQuotesRoute = fs.readFileSync(path.join(process.cwd(), 'app/customer/quotes/page.tsx'), 'utf8');
const awardRoute = fs.readFileSync(path.join(process.cwd(), 'app/api/customer/bids/[id]/award/route.ts'), 'utf8');
const bidderMessageRoute = fs.readFileSync(path.join(process.cwd(), 'app/api/customer/bids/[id]/message/route.ts'), 'utf8');
const notificationArchitecture = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/071_notification_architecture.sql'), 'utf8');
const notificationBridge = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/20260725161000_notification_events_to_notifications_bridge.sql'), 'utf8');
const notificationProcessor = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/notify-operational-event/index.ts'), 'utf8');
const memberProfile = fs.readFileSync(path.join(process.cwd(), 'app/api/member-profile/[companyId]/route.ts'), 'utf8');
const workspaceData = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/useCompanyWorkspaceData.ts'), 'utf8');

describe('CX-close Customer quote award and tracking parity', () => {
  it('routes Customer Quotes through the review-before-award surface', () => {
    expect(customerQuotesRoute).toContain('export default function CustomerQuotesPage');
    expect(customerQuotes).toContain('<HerculesQuoteRegister role="customer" rows={quoteRows}');
    expect(quoteRegister).toContain("header:poster?'Carrier':'Posted by / member'");
    expect(quoteRegister).toContain("header:poster?'Quote':'My quote'");
    expect(quoteRegister).toContain("header:'Submitted'");
    expect(quoteRegister).toContain("header:'Status'");
    expect(customerQuotes).toContain('label="Quote Notes"');
    expect(customerQuotes).toContain('<MemberIdentityLink');
    expect(customerJobDetail).toContain('Lowest visible price');
    expect(customerJobDetail).toContain('vs lowest visible quote');
    expect(customerQuotes).toContain("/customer/jobs/" );
    expect(customerQuotes).toContain('Review &amp; Send Offer');
    expect(bookingConfirmation).toContain('aria-label="Confirm booking offer"');
    expect(bookingConfirmation).toContain('detailsAccepted && paymentAccepted && availabilityAcknowledged && !working');
    expect(bookingConfirmation).toContain('onClick={onConfirm} disabled={!ready}');
    expect(customerQuotes).toContain('setCandidate(participant)');
    expect(customerQuotes).toContain('onConfirm={()=>void award(candidate.bid.id)}');
    expect(customerQuotes).toContain("onClick={()=>void reject(bid.id)}");
  });

  it('keeps customer awards on the atomic role-checked backend contract', () => {
    expect(customerQuotes).toContain("fetch(`/api/customer/bids/${id}/award`");
    expect(awardRoute).toContain("getFeatureFlag(supabaseAdmin, 'bid_acceptance_workflow')");
    expect(awardRoute).toContain(".in('role_in_company', ['owner', 'admin', 'dispatcher'])");
    expect(awardRoute).toContain("'award_job_bid_pending_atomic'");
    expect(awardRoute).not.toContain(".from('jobs').update(");
  });

  it('starts quote messaging only from a verified bidder relationship', () => {
    expect(customerQuotes).toContain('MessageParticipantDialog');
    expect(customerQuotes).toContain("fetch(`/api/customer/bids/${messageCandidate.bid.id}/message`");
    expect(customerQuotes).toContain('Message</Button>');
    expect(bidderMessageRoute).toContain(".select('id, job_id, bidder_user_id, company_id, status')");
    expect(bidderMessageRoute).toContain(".in('role_in_company', ['owner', 'admin', 'dispatcher'])");
    expect(bidderMessageRoute).toContain("const recipientUserId = typeof bid.bidder_user_id === 'string' ? bid.bidder_user_id : ''");
    expect(bidderMessageRoute).not.toContain('payload.recipient');
    expect(bidderMessageRoute).not.toContain('payload.conversation');
  });

  it('keeps cross-company bidder threads reply-symmetric under existing RLS', () => {
    expect(bidderMessageRoute).toContain(".is('company_id', null)");
    expect(bidderMessageRoute).toContain('company_id: null');
    expect(bidderMessageRoute).toContain('Access remains participant-scoped');
  });

  it('preserves a recipient-scoped won-load event, inbox bridge and email handler', () => {
    expect(notificationArchitecture).toContain("'bid_accepted'");
    expect(notificationArchitecture).toContain('NEW.bidder_user_id');
    expect(notificationBridge).toContain("WHEN 'bid_accepted'         THEN 'Your bid was accepted'");
    expect(notificationBridge).toContain('NEW.recipient_user_id');
    expect(notificationBridge).toContain('user_id = auth.uid()');
    expect(notificationProcessor).toContain('async function handleBidAccepted');
    const accepted = notificationProcessor.split('async function handleBidAccepted')[1].split('async function handlePodUploaded')[0];
    expect(accepted).toContain('Booking Confirmation - Ref:');
    expect(accepted).toContain('event.payload.bidder_user_id');
    expect(accepted).toContain('userEmailEnabled(userId, event.event_type)');
    expect(accepted).toContain('notificationIdempotencyKey(event.id, userId)');
  });

  it('keeps POD broadcast out of personal inbox while delivering company-operator email', () => {
    expect(notificationArchitecture).toContain("'pod_uploaded'");
    expect(notificationArchitecture).toContain('NULL, -- broadcast to company admins');
    expect(notificationBridge).toContain('IF NEW.recipient_user_id IS NULL THEN');
    expect(notificationBridge).toContain('RETURN NEW;');
    expect(notificationProcessor).toContain('async function handlePodUploaded');
    expect(notificationProcessor).toContain('emailCompanyOperators(');
    const pod = notificationProcessor.split('async function handlePodUploaded')[1].split('async function')[0];
    expect(pod).toContain('POD - ');
    expect(pod).toContain('emailCompanyOperators(');
    expect(pod).toContain('bundle.attachments');
    expect(notificationProcessor).toContain(".in('role_in_company', ['owner', 'admin', 'dispatcher'])");
  });

  it('does not fabricate member feedback, reputation, bidder ETA or distance', () => {
    expect(memberProfile).toContain(".from('reviews')");
    expect(memberProfile).toContain('const feedbackItems = reviews.slice(0, 20).map');
    expect(workspaceData).toContain('export type WorkspaceBid = {');
    expect(workspaceData).not.toContain('bidder_eta');
    expect(workspaceData).not.toContain('bidder_distance');
    expect(customerQuotes).not.toContain('Estimated arrival');
    expect(customerQuotes).not.toContain('miles from pickup');
  });

  it('keeps customer tracking states visible without changing lifecycle authority', () => {
    expect(customerOps).toContain("'upcoming' | 'live' | 'delayed' | 'delivered' | 'photo_evidence'");
    expect(customerOps).toContain('Track awarded transport from collection through live movement and delivery.');
  });
});
