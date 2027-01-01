'use client';
import HerculesQuoteRegister, {QuoteDetailGrid, QuoteInfo, type QuoteRegisterRow} from '../../components/workspace/hercules/quote-register';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import * as Dialog from '@radix-ui/react-dialog';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabaseClient';
import { bookingPaymentObligationRequestBody } from '../../../lib/legal/paymentObligationClient';
import { canonicalQuoteStage, quoteStageLabel } from '../../../lib/quotes/canonicalQuote';
import BookingConfirmationFullPage from './BookingConfirmationFullPage';
import { MemberIdentityLink } from '../../components/workspace/MemberProfile';
import { useCompanyWorkspaceData, type WorkspaceBid, type WorkspaceJob } from '../../components/workspace/useCompanyWorkspaceData';


import { AlertBanner } from '../../components/workspace/WorkspaceUI';

type BidderIdentity = {
  bidId: string;
  companyId: string | null;
  driverId: string | null;
  companyName: string | null;
  personName: string | null;
  companyType: string | null;
  driverType: string | null;
  memberSince?: string | null;
  completedJobs?: number | null;
  customerRating?: number | null;
  documentStatuses?: Array<{ name: string; status: string; expiryDate: string | null }>;
  verificationUnavailable?: boolean;

  displayName: string;
  memberId: string | null;
  businessPhone: string | null;
  quoteLevel: 'driver' | 'company';
  driverAvailability: string | null;
  driverVehicleType: string | null;
  driverVehicleTailLift: boolean;
  driverVehiclePallets: number | null;
  fleetVehicleTypes: string[];
  specialistServices: string[];
};

const isOwnerDriverIdentity = (identity: BidderIdentity | undefined, companyId: string | null) => {
  const normalize = (value: string | null | undefined) => (value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return normalize(identity?.driverType) === 'owner_driver'
    || normalize(identity?.companyType) === 'owner_driver'
    || (!companyId && Boolean(identity?.driverId));
};

type QuoteParticipant = {
  bid: WorkspaceBid;
  job: WorkspaceJob;
  identity: BidderIdentity | undefined;
  displayName: string;
  isOwnerDriverBid: boolean;
};

type BuyerBookingOffer = {
  id: string;
  job_id: string;
  bid_id: string;
  buyer_company_id: string;
  carrier_company_id: string | null;
  bidder_driver_id: string | null;
  quoted_amount: number | null;
  currency: string | null;
  status: string;
  offered_at: string | null;
  responded_at: string | null;
  decline_reason: string | null;
};

const money = (value: number, currency = 'GBP') =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(value);

const when = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Not set';

const routeLabel = (job: WorkspaceJob) =>
  `${job.pickup_postcode ?? job.pickup_location ?? 'Collection'} → ${job.delivery_postcode ?? job.delivery_location ?? 'Delivery'}`;

function AwardConfirmation({
  candidate,
  working,
  error,
  onCancel,
  onConfirm,
}: {
  candidate: QuoteParticipant;
  working: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <BookingConfirmationFullPage
      key={candidate.bid.id}
      working={working}
      error={error}
      onCancel={onCancel}
      onConfirm={onConfirm}
      details={{
        jobId: candidate.job.id,
        amount: Number(candidate.bid.bid_price_gbp ?? candidate.bid.amount ?? 0),
        currency: candidate.bid.currency ?? 'GBP',
        pickup: candidate.job.pickup_postcode ?? candidate.job.pickup_location ?? 'Collection',
        delivery: candidate.job.delivery_postcode ?? candidate.job.delivery_location ?? 'Delivery',
        pickupDate: candidate.job.pickup_datetime ?? null,
        deliveryDate: candidate.job.delivery_datetime ?? null,
        vehicle: (candidate.identity?.driverVehicleType ?? candidate.job.vehicle_type ?? 'Vehicle not supplied').replaceAll('_', ' '),
        pallets: candidate.job.pallets ?? null,
        vehicleCapacityPallets: candidate.identity?.driverVehiclePallets ?? null,
        loadWeightKg: candidate.job.weight_kg ?? null,
        tailLift: candidate.identity?.driverVehicleTailLift ?? false,
        paymentTerms: candidate.job.payment_terms ?? null,
        carrierName: candidate.identity?.personName || candidate.displayName,
        companyName: candidate.identity?.companyName ?? null,
        memberId: candidate.identity?.memberId ?? null,
        phone: candidate.identity?.businessPhone ?? null,
        availability: candidate.identity?.driverAvailability ?? null,
        memberSince: candidate.identity?.memberSince ?? null,
        completedJobs: candidate.identity?.completedJobs ?? null,
        customerRating: candidate.identity?.customerRating ?? null,
        documentStatuses: candidate.identity?.documentStatuses ?? [],
        verificationUnavailable: candidate.identity?.verificationUnavailable ?? false,
        ownerDriver: isOwnerDriverIdentity(candidate.identity, candidate.bid.company_id ?? null) || candidate.isOwnerDriverBid,
        message: candidate.bid.message ?? null,
      }}
    />
  );
}
function MessageParticipantDialog({
  candidate,
  body,
  working,
  error,
  onBodyChange,
  onCancel,
  onSend,
}: {
  candidate: QuoteParticipant;
  body: string;
  working: boolean;
  error: string;
  onBodyChange: (value: string) => void;
  onCancel: () => void;
  onSend: () => void;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open && !working) onCancel(); }}>
      <Dialog.Portal>
        <Dialog.Overlay data-slot="dialog-overlay" className="fixed inset-0 z-50 bg-black/10 supports-backdrop-filter:backdrop-blur-xs" />
        <Dialog.Content
          data-slot="dialog-content"
          className="fixed left-1/2 top-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-6 overflow-y-auto rounded-xl bg-popover p-6 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10"
          onEscapeKeyDown={(event) => { if (working) event.preventDefault(); }}
          onInteractOutside={(event) => { if (working) event.preventDefault(); }}
        >
          <div data-slot="dialog-header" className="flex flex-col gap-2">
            <Dialog.Title className="text-lg font-medium">Message {candidate.displayName}</Dialog.Title>
            <Dialog.Description className="text-sm text-muted-foreground">
              {routeLabel(candidate.job)} &middot; XDL-{candidate.job.id.slice(0, 8).toUpperCase()}
            </Dialog.Description>
          </div>
          <p className="rounded-lg border bg-muted/30 p-3 text-sm">
            The recipient is resolved by XDrive from this real quote. You cannot replace the recipient with another user ID from this screen.
          </p>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <label className="grid gap-2 text-sm font-medium">
            Message
            <textarea
              autoFocus
              value={body}
              maxLength={4000}
              rows={5}
              disabled={working}
              onChange={(event) => onBodyChange(event.target.value)}
              placeholder="Write a transport-related message to this bidder"
              className="w-full resize-y rounded-md border bg-background p-3 text-sm"
            />
            <span className="text-sm font-normal text-muted-foreground">{body.length}/4000 &middot; messages are immutable once sent</span>
          </label>
          <div data-slot="dialog-footer" className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" disabled={working} onClick={onCancel}>Cancel</Button>
            <Button type="button" disabled={working || !body.trim()} onClick={onSend}>{working ? 'Sending...' : 'Send Message'}</Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default function CustomerQuotesPage() {
  const data = useCompanyWorkspaceData();
  const router = useRouter();
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [identityError, setIdentityError] = useState('');
  const [identities, setIdentities] = useState<Map<string, BidderIdentity>>(new Map());
  const [statusFilter, setStatusFilter] = useState<'received' | 'archived' | 'submitted' | 'unsuccessful'>('received');
  const [reference, setReference] = useState('');
  const [carrierSearch, setCarrierSearch] = useState('');
  const [candidate, setCandidate] = useState<QuoteParticipant | null>(null);
  const [messageCandidate, setMessageCandidate] = useState<QuoteParticipant | null>(null);
  const [messageBody, setMessageBody] = useState('');
  const [messageWorking, setMessageWorking] = useState(false);
  const [messageError, setMessageError] = useState('');
  const [bookingOffers, setBookingOffers] = useState<BuyerBookingOffer[]>([]);
  const [bookingOfferError, setBookingOfferError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadIdentities = async () => {
      if (!data.bids.length) { setIdentities(new Map()); setIdentityError(''); return; }
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) { setIdentityError('Member profiles are unavailable until the session is refreshed.'); return; }
      const response = await fetch('/api/workspace/bids/identities', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const payload = await response.json().catch(() => ({})) as { identities?: BidderIdentity[]; error?: string };
      if (cancelled) return;
      if (!response.ok) { setIdentityError(payload.error ?? 'Bidder member profiles could not be resolved.'); return; }
      setIdentities(new Map((payload.identities ?? []).map((identity) => [identity.bidId, identity])));
      setIdentityError('');
    };
    void loadIdentities();
    return () => { cancelled = true; };
  }, [data.bids]);

  const loadBookingOffers = useCallback(async () => {
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;
    if (!token) { setBookingOffers([]); setBookingOfferError('Carrier acceptance state is unavailable until the session is refreshed.'); return; }
    const response = await fetch('/api/customer/booking-offers', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    const payload = await response.json().catch(() => ({})) as { offers?: BuyerBookingOffer[]; error?: string };
    if (!response.ok) { setBookingOffers([]); setBookingOfferError(payload.error ?? 'Carrier acceptance state could not be loaded.'); return; }
    setBookingOffers(payload.offers ?? []);
    setBookingOfferError('');
  }, []);

  useEffect(() => { void loadBookingOffers(); }, [loadBookingOffers, data.bids, data.jobs]);

  useEffect(() => {
    if (!candidate && !messageCandidate) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (candidate && !working) setCandidate(null);
      if (messageCandidate && !messageWorking) { setMessageCandidate(null); setMessageBody(''); setMessageError(''); }
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [candidate, messageCandidate, messageWorking, working]);

  const allQuotes = useMemo(() => data.bids.filter((bid) => ['submitted', 'accepted', 'rejected', 'declined', 'unsuccessful', 'withdrawn'].includes(String(bid.status).toLowerCase())), [data.bids]);
  const pendingOfferByJob = useMemo(() => new Map(bookingOffers.filter((offer) => offer.status === 'pending').map((offer) => [offer.job_id, offer])), [bookingOffers]);
  const grouped = useMemo(() => {
    const refNeedle = reference.trim().toLowerCase();
    const carrierNeedle = carrierSearch.trim().toLowerCase();
    return (data.companyId ? data.jobs.filter(job=>job.company_id===data.companyId) : []).map((job) => ({
      job,
      quotes: allQuotes
        .filter((bid) => {
          if (bid.job_id !== job.id) return false;
          const pendingOffer = pendingOfferByJob.get(job.id);
          const stage = canonicalQuoteStage(bid, 'poster');
          if (statusFilter === 'received') return ['submitted', 'viewed', 'shortlisted'].includes(stage) || pendingOffer?.bid_id === bid.id;
          if (statusFilter === 'archived') return ['accepted', 'archived'].includes(stage);
          if (statusFilter === 'submitted') return false;
          return ['unsuccessful', 'withdrawn', 'expired'].includes(stage);
        })
        .filter((bid) => {
          if (!carrierNeedle) return true;
          const identity = identities.get(bid.id);
          return `${identity?.displayName ?? ''} ${identity?.companyName ?? ''} ${identity?.personName ?? ''} ${identity?.memberId ?? ''} ${identity?.businessPhone ?? ''} ${identity?.driverVehicleType ?? ''} ${identity?.fleetVehicleTypes.join(' ') ?? ''} ${identity?.specialistServices.join(' ') ?? ''} ${identity?.companyId ?? ''} ${identity?.driverId ?? ''} ${bid.companies?.name ?? ''} ${bid.company_id ?? ''}`.toLowerCase().includes(carrierNeedle);
        })
        .sort((a, b) => Number(a.bid_price_gbp ?? a.amount ?? 0) - Number(b.bid_price_gbp ?? b.amount ?? 0)),
    })).filter((group) => group.quotes.length > 0)
      .filter(({ job }) => !refNeedle || `${job.id} XDL-${job.id.slice(0, 8)} ${job.booking_reference ?? ''} ${job.customer_reference ?? ''}`.toLowerCase().includes(refNeedle));
  }, [allQuotes, carrierSearch, data.jobs, data.companyId, identities, pendingOfferByJob, reference, statusFilter]);
  const award = async (id: string) => {
    setWorking(id); setMessage('');
    const { data: session } = await supabase.auth.getSession();
    const response = await fetch(`/api/customer/bids/${id}/award`, { method: 'POST', headers: session.session?.access_token ? { Authorization: `Bearer ${session.session.access_token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' }, body: bookingPaymentObligationRequestBody });
    const payload = await response.json().catch(() => ({})) as { error?: string };
    setWorking(null);
    if (!response.ok) { setMessage(payload.error ?? 'Unable to award quote.'); return; }
    setCandidate(null);
    setMessage('Booking offer sent - awaiting carrier acceptance.');
    await Promise.all([data.refresh(), loadBookingOffers()]);
  };

  const reject = async (id: string) => {
    setWorking(id); setMessage('');
    const { data: session } = await supabase.auth.getSession();
    const response = await fetch(`/api/customer/bids/${id}/reject`, { method: 'POST', headers: session.session?.access_token ? { Authorization: `Bearer ${session.session.access_token}` } : {} });
    const payload = await response.json().catch(() => ({})) as { error?: string };
    setWorking(null);
    if (!response.ok) { setMessage(payload.error ?? 'Unable to reject quote.'); return; }
    setMessage('Carrier quote rejected.');
    await data.refresh();
  };

  const updateQuoteLifecycle = async (
    id: string,
    action: 'viewed' | 'shortlist' | 'unshortlist' | 'archive_poster' | 'unarchive_poster',
  ) => {
    setWorking(id);
    setMessage('');
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;
    if (!token) {
      setWorking(null);
      setMessage('Your session has expired. Sign in again.');
      return;
    }
    const response = await fetch(`/api/workspace/bids/${encodeURIComponent(id)}/lifecycle`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const payload = await response.json().catch(() => ({})) as { error?: string; auditWarning?: string | null };
    setWorking(null);
    if (!response.ok) {
      setMessage(payload.error ?? 'Quote lifecycle could not be updated.');
      return;
    }
    setMessage(payload.auditWarning || 'Quote lifecycle updated successfully.');
    await data.refresh();
  };

  const sendBidMessage = async () => {
    if (!messageCandidate || !messageBody.trim() || messageWorking) return;
    setMessageWorking(true);
    setMessageError('');
    try {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session?.access_token) { setMessageError('Your session has expired. Sign in again.'); return; }
      const response = await fetch(`/api/customer/bids/${messageCandidate.bid.id}/message`, {
        method: 'POST',
        headers: {
          ...(session.session?.access_token ? { Authorization: `Bearer ${session.session.access_token}` } : {}),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ body: messageBody.trim() }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string; conversationId?: string };

      if (!response.ok) { setMessageError(payload.error ?? 'Message could not be sent.'); return; }
      setMessageCandidate(null);
      setMessageBody('');
      setMessage('Message sent to the verified quote participant.');
      const conversation = payload.conversationId ? `&conversation=${encodeURIComponent(payload.conversationId)}` : '';
      router.push(`/customer/messages?bidId=${encodeURIComponent(messageCandidate.bid.id)}&jobId=${encodeURIComponent(messageCandidate.job.id)}${conversation}`);
    } catch {
      setMessageError('Message delivery could not be confirmed. Check the conversation before retrying.');
    } finally {
      setMessageWorking(false);
    }
  };


  const ownedJobIds=new Set(data.companyId?data.jobs.filter(j=>j.company_id===data.companyId).map(j=>j.id):[]);
  const scopedQuotes=allQuotes.filter(b=>ownedJobIds.has(b.job_id));
  const available=data.datasets.bids.availability==='available'&&!data.datasets.bids.partialData&&!data.datasets.bids.limitedData&&data.datasets.jobs.availability==='available'&&!data.datasets.jobs.partialData&&!data.datasets.jobs.limitedData;
  const quoteRows:QuoteRegisterRow[]=grouped.flatMap(({job,quotes})=>quotes.map(bid=>{
    const identity=identities.get(bid.id);
    const isOwnerDriverBid=isOwnerDriverIdentity(identity,bid.company_id??null);
    const displayName=isOwnerDriverBid?(identity?.personName||identity?.displayName||'Owner Driver'):(identity?.companyName||bid.companies?.name||identity?.displayName||'Carrier');
    const participant:QuoteParticipant={bid,job,identity,displayName,isOwnerDriverBid};
    const stage=canonicalQuoteStage(bid,'poster');
    const pendingOffer=pendingOfferByJob.get(job.id);
    const isPendingSelectedBid=pendingOffer?.bid_id===bid.id;
    const awardLocked=Boolean(pendingOffer);
    const messagingAvailable=bid.status==='submitted'||bid.status==='accepted'||isPendingSelectedBid;
    const amount=bid.bid_price_gbp??bid.amount;
    const quoteAmount=amount==null?'Not priced':money(Number(amount),bid.currency??'GBP');
    return {id:bid.id, reference:job.load_reference||job.load_ref||'XDL-'+job.id.slice(0,8).toUpperCase(),
      origin:job.pickup_location||job.pickup_postcode||'Collection not set',destination:job.delivery_location||job.delivery_postcode||'Delivery not set',
      originRegion:job.pickup_postcode||'',destinationRegion:job.delivery_postcode||'',
      member:displayName,submitted:when(bid.created_at),submittedSort:bid.created_at,amount:quoteAmount,amountSort:Number(amount??0),stage,
      status:isPendingSelectedBid?'Awaiting Carrier Acceptance':quoteStageLabel(stage),
      detail:()=> <><QuoteDetailGrid>
        <QuoteInfo label="Carrier"><MemberIdentityLink companyId={isOwnerDriverBid?null:(bid.company_id??identity?.companyId??null)} driverId={isOwnerDriverBid?identity?.driverId??null:null}>{displayName}</MemberIdentityLink></QuoteInfo>
        <QuoteInfo label="Quote">{quoteAmount}</QuoteInfo><QuoteInfo label="Submitted">{when(bid.created_at)}</QuoteInfo><QuoteInfo label="Member ID">{identity?.memberId||'Not supplied'}</QuoteInfo>
        <QuoteInfo label="Collection">{when(job.pickup_datetime)}</QuoteInfo><QuoteInfo label="Delivery">{when(job.delivery_datetime)}</QuoteInfo><QuoteInfo label="Vehicle">{(job.vehicle_type||'Vehicle not supplied').replaceAll('_',' ')}</QuoteInfo>
        <QuoteInfo label="Business contact">{identity?.businessPhone||'Not supplied'}</QuoteInfo>
        <QuoteInfo label="Quote scope">{identity?.quoteLevel==='driver'?'Named driver / owner driver':'Company / fleet'}</QuoteInfo>
        <QuoteInfo label="Availability">{identity?.driverAvailability?.replaceAll('_',' ')||(identity?.quoteLevel==='driver'?'Not supplied':'Company quote')}</QuoteInfo>
        <QuoteInfo label="Driver vehicle">{identity?.driverVehicleType?identity.driverVehicleType.replaceAll('_',' ')+(identity.driverVehicleTailLift?' · Tail lift':'')+(identity.driverVehiclePallets!=null?' · '+identity.driverVehiclePallets+' pallets':''):'Not linked'}</QuoteInfo>
        <QuoteInfo label="Fleet capability">{identity?.fleetVehicleTypes.length?identity.fleetVehicleTypes.map(type=>type.replaceAll('_',' ')).join(', '):'Not listed'}</QuoteInfo>
        <QuoteInfo label="Specialist services">{identity?.specialistServices.length?identity.specialistServices.join(', '):'Not listed'}</QuoteInfo>
        <QuoteInfo label="Status">{isPendingSelectedBid?'Offer sent - awaiting carrier':quoteStageLabel(stage)}</QuoteInfo>
      </QuoteDetailGrid>
      {bid.message&&<QuoteInfo label="Quote Notes"><p className="whitespace-pre-wrap">{bid.message}</p></QuoteInfo>}
      <div className="flex flex-wrap gap-2">
        {bid.status==='submitted'&&!awardLocked&&<Button disabled={working===bid.id} onClick={()=>{setSelected(null);setCandidate(participant);}}>Review &amp; Send Offer</Button>}
        {messagingAvailable&&<Button variant="secondary" disabled={working===bid.id} onClick={()=>{setSelected(null);setMessageCandidate(participant);setMessageBody('');setMessageError('');}}>Message</Button>}
        {stage==='shortlisted'&&!awardLocked&&<Button variant="secondary" disabled={working===bid.id} onClick={()=>void updateQuoteLifecycle(bid.id,'unshortlist')}>Remove shortlist</Button>}
        {['submitted','viewed'].includes(stage)&&!awardLocked&&<Button variant="secondary" disabled={working===bid.id} onClick={()=>void updateQuoteLifecycle(bid.id,'shortlist')}>Shortlist</Button>}
        {bid.status==='submitted'&&!awardLocked&&<Button variant="secondary" disabled={working===bid.id} onClick={()=>void reject(bid.id)}>Reject</Button>}
        {stage!=='archived'&&['accepted','unsuccessful','withdrawn','expired'].includes(stage)&&<Button variant="secondary" disabled={working===bid.id} onClick={()=>void updateQuoteLifecycle(bid.id,'archive_poster')}>Archive</Button>}
        {stage==='archived'&&<Button variant="secondary" disabled={working===bid.id} onClick={()=>void updateQuoteLifecycle(bid.id,'unarchive_poster')}>Restore</Button>}
        <Button variant="secondary" onClick={()=>router.push('/customer/jobs/'+job.id)}>Open load</Button>
      </div></>
    };
  }));
  const filters=([{value:'received',label:'Received'},{value:'archived',label:'Archived'},{value:'submitted',label:'Submitted'},{value:'unsuccessful',label:'Unsuccessful'}] as const).map(f=>({...f,count:available?scopedQuotes.filter(b=>{
    const stage=canonicalQuoteStage(b,'poster');
    if(f.value==='received')return ['submitted','viewed','shortlisted'].includes(stage)||pendingOfferByJob.get(b.job_id)?.bid_id===b.id;
    if(f.value==='archived')return ['accepted','archived'].includes(stage);
    if(f.value==='submitted')return false;
    return ['unsuccessful','withdrawn','expired'].includes(stage);
  }).length:null}));
  return <HerculesQuoteRegister role="customer" rows={quoteRows} stages={scopedQuotes.map(b=>canonicalQuoteStage(b,'poster'))} available={available} loading={data.loading} search={reference} onSearch={setReference}
    filters={filters} value={statusFilter} onChange={setStatusFilter} selected={selected} onSelect={setSelected} onClose={()=>setSelected(null)}
    actions={<Button variant="secondary" onClick={()=>void Promise.all([data.refresh(),loadBookingOffers()])} disabled={data.loading}>Refresh</Button>}
    alerts={<>{data.error&&<AlertBanner tone="danger">{data.error}</AlertBanner>}{message&&<AlertBanner tone={message.includes('successfully')||message.includes('rejected')||message.includes('sent')?'success':'danger'}>{message}</AlertBanner>}{identityError&&<AlertBanner tone="warning">{identityError}</AlertBanner>}{bookingOfferError&&<AlertBanner tone="warning">{bookingOfferError}</AlertBanner>}</>}
    advanced={<details className="border-t px-4 py-3"><summary className="cursor-pointer text-sm font-medium">Additional filters</summary><div className="flex flex-wrap items-end gap-3 pt-3"><label className="flex flex-col gap-1 text-sm">Carrier / member<input className="rounded-md border bg-background px-3 py-2" value={carrierSearch} onChange={e=>setCarrierSearch(e.target.value)} placeholder="Company or member ID"/></label><Button variant="secondary" onClick={()=>{setReference('');setCarrierSearch('');setStatusFilter('received');setSelected(null);}}>Clear</Button></div></details>}
    overlays={<>{candidate&&<AwardConfirmation candidate={{...candidate,identity:identities.get(candidate.bid.id)??candidate.identity,isOwnerDriverBid:isOwnerDriverIdentity(identities.get(candidate.bid.id)??candidate.identity,candidate.bid.company_id??null)}} working={working===candidate.bid.id} error={message||identityError} onCancel={()=>setCandidate(null)} onConfirm={()=>void award(candidate.bid.id)}/>}
      {messageCandidate&&<MessageParticipantDialog candidate={messageCandidate} body={messageBody} working={messageWorking} error={messageError} onBodyChange={setMessageBody} onCancel={()=>{setMessageCandidate(null);setMessageBody('');setMessageError('');}} onSend={()=>void sendBidMessage()}/>}</>}
  />;
}
