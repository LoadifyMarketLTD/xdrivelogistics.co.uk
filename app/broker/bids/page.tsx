'use client';
import HerculesQuoteRegister, {QuoteDetailGrid, QuoteInfo, type QuoteRegisterRow} from '../../components/workspace/hercules/quote-register';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '../../../lib/supabaseClient';
import { bookingPaymentObligationRequestBody } from '../../../lib/legal/paymentObligationClient';
import BookingConfirmationFullPage from '../../customer/quotes/BookingConfirmationFullPage';
import { bookingOfferReviewDetails } from '../../customer/quotes/bookingOfferReviewDetails';
import { useCompanyWorkspaceData, type WorkspaceBid } from '../../components/workspace/useCompanyWorkspaceData';


import { MemberIdentityLink } from '../../components/workspace/MemberProfile';
import { canonicalQuoteStage, quoteStageLabel } from '../../../lib/quotes/canonicalQuote';
import {

  AlertBanner,

} from '../../components/workspace/WorkspaceUI';

type QuoteTab = 'received' | 'archived' | 'submitted' | 'unsuccessful';
type BidderIdentity = {
  bidId: string;
  companyId: string | null;
  driverId: string | null;
  companyName: string | null;
  companyType: string | null;
  personName: string | null;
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

const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';

const money = (value: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value);
const priceOf = (bid: WorkspaceBid) => Number(bid.bid_price_gbp ?? bid.amount ?? 0);

function matchesTab(bid: WorkspaceBid, tab: QuoteTab) {
  const stage = canonicalQuoteStage(bid, 'poster');
  if (tab === 'received') return ['submitted', 'viewed', 'shortlisted'].includes(stage);
  if (tab === 'archived') return ['accepted', 'archived'].includes(stage);
  if (tab === 'submitted') return false;
  return ['unsuccessful', 'withdrawn', 'expired'].includes(stage);
}

export default function BrokerQuotesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const data = useCompanyWorkspaceData();
  const deepJob = searchParams.get('job');
  const [tab, setTab] = useState<QuoteTab>('received');
  const [customer, setCustomer] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [carrier, setCarrier] = useState('');
  const [reference, setReference] = useState(deepJob || '');
  const [selected, setSelected] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [identities, setIdentities] = useState<Record<string, BidderIdentity>>({});
  const [awardReview, setAwardReview] = useState<{bidId:string;details:import('../../customer/quotes/BookingConfirmationFullPage').BookingConfirmationDetails}|null>(null);
  const [identityWarning, setIdentityWarning] = useState('');

  useEffect(() => {
    if (deepJob) setReference(deepJob);
  }, [deepJob]);

  useEffect(() => {
    let active = true;
    const loadIdentities = async () => {
      if (!data.bids.length) {
        if (active) { setIdentities({}); setIdentityWarning(''); }
        return;
      }
      try {
        const { data: session } = await supabase.auth.getSession();
        const token = session.session?.access_token;
        if (!token) throw new Error('Session unavailable.');
        const response = await fetch('/api/admin/bids/identities', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        const payload = await response.json().catch(() => ({})) as { identities?: BidderIdentity[]; error?: string };
        if (!response.ok) throw new Error(payload.error || 'Bidder identities could not be resolved.');
        if (!active) return;
        setIdentities(Object.fromEntries((payload.identities ?? []).map((identity) => [identity.bidId, identity])));
        setIdentityWarning('');
      } catch {
        if (!active) return;
        setIdentities({});
        setIdentityWarning('Some bidder identities could not be enriched. Company-backed profiles remain available where the quote already supplies a company.');
      }
    };
    void loadIdentities();
    return () => { active = false; };
  }, [data.bids]);

  const rows = useMemo(() => {
    const jobs = new Map(data.companyId ? data.jobs.filter(job=>job.company_id===data.companyId).map((job) => [job.id, job]) : []);
    const customerTerm = customer.trim().toLowerCase();
    const fromTerm = from.trim().toLowerCase();
    const toTerm = to.trim().toLowerCase();
    const carrierTerm = carrier.trim().toLowerCase();
    const referenceTerm = reference.trim().toLowerCase();

    return data.bids
      .filter((bid) => matchesTab(bid, tab))
      .map((bid) => ({ bid, job: jobs.get(bid.job_id), identity: identities[bid.id] }))
      .filter(({ job }) => Boolean(job))
      .filter(({ job }) => !customerTerm || String(job?.client_name || '').toLowerCase().includes(customerTerm))
      .filter(({ job }) => !fromTerm || `${job?.pickup_postcode || ''} ${job?.pickup_location || ''}`.toLowerCase().includes(fromTerm))
      .filter(({ job }) => !toTerm || `${job?.delivery_postcode || ''} ${job?.delivery_location || ''}`.toLowerCase().includes(toTerm))
      .filter(({ bid, identity }) => !carrierTerm || `${identity?.displayName || ''} ${identity?.personName || ''} ${identity?.memberId || ''} ${identity?.businessPhone || ''} ${identity?.driverVehicleType || ''} ${(identity?.fleetVehicleTypes || []).join(' ')} ${(identity?.specialistServices || []).join(' ')} ${bid.companies?.name || ''}`.toLowerCase().includes(carrierTerm))
      .filter(({ bid, job, identity }) => !referenceTerm || `${bid.id} ${job?.id || ''} ${job?.pickup_location||""} ${job?.delivery_location||""} ${job?.client_name||""} ${identity?.displayName||""}`.toLowerCase().includes(referenceTerm))
      .sort((a, b) => priceOf(a.bid) - priceOf(b.bid));
  }, [carrier, customer, data.bids, data.jobs, data.companyId, from, identities, reference, tab, to]);


  const award = async (bidId: string) => {
    // The shared booking review has already collected the acknowledgements.
    setWorking(bidId); setMessage('');
    const { data: session } = await supabase.auth.getSession();
    const response = await fetch(`/api/customer/bids/${bidId}/award`, {
      method: 'POST',
      headers: session.session?.access_token ? { Authorization: `Bearer ${session.session.access_token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' },
      body: bookingPaymentObligationRequestBody,
    });
    const payload = await response.json().catch(() => ({})) as { error?: string };
    setWorking(null);
    if (!response.ok) { setMessage(payload.error || 'Unable to award this carrier quote.'); return; }
    setAwardReview(null);
    setMessage('Booking offer sent - awaiting carrier acceptance.');
    await data.refresh();
  };

  const updateQuoteLifecycle = async (
    bidId: string,
    action: 'viewed' | 'shortlist' | 'unshortlist' | 'archive_poster' | 'unarchive_poster',
  ) => {
    setWorking(bidId);
    setMessage('');
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;
    if (!token) {
      setWorking(null);
      setMessage('Your session has expired. Sign in again.');
      return;
    }
    const response = await fetch(`/api/workspace/bids/${encodeURIComponent(bidId)}/lifecycle`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const payload = await response.json().catch(() => ({})) as { error?: string; auditWarning?: string | null };
    setWorking(null);
    if (!response.ok) {
      setMessage(payload.error || 'Quote lifecycle could not be updated.');
      return;
    }
    setMessage(payload.auditWarning || 'Quote lifecycle updated successfully.');
    await data.refresh();
  };

  const clearFilters = () => {
    setCustomer(''); setFrom(''); setTo(''); setCarrier(''); setReference('');
    if (deepJob) router.push('/broker/bids');
  };
  const tabs: Array<{ id: QuoteTab; label: string }> = [
    { id: 'received', label: 'Received' },
    { id: 'archived', label: 'Archived' },
    { id: 'submitted', label: 'Submitted' },
    { id: 'unsuccessful', label: 'Unsuccessful' },
  ];
  const quoteRows: QuoteRegisterRow[] = rows.flatMap(({bid, job, identity}) => {
    if(!job) return [];
    const quote=priceOf(bid), budget=Number(job.budget_amount??0);
    const spread=budget>0&&quote>0?budget-quote:null;
    const carrierName=identity?.displayName||bid.companies?.name||(bid.bidder_driver_id?'Owner Driver':'Carrier');
    const companyId=identity?.companyId??bid.company_id;
    const driverId=identity?.driverId??bid.bidder_driver_id??null;
    const carrierType=identity?.companyType?.replace(/_/g,' ')||(companyId?'Carrier / Fleet':driverId?'Owner Driver':'Member');
    const stage=canonicalQuoteStage(bid,'poster');
    return [{
      id:bid.id, reference:job.load_reference||job.load_ref||'XDL-'+job.id.slice(0,8).toUpperCase(),
      origin:job.pickup_location||job.pickup_postcode||'Collection not set',
      destination:job.delivery_location||job.delivery_postcode||'Delivery not set',
      originRegion:job.pickup_postcode||'',destinationRegion:job.delivery_postcode||'',
      member:carrierName,submitted:when(bid.created_at),submittedSort:bid.created_at,
      amount:quote>0?money(quote):'Not priced',amountSort:quote,stage,status:quoteStageLabel(stage),
      budgetDelta:spread!==null?money(spread)+' spread':undefined,
      detail:()=> <><QuoteDetailGrid>
        <QuoteInfo label="Carrier / Owner Driver"><MemberIdentityLink companyId={companyId} driverId={driverId}>{carrierName}</MemberIdentityLink><p className="text-muted-foreground">{carrierType}{identity?.personName&&identity.personName!==carrierName?' · '+identity.personName:''}</p></QuoteInfo>
        <QuoteInfo label="Quote">{quote>0?money(quote):'Not set'}</QuoteInfo>
        <QuoteInfo label="Customer budget">{budget>0?money(budget):'Not set'}</QuoteInfo>
        <QuoteInfo label="Estimated spread">{spread!==null?money(spread):'Unavailable'}</QuoteInfo>
        <QuoteInfo label="Quote ID">{bid.id.slice(0,8).toUpperCase()}</QuoteInfo>
        <QuoteInfo label="Submitted">{when(bid.created_at)}</QuoteInfo>
        <QuoteInfo label="Collection">{when(job.pickup_datetime)}</QuoteInfo>
        <QuoteInfo label="Delivery">{when(job.delivery_datetime)}</QuoteInfo>
        <QuoteInfo label="Vehicle">{(job.vehicle_type||'Vehicle not set').replaceAll('_',' ')}</QuoteInfo>
        <QuoteInfo label="Customer">{job.client_name||'Customer'}</QuoteInfo>
        <QuoteInfo label="Member ID">{identity?.memberId||'Not supplied'}</QuoteInfo>
        <QuoteInfo label="Business contact">{identity?.businessPhone||'Not supplied'}</QuoteInfo>
        <QuoteInfo label="Quote scope">{identity?.quoteLevel==='driver'?'Named driver / owner driver':'Company / fleet'}</QuoteInfo>
        <QuoteInfo label="Driver availability">{identity?.driverAvailability?.replaceAll('_',' ')||(identity?.quoteLevel==='driver'?'Not supplied':'Company quote')}</QuoteInfo>
        <QuoteInfo label="Driver vehicle">{identity?.driverVehicleType?identity.driverVehicleType.replaceAll('_',' ')+(identity.driverVehicleTailLift?' · Tail lift':'')+(identity.driverVehiclePallets!=null?' · '+identity.driverVehiclePallets+' pallets':''):'Not linked'}</QuoteInfo>
        <QuoteInfo label="Fleet capability">{identity?.fleetVehicleTypes.length?identity.fleetVehicleTypes.map(type=>type.replaceAll('_',' ')).join(', '):'Not listed'}</QuoteInfo>
        <QuoteInfo label="Specialist services">{identity?.specialistServices.length?identity.specialistServices.join(', '):'Not listed'}</QuoteInfo>
      </QuoteDetailGrid>
      <QuoteInfo label="Carrier message"><p className="whitespace-pre-wrap">{bid.message||'No message supplied'}</p></QuoteInfo>
      <div className="flex flex-wrap gap-2">
        {bid.status==='submitted'&&<Button disabled={working===bid.id} onClick={()=>{setSelected(null);setAwardReview({bidId:bid.id,details:bookingOfferReviewDetails(job,bid,{...identity,displayName:carrierName,companyName:identity?.companyName||bid.companies?.name||null})});}}>{working===bid.id?'Awarding...':'Award carrier'}</Button>}
        {stage==='shortlisted'&&<Button variant="secondary" disabled={working===bid.id} onClick={()=>void updateQuoteLifecycle(bid.id,'unshortlist')}>Remove shortlist</Button>}
        {['submitted','viewed'].includes(stage)&&<Button variant="secondary" disabled={working===bid.id} onClick={()=>void updateQuoteLifecycle(bid.id,'shortlist')}>Shortlist</Button>}
        {stage!=='archived'&&['accepted','unsuccessful','withdrawn','expired'].includes(stage)&&<Button variant="secondary" disabled={working===bid.id} onClick={()=>void updateQuoteLifecycle(bid.id,'archive_poster')}>Archive</Button>}
        {stage==='archived'&&<Button variant="secondary" disabled={working===bid.id} onClick={()=>void updateQuoteLifecycle(bid.id,'unarchive_poster')}>Restore</Button>}
        <Button variant="secondary" onClick={()=>{setSelected(null);router.push('/broker/bids?job='+job.id);}}>Compare all quotes</Button>
        <Button variant="secondary" onClick={()=>router.push('/broker/loads?job='+job.id)}>Open load</Button>
      </div></>
    }];
  });
  const ownedJobs=new Set(data.companyId?data.jobs.filter(j=>j.company_id===data.companyId).map(j=>j.id):[]);
  const allBids=data.bids.filter(b=>ownedJobs.has(b.job_id));
  const available=data.datasets.bids.availability==='available'&&!data.datasets.bids.partialData&&!data.datasets.bids.limitedData&&data.datasets.jobs.availability==='available'&&!data.datasets.jobs.partialData&&!data.datasets.jobs.limitedData;
  const field=(label:string,value:string,set:(v:string)=>void)=><label className="flex min-w-0 flex-col gap-1 text-sm">{label}<input className="rounded-md border bg-background px-3 py-2" value={value} onChange={e=>set(e.target.value)}/></label>;
  return <HerculesQuoteRegister role="broker" rows={quoteRows} stages={allBids.map(b=>canonicalQuoteStage(b,'poster'))} available={available} loading={data.loading}
    search={reference} onSearch={setReference} value={tab} onChange={setTab} filters={tabs.map(t=>({value:t.id,label:t.label,count:available?allBids.filter(b=>matchesTab(b,t.id)).length:null}))}
    selected={selected} onClose={()=>setSelected(null)} onSelect={id=>{setSelected(id);const bid=allBids.find(b=>b.id===id);if(bid&&!bid.viewed_at)void updateQuoteLifecycle(id,'viewed');}}
    actions={<Button variant="secondary" onClick={()=>void data.refresh()} disabled={data.loading}>Refresh</Button>}
    alerts={<>{data.error&&<AlertBanner>{data.error}</AlertBanner>}{identityWarning&&<AlertBanner tone="warning">{identityWarning}</AlertBanner>}{message&&<AlertBanner tone={message.includes('successfully')||message.includes('sent')?'success':'danger'}>{message}</AlertBanner>}</>}
    advanced={<details className="border-t px-4 py-3"><summary className="cursor-pointer text-sm font-medium">Additional filters</summary><div className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-4">{field('Customer',customer,setCustomer)}{field('Collection',from,setFrom)}{field('Delivery',to,setTo)}{field('Carrier / Owner Driver',carrier,setCarrier)}<Button variant="secondary" onClick={()=>{clearFilters();setSelected(null);}}>Clear</Button>{deepJob&&<Button variant="secondary" onClick={()=>router.push('/broker/bids')}>Show all quotes</Button>}</div></details>}
    overlays={awardReview&&<BookingConfirmationFullPage key={awardReview.bidId} details={awardReview.details} error={message} working={working===awardReview.bidId} onCancel={()=>setAwardReview(null)} onConfirm={()=>void award(awardReview.bidId)}/>}
  />;
}
