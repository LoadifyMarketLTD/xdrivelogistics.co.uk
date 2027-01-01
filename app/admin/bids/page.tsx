'use client';
import {Package,Send,Clock,Award} from "lucide-react";
import ExchangeRegister from "../../components/workspace/hercules/exchange-register";
import KpiCard from "../../components/workspace/hercules/original/components/kpi-card";
import DataTable from "../../components/workspace/hercules/original/components/data-table";
import Panel from "../../components/workspace/hercules/original/components/panel";
import StatusBadge from "../../components/workspace/hercules/original/components/status-badge";
import {Button,buttonVariants} from "../../components/workspace/hercules/original/components/ui/button";
import {Input} from "../../components/workspace/hercules/original/components/ui/input";
import TableToolbar from "../../components/workspace/hercules/original/components/table-toolbar";
import {receivedBidMetrics} from "../../components/workspace/hercules/commercial-register-model";



import { useState, useEffect, useCallback, useRef } from 'react';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import {resolveWorkspaceRole} from '../../../lib/workspaceRole';
import BookingConfirmationFullPage from '../../customer/quotes/BookingConfirmationFullPage';
import { bookingOfferReviewDetails } from '../../customer/quotes/bookingOfferReviewDetails';
import {receivedBidPrice,awardCurrencyVerified,pendingBuyerOffers,canAwardReceivedBid,type BuyerOffer} from '../../components/workspace/companyAdminReceivedBids';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import { bookingPaymentObligationRequestBody } from '../../../lib/legal/paymentObligationClient';
import { AlertBanner } from '../../components/workspace/WorkspaceUI';

//  Types

type BidWithJob = {
  id: string;
  job_id: string;
  bidder_id: string | null;
  bid_price_gbp: number | string | null;
  message: string | null;
  created_at: string;
  bid_status: string;
  bidder_company_id: string | null;
  quote_amount: number | string | null;
  load_id: string;
  bidder_user_id: string | null;
  bidder_driver_id: string | null;
  currency: string;
  amount: number | string | null;
  amount_gbp: number | string | null;
  updated_at: string;
  owner_company_id: string | null;
  exchange_visibility: string;
  job_status: string;
  load_status: string;
  pickup_location: string | null;
  delivery_location: string | null;
  pickup_datetime: string | null;
  vehicle_type: string | null;
  awarded_carrier_company_id: string | null;
  companies: { name: string } | null;
  carrierIdentity: {
    displayName: string;
    companyName: string | null;
    companyType: string | null;
    personName: string | null;
    memberId: string | null;
    businessPhone: string | null;
    driverAvailability: string | null;
    driverVehicleType: string | null;
    driverVehicleTailLift: boolean;
    driverVehiclePallets: number | null;
  } | null;
};

type CarrierIdentity = {
  bidId: string;
  companyName: string | null;
  companyType: string | null;
  personName: string | null;
  displayName: string;
  memberId: string | null;
  businessPhone: string | null;
  driverAvailability: string | null;
  driverVehicleType: string | null;
  driverVehicleTailLift: boolean;
  driverVehiclePallets: number | null;
};

type JobGroup = {
  jobId: string;
  jobPickup: string | null;
  jobDelivery: string | null;
  jobPickupDate: string | null;
  jobVehicle: string | null;
  awardedCarrierCompanyId: string | null;
  exchangeVisibility: string;
  bids: BidWithJob[];
};

//  Constants

const VEHICLE_LABEL: Record<string, string> = {
  bicycle: 'Bicycle', motorbike: 'Motorbike', car: 'Car',
  van_small: 'Small Van', van_large: 'Large Van', luton: 'Luton Van',
  truck_7_5t: '7.5t Truck', truck_18t: '18t Truck', artic: 'Artic',
};

function fmtDate(iso: string | null) {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function resolveBidAmountGbp(
  bid: Pick<BidWithJob, 'bid_price_gbp' | 'amount'>
): number | null {
  const v = bid.bid_price_gbp ?? bid.amount;

  if (v == null) return null;

  const n =
    typeof v === 'number'
      ? v
      : Number(v);

  return Number.isFinite(n) ? n : null;
}

//  Component

export default function BidsPage(){const {user}=useAuth();return <BidsPageContent key={(user?.id??'unknown')+':'+(user?.companyId??'unknown')}/>;}
function BidsPageContent() {
  const { user } = useAuth();
  const companyAdmin=(user?.workspaceRole??resolveWorkspaceRole(user))==='company_admin';
  const mutationLock=useRef(false);
  const [pendingOffers,setPendingOffers]=useState<Map<string,BuyerOffer>>(new Map());
  const [offersKnown,setOffersKnown]=useState(false);
  const [offersWarning,setOffersWarning]=useState('');
  const [review,setReview]=useState<BidWithJob|null>(null);
  const [notice,setNotice]=useState('');
  const companyId = user?.companyId ?? null;

  const [jobGroups, setJobGroups] = useState<JobGroup[]>([]);
  const [bidsLoaded,setBidsLoaded]=useState(false);
  const [bidFilter,setBidFilter]=useState("all"),[bidSearch,setBidSearch]=useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null); // bidId being actioned

  //  Data loading

  const loadBids = useCallback(async () => {
    setBidsLoaded(false);
    setLoading(true);
    setError('');
    if(companyAdmin){setOffersKnown(false);setOffersWarning('');}
    if (!isSupabaseConfigured) { setLoading(false); return; }
    if (!companyId) {
      setError('Company profile not loaded. Bid data is hidden until company access resolves.');
      setLoading(false);
      return;
    }

    // Fetch all bids on jobs owned by the current company.
    // The job_bids_owner_select RLS policy (migration 061) allows job owners to
    // SELECT bids on their own jobs, keyed via the jobs join.
    try {
    const { data, error: fetchError } = await supabase
      .from('job_bids_with_job_owner')
      .select('*')
      .eq('owner_company_id', companyId)
      .order('created_at', { ascending: false });

    if (fetchError) {
      if(companyAdmin)setJobGroups([]);
      setError(`Failed to load bids: ${fetchError.message}`);
      setLoading(false);
      return;
    }

    const bidRows = ((data ?? []) as unknown as BidWithJob[]).filter(bid=>!companyAdmin||bid.owner_company_id===companyId);
    const token = await getAccessToken();
    if(companyAdmin){
      try{
        if(!token)throw Error('Session unavailable');
        const response=await fetch('/api/admin/bids/pending-offers?companyId='+encodeURIComponent(companyId),{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(12000)});
        const result=await response.json() as {offers?:BuyerOffer[]};
        if(!response.ok||!Array.isArray(result.offers))throw Error('Booking offers could not be verified');
        setPendingOffers(pendingBuyerOffers(result.offers,companyId));
        setOffersKnown(true);
      }catch{setOffersWarning('Booking offer status could not be verified. Award actions are disabled until refresh succeeds.');}
    }
    let identityByBidId = new Map<string, CarrierIdentity>();
    if (token) {
      try{const identityResponse = await fetch('/api/admin/bids/identities', {
        headers: { Authorization: 'Bearer ' + token },signal:AbortSignal.timeout(12000),
      });
      if (identityResponse.ok) {
        const identityJson = await identityResponse.json() as { identities?: CarrierIdentity[] };
        identityByBidId = new Map((identityJson.identities ?? []).map((identity) => [identity.bidId, identity]));
      }}catch{/* Identity enrichment unavailable; retain explicit incomplete label. */}
    }

    const enrichedBids = bidRows.map((bid) => ({
      ...bid,
      companies: identityByBidId.get(bid.id)?.companyName
        ? { name: identityByBidId.get(bid.id)!.companyName! }
        : null,
      carrierIdentity: identityByBidId.get(bid.id) ?? null,
    }));

    // Group bids by job
    const groupMap = new Map<string, JobGroup>();
    for (const raw of enrichedBids) {
      if (!groupMap.has(raw.job_id)) {
        groupMap.set(raw.job_id, {
          jobId: raw.job_id,
          jobPickup: raw.pickup_location,
          jobDelivery: raw.delivery_location,
          jobPickupDate: raw.pickup_datetime,
          jobVehicle: raw.vehicle_type,
          awardedCarrierCompanyId: raw.awarded_carrier_company_id,
          exchangeVisibility: raw.exchange_visibility,
          bids: [],
        });
      }
      groupMap.get(raw.job_id)!.bids.push(raw);
    }
    setJobGroups(Array.from(groupMap.values()));
    setBidsLoaded(Array.isArray(data));
    }catch{setError('Received bids could not be loaded. Refresh to retry.');setJobGroups([]);}finally{setLoading(false);}
  }, [companyId,companyAdmin]);

  useEffect(() => { void loadBids(); }, [loadBids]);

  //  Access token helper

  const getAccessToken = async (): Promise<string | null> => {
    const { data: sessionData } = await supabase.auth.getSession();
    return sessionData.session?.access_token ?? null;
  };

  //  Accept bid

  const acceptBid = async (bidId: string) => {
    if(!review||review.id!==bidId)return;
    if(companyAdmin&&!canAwardReceivedBid(review,companyId,pendingOffers.has(review.job_id),offersKnown))return;
    if(mutationLock.current)return;mutationLock.current=true;
    setNotice('');
    try {
    setActionError('');
    setActionLoading(bidId);
    const token = await getAccessToken();
    if (!token) {
      setActionError('Session expired. Please sign in again.');
      setActionLoading(null);
      return;
    }
    const res = await fetch(`/api/admin/bids/${bidId}/accept`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: bookingPaymentObligationRequestBody,signal:AbortSignal.timeout(15000),
    });
    const json = await res.json() as { error?: string;success?:boolean;bookingOfferId?:string;jobId?:string;status?:string };
    if (!res.ok) {
      setActionError(json.error ?? `Accept failed (${res.status}).`);
    } else if(companyAdmin){
      if(json.success!==true||json.status!=='pending_carrier_acceptance'||!json.bookingOfferId||!json.jobId||json.jobId!==review?.job_id){setActionError('Award response could not be verified. Refresh before retrying.');setOffersKnown(false);return;}
      const offer:BuyerOffer={id:json.bookingOfferId,job_id:json.jobId,bid_id:bidId,buyer_company_id:companyId!,status:'pending'};
      setPendingOffers(current=>new Map(current).set(offer.job_id,offer));setReview(null);setNotice('Booking offer sent. Awaiting carrier acceptance; this is not yet a confirmed booking.');await loadBids();
    } else {void loadBids();}
    }catch{setActionError('Award result could not be verified. Refresh before retrying.');if(companyAdmin)setOffersKnown(false);}finally{mutationLock.current=false;setActionLoading(null);}
  };

  //  Reject bid

  const rejectBid = async (bidId: string) => {
    if(mutationLock.current)return;mutationLock.current=true;
    try {
    setActionError('');
    setActionLoading(bidId);
    const token = await getAccessToken();
    if (!token) {
      setActionError('Session expired. Please sign in again.');
      setActionLoading(null);
      return;
    }
    const res = await fetch(`/api/admin/bids/${bidId}/reject`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },signal:AbortSignal.timeout(15000),
    });
    const json = await res.json() as { error?: string };
    if (!res.ok) {
      setActionError(json.error ?? `Reject failed (${res.status}).`);
    } else {
      await loadBids();
    }
    }catch{setActionError('Rejection result could not be verified. Refresh before retrying.');}finally{mutationLock.current=false;setActionLoading(null);}
  };

  //  Render
  const allBids=jobGroups.flatMap(group=>group.bids);
  const metrics=receivedBidMetrics(allBids,companyId,bidsLoaded&&!loading&&!error&&allBids.length<1000,offersKnown?new Set(pendingOffers.keys()):null);
  const visibleGroups=companyAdmin?jobGroups.filter(group=>{const term=bidSearch.trim().toLowerCase();const match=!term||[group.jobId,group.jobPickup,group.jobDelivery,...group.bids.map(b=>b.carrierIdentity?.displayName)].some(v=>String(v??"").toLowerCase().includes(term));return match&&(bidFilter==="all"||(bidFilter==="pending"?offersKnown&&pendingOffers.has(group.jobId):group.bids.some(b=>b.bid_status===bidFilter)));}):jobGroups;
  return (
    <ProtectedRoute>
      <ReceivedBidsFrame companyAdmin={companyAdmin} metrics={metrics} loading={loading} busy={Boolean(actionLoading)} onRefresh={()=>void loadBids()} filter={bidFilter} onFilter={setBidFilter} search={bidSearch} onSearch={setBidSearch}>

          {/* Header */}


          {/* Banners */}
          {!isSupabaseConfigured ? <AlertBanner tone="warning">Supabase is not configured. Database features are disabled.</AlertBanner> : null}
          {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
          {actionError ? <AlertBanner tone="danger">{actionError}</AlertBanner> : null}
          {companyAdmin&&offersWarning&&<AlertBanner tone="warning">{offersWarning}</AlertBanner>}
          {companyAdmin&&notice&&<AlertBanner tone="success">{notice}</AlertBanner>}
          {review && <BookingConfirmationFullPage
            key={review.id}
            details={bookingOfferReviewDetails({
              id:review.job_id,pickup_location:review.pickup_location,delivery_location:review.delivery_location,
              pickup_datetime:review.pickup_datetime,vehicle_type:review.vehicle_type,
            },{
              company_id:review.bidder_company_id,bidder_driver_id:review.bidder_driver_id,
              bid_price_gbp:review.bid_price_gbp,amount:review.amount,currency:review.currency,
              message:review.message,companies:review.companies,
            },review.carrierIdentity?{
              displayName:review.carrierIdentity.displayName,
              companyName:review.carrierIdentity.companyName,
              personName:review.carrierIdentity.personName,
              memberId:review.carrierIdentity.memberId,
              businessPhone:review.carrierIdentity.businessPhone,
              driverAvailability:review.carrierIdentity.driverAvailability,
              driverVehicleType:review.carrierIdentity.driverVehicleType,
              driverVehicleTailLift:review.carrierIdentity.driverVehicleTailLift,
              driverVehiclePallets:review.carrierIdentity.driverVehiclePallets,
            }:null)}
            working={Boolean(actionLoading)}
            error={actionError}
            onCancel={()=>{setReview(null);setActionError('')}}
            onConfirm={()=>void acceptBid(review.id)}
          />}


          {/* Content */}
          {loading ? (
            <p role="status" className="p-6 text-muted-foreground">Loading bids...</p>
          ) : companyAdmin&&!bidsLoaded ? (<p role="status" className="p-6 text-muted-foreground">Received bids unavailable. Refresh to retry.</p>) : visibleGroups.length === 0 ? (
            <p role="status" className="p-6 text-muted-foreground">{jobGroups.length?"No postings match the filters. Choose another filter.":"No bids received yet. Publish loads to the exchange to start receiving bids."}</p>
          ) : (
            <div className="space-y-3">
              {visibleGroups.map((group) => (
                <JobBidGroup
                  key={group.jobId}
                  group={group}
                  actionLoading={actionLoading}
                  companyAdmin={companyAdmin} companyId={companyId} offersKnown={offersKnown} pendingOffer={pendingOffers.get(group.jobId)}
                  onAccept={(bidId)=>{const bid=group.bids.find(b=>b.id===bidId);if(!bid)return;if(companyAdmin&&!canAwardReceivedBid(bid,companyId,pendingOffers.has(group.jobId),offersKnown))return;setActionError('');setReview(bid)}}
                  onReject={rejectBid}
                />
              ))}
            </div>
          )}
        </ReceivedBidsFrame>
    </ProtectedRoute>
  );
}

function ReceivedBidsFrame({companyAdmin,metrics,loading,busy,onRefresh,filter,onFilter,search,onSearch,children}:{companyAdmin:boolean;metrics:ReturnType<typeof receivedBidMetrics>;loading:boolean;busy:boolean;onRefresh:()=>void;filter:string;onFilter:(v:string)=>void;search:string;onSearch:(v:string)=>void;children:React.ReactNode}){
 const kpi=(label:string,value:number|null,icon:typeof Package,id:string,tone:'primary'|'accent'|'warning'|'success'='primary')=><button type="button" aria-pressed={filter===id} className={'rounded-xl text-left '+(filter===id?'ring-2 ring-primary':'')} onClick={()=>onFilter(id)}><KpiCard label={label} value={value===null?null:String(value)} icon={icon} tone={tone}/></button>;
 return <ExchangeRegister title="Received Bids" description="Review carrier quotations on your exchange postings. An offer remains pending until the carrier accepts the booking." actions={<>{companyAdmin&&<a className={buttonVariants({variant:'secondary'})} href="/admin/exchange">My submitted quotes</a>}<Button variant="secondary" type="button" disabled={loading||busy} onClick={onRefresh}>{loading?'Refreshing...':'Refresh'}</Button></>} kpis={companyAdmin?<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
  {kpi('Postings with bids',metrics?.postings??null,Package,'all')}{kpi('Submitted bids',metrics?.submitted??null,Send,'submitted','accent')}{kpi('Awaiting carrier acceptance',metrics?.pending??null,Clock,'pending','warning')}{kpi('Accepted bids',metrics?.accepted??null,Award,'accepted','success')}
 </div>:null} filters={companyAdmin?<TableToolbar filters={[{value:'all',label:'All postings'},{value:'submitted',label:'Submitted'},{value:'pending',label:'Awaiting acceptance'},{value:'accepted',label:'Accepted'},{value:'rejected',label:'Rejected'}]} value={filter} onChange={onFilter} search={search} onSearch={onSearch} placeholder="Search received bids"><Button variant="secondary" onClick={()=>{onFilter('all');onSearch('')}}>Clear</Button></TableToolbar>:null}><div className="min-w-0 space-y-3 p-4">{children}</div></ExchangeRegister>;
}
//  JobBidGroup

function JobBidGroup({
  group,
  companyAdmin,companyId,offersKnown,pendingOffer,
  actionLoading,
  onAccept,
  onReject,
}: {
  group: JobGroup;
  companyAdmin:boolean;companyId:string|null;offersKnown:boolean;pendingOffer?:BuyerOffer;
  actionLoading: string | null;
  onAccept: (bidId: string) => void | Promise<void>;
  onReject: (bidId: string) => void | Promise<void>;
}) {
  const BIDS_PER_PAGE = 8;
  const [groupPage, setGroupPage] = useState(0);
  const isAwarded = !!group.awardedCarrierCompanyId;
  const awardedBid = isAwarded
    ? group.bids.find(
        (b) =>
          b.bidder_company_id === group.awardedCarrierCompanyId &&
          b.bid_status === 'accepted',
      )
    : null;
  useEffect(() => {
    setGroupPage(0);
  }, [group.jobId, group.bids.length]);
  const totalGroupPages = Math.max(1, Math.ceil(group.bids.length / BIDS_PER_PAGE));
  const safeGroupPage = Math.min(groupPage, totalGroupPages - 1);
  const visibleBids = group.bids.slice(safeGroupPage * BIDS_PER_PAGE, (safeGroupPage + 1) * BIDS_PER_PAGE);

  return (
    <Panel title={(group.jobPickup||"-")+" to "+(group.jobDelivery||"-")} description={[group.jobVehicle?VEHICLE_LABEL[group.jobVehicle]??group.jobVehicle:"Vehicle TBC",group.jobPickupDate?"Pickup: "+fmtDate(group.jobPickupDate):"",group.exchangeVisibility,group.jobId.slice(0,8)].filter(Boolean).join(" · ")} actions={companyAdmin&&pendingOffer&&!isAwarded?<StatusBadge tone="warning">Awaiting carrier acceptance</StatusBadge>:isAwarded?<StatusBadge tone="success">Awarded{awardedBid?.companies?.name?" - "+awardedBid.companies.name:""}</StatusBadge>:<StatusBadge tone="warning">{group.bids.filter(b=>b.bid_status==="submitted").length} submitted bids</StatusBadge>}>
      {/* Bids table */}
      <div className="min-w-0">
        <DataTable<BidWithJob>
          columns={[
            {
              key: 'carrier',
              header: 'Carrier',
              cell: (bid) => <>
                <strong>{bid.carrierIdentity?.displayName || 'Carrier profile incomplete'}</strong>
                {bid.carrierIdentity?.companyName && bid.carrierIdentity.personName ? <div className="text-xs text-muted-foreground">{bid.carrierIdentity.personName}</div> : null}
                {bid.carrierIdentity?.companyType ? <div className="text-xs text-muted-foreground" style={{ textTransform: 'capitalize' }}>{bid.carrierIdentity.companyType.replaceAll('_', ' ')}</div> : null}
              </>,
            },
            {
              key: 'amount',
              header: 'Amount',
              align: 'right',
              cell: (bid) => {
                if(companyAdmin)return <strong>{receivedBidPrice(bid)?.label??'Price not supplied'}</strong>;
                const amount = resolveBidAmountGbp(bid);
                return <strong>{amount == null ? '-' : `GBP ${amount.toFixed(2)}`} <span className="text-xs text-muted-foreground" style={{ display: 'inline' }}>{bid.currency}</span></strong>;
              },
            },
            { key: 'message', header: 'Message', cell: (bid) => bid.message || '—' },
            { key: 'status', header: 'Status', cell: (bid) => <StatusBadge tone={bid.bid_status==="accepted"?"success":bid.bid_status==="rejected"?"danger":"warning"}>{companyAdmin&&pendingOffer?.bid_id===bid.id?"Awaiting carrier acceptance":bid.bid_status}</StatusBadge> },
            { key: 'submitted', header: 'Submitted', cell: (bid) => fmtDate(bid.created_at) },
            {
              key: 'actions',
              header: 'Actions',

              align: 'right',
              cell: (bid) => {
                const isActioning = actionLoading === bid.id;
                const canAccept = companyAdmin?canAwardReceivedBid(bid,companyId,Boolean(pendingOffer),offersKnown):!isAwarded && bid.bid_status === 'submitted';
                const canReject = bid.bid_status === 'submitted'&&(!companyAdmin||(!pendingOffer&&offersKnown&&!isAwarded));
                return <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
                  {canAccept ? <Button variant="positive" disabled={companyAdmin?Boolean(actionLoading):isActioning} title="Accept this bid and award the job to this carrier" onClick={() => void onAccept(bid.id)}>{isActioning ? '...' : 'Review offer'}</Button> : null}
                  {canReject ? <Button variant="danger" disabled={companyAdmin?Boolean(actionLoading):isActioning} title="Reject this bid" onClick={() => void onReject(bid.id)}>{isActioning ? '...' : 'Reject'}</Button> : null}
                  {companyAdmin&&bid.bid_status==='submitted'&&!isAwarded&&!pendingOffer&&offersKnown&&!awardCurrencyVerified(bid)?<span className="text-xs text-muted-foreground">Award unavailable: currency verification required.</span>:null}
                  {!canAccept && !canReject ? <span className="text-xs text-muted-foreground">—</span> : null}
                </div>;
              },
            },
          ]}
          rows={visibleBids}
          rowKey={(bid) => bid.id} pageSize={BIDS_PER_PAGE}
          emptyTitle="No bids in this page."
        />
      </div>
      {group.bids.length > BIDS_PER_PAGE && (
        <div style={{ minHeight: 'var(--ws-meta-h, 22px)', borderTop: '1px solid var(--ws-border-soft, #e2e7ed)', padding: '4px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--ws-font-meta, 11px)', color: '#64748b' }}>
          <span>
            Showing {safeGroupPage * BIDS_PER_PAGE + 1}-{Math.min((safeGroupPage + 1) * BIDS_PER_PAGE, group.bids.length)} of {group.bids.length}
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            <Button variant="secondary" onClick={() => setGroupPage((prev) => Math.max(prev - 1, 0))} disabled={safeGroupPage === 0}>Previous</Button>
            <Button variant="secondary" onClick={() => setGroupPage((prev) => Math.min(prev + 1, totalGroupPages - 1))} disabled={safeGroupPage >= totalGroupPages - 1}>Next</Button>
          </div>
        </div>
      )}
    </Panel>
  );
}
