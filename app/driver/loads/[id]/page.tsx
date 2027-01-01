'use client';

import WorkspaceRestrictionBanner from '../../../components/workspace/WorkspaceRestrictionBanner';
import { WORKSPACE_READINESS_CHANGED } from '../../../../lib/workspaceReadiness';

import { use, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../../components/ProtectedRoute';
import { supabase, isSupabaseConfigured } from '../../../../lib/supabaseClient';
import { MemberIdentityLink } from '../../../components/workspace/MemberProfile';
import { ActionButton, EmptyState } from '../../../components/workspace/WorkspaceUI';
import QuotePublicRouteMap from '../../../components/workspace/QuotePublicRouteMap';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import { Button } from '../../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../../components/workspace/hercules/original/components/ui/input';
import MarketplaceQuoteModal, { type MarketplaceQuoteSubmitPayload } from '../../_components/MarketplaceQuoteModal';

type MarketplaceLoad = {
  route_stops?: {sequence:number;stop_type:string;area:string;window_start:string|null;window_end:string|null}[];
  id: string;
  company_id: string;
  status: string;
  pickup_area: string;
  pickup_postcode_area: string | null;
  pickup_datetime: string | null;
  pickup_time_slot: string | null;
  delivery_area: string;
  delivery_postcode_area: string | null;
  delivery_datetime: string | null;
  delivery_time_slot: string | null;
  pickup_country_code: string | null;
  delivery_country_code: string | null;
  vehicle_type: string | null;
  requested_vehicle_type: string | null;
  requested_vehicle_label: string | null;
  cargo_type: string | null;
  requested_cargo_label: string | null;
  weight_kg: number | null;
  pallets: number | null;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  cargo_value_gbp: number | null;
  pallet_type: string | null;
  pallet_stackable: boolean | null;
  collection_forklift_available: boolean | null;
  collection_tail_lift_required: boolean | null;
  collection_handball_required: boolean | null;
  delivery_forklift_available: boolean | null;
  delivery_tail_lift_required: boolean | null;
  delivery_handball_required: boolean | null;
  handling_requirements: string[];
  service_mode: string | null;
  direct_delivery_required: boolean;
  distance_miles: number | null;
  distance_minutes: number | null;
  distance_to_pickup_miles: number | null;
  pickup_eta_minutes: number | null;
  is_fixed_price: boolean;
  budget_amount: number | null;
  currency: string;
  exchange_posted_at: string | null;
  hard_copy_pod: string | null;
  pod_required: boolean | null;
  payment_terms: string | null;
  public_quote_notes: string | null;
  member: {
    companyId: string;
    name: string;
    memberId: string | null;
    phone: string | null;
    memberType: string | null;
    memberSince: string | null;
    postedBy: string | null;
  };
  myBid: {
    status: string | null;
    amount: number | null;
    message: string | null;
  } | null;
};

const money = (value: number | null, currency = 'GBP') =>
  value == null
    ? 'Quote required'
    : new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(value);

const formatDT = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('en-GB', { timeZone:'Europe/London',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false })
    : 'TBC';

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : 'Not supplied';

function dimensions(load: MarketplaceLoad) {
  const values = [load.length_cm, load.width_cm, load.height_cm];
  if (values.every((value) => value == null)) return 'Not supplied';
  return values.map((value) => value == null ? '—' : `${value}`).join(' × ') + ' cm';
}

export default function LoadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [load, setLoad] = useState<MarketplaceLoad | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [bidAmount, setBidAmount] = useState('');
  const [bidMessage, setBidMessage] = useState('');
  const [bidLoading, setBidLoading] = useState(false);
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [showMap,setShowMap]=useState(false);
  const [feedback,setFeedback]=useState<{companyId:string;state:'available'|'unavailable';count?:number;averageRating?:number;deliveredPromptlyPercent?:number;wouldUseAgainPercent?:number}|null>(null);
  const [costPerMile,setCostPerMile]=useState("");
  const [extraMiles,setExtraMiles]=useState("");
  const [extraCosts,setExtraCosts]=useState("");
  const [estimate,setEstimate]=useState("");

  const getAccessToken = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    return sessionData.session?.access_token ?? null;
  }, []);

  const fetchLoad = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setError('Service temporarily unavailable.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const token = await getAccessToken();
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch(`/api/driver/marketplace/loads?id=${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => ({}))) as { load?: MarketplaceLoad; error?: string };
      if (!response.ok || !payload.load) throw new Error(payload.error || 'This load is no longer available on the marketplace.');
      setLoad(payload.load);
      if (payload.load.budget_amount != null && payload.load.budget_amount > 0) setBidAmount(String(payload.load.budget_amount));
      else setBidAmount('');
    } catch (reason) {
      setLoad(null);
      setError(reason instanceof Error ? reason.message : 'Unable to load this marketplace listing.');
    } finally {
      setLoading(false);
    }
  }, [getAccessToken, id]);

  useEffect(() => { void fetchLoad(); }, [fetchLoad]);
  const memberId = load?.member.companyId;
  useEffect(() => {
    if (!memberId) return;
    const abort = new AbortController();
    async function readFeedback() {
      try {
        const token = await getAccessToken();
        if (!token || !memberId) throw new Error('Member feedback unavailable');
        const response = await fetch('/api/member-profile/'+encodeURIComponent(memberId), {headers:{Authorization:'Bearer '+token},cache:'no-store',signal:abort.signal});
        if (!response.ok) throw new Error('Member feedback unavailable');
        const data = await response.json();
        const f = data.member?.feedbackLast90Days;
        if (data.member?.companyId !== memberId || !f || !Number.isInteger(f.count) || f.count < 0) throw new Error('Member feedback unverified');
        const metric = (v:unknown,max:number) => typeof v==='number' && Number.isFinite(v) && v>=0 && v<=max ? v : undefined;
        if (!abort.signal.aborted) setFeedback({companyId:memberId,state:'available',count:f.count,averageRating:metric(f.averageRating,5),deliveredPromptlyPercent:metric(f.deliveredPromptlyPercent,100),wouldUseAgainPercent:metric(f.wouldUseAgainPercent,100)});
      } catch {
        if (!abort.signal.aborted && memberId) setFeedback({companyId:memberId,state:'unavailable'});
      }
    }
    void readFeedback();
    return () => abort.abort();
  }, [memberId,getAccessToken]);

  const handleBidSubmit = async (quote: MarketplaceQuoteSubmitPayload) => {
    if (bidLoading) return;
    const amount = quote.totalAmount;
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid quote amount greater than £0.');
      return;
    }

    setBidLoading(true);
    setError('');
    setSuccess('');
    try {
      const token = await getAccessToken();
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch('/api/driver/bids', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jobId: id,
          amount,
          baseAmount: quote.baseAmount,
          additionalExtrasGbp: quote.additionalExtrasGbp,
          collectWithinMinutes: quote.collectWithinMinutes,
          message: quote.message,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; denialReasons?: string[] };
      if (!response.ok) { window.dispatchEvent(new Event(WORKSPACE_READINESS_CHANGED)); throw new Error(payload.error || 'Your quote could not be submitted.'); }
      setSuccess('Quote submitted successfully. The posting member will review it.');
      setBidMessage('');
      setQuoteModalOpen(false);
      await fetchLoad();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your quote could not be submitted.');
    } finally {
      setBidLoading(false);
    }
  };

  const hasProposedPrice = Boolean(load?.budget_amount != null && load.budget_amount > 0);

  const areaLabel = (town:string, postcode:string|null) => [town,postcode].filter(Boolean).filter((v,i,a)=>i===0 || !String(a[0]).toUpperCase().endsWith(String(v).toUpperCase())).join(", ");
  const stops = load?.route_stops ?? [];
  const panel = {border:"1px solid #E5E7EB",borderRadius:6,padding:12,background:"#FFFFFF"};
  const field = (name:string,value:React.ReactNode) => <div className="flex flex-col gap-1 text-sm [&>span]:text-muted-foreground [&>strong]:break-words"><span>{name}</span><strong>{value}</strong></div>;
  const yn = (v:boolean|null)=>v==null?"Not supplied":v?"Yes":"No";
  const routeLabel = stops.length>2 ? (stops.filter(s=>s.stop_type==="collection").length>1?"Multi-Stop / ":"Multi-Drop / ") : "";
  const serviceLabel = load?.service_mode?.replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase()) ?? (load?.direct_delivery_required?"Direct":"On Demand");
  const journey = load ? (stops.length ? stops.map((v,i)=>({label:v.stop_type==="collection"?"Collection":i===stops.length-1?"Final delivery":"Intermediate delivery",area:i===0?areaLabel(load.pickup_area,load.pickup_postcode_area):i===stops.length-1?areaLabel(load.delivery_area,load.delivery_postcode_area):v.area,when:v.window_start?formatDT(v.window_start)+(v.window_end?" - "+formatDT(v.window_end):""):i===stops.length-1?(load.delivery_time_slot??"Time not specified"):"Time not specified"})):[{label:"Collection",area:areaLabel(load.pickup_area,load.pickup_postcode_area),when:[formatDT(load.pickup_datetime),load.pickup_time_slot].filter(Boolean).join(" / ")},{label:"Final delivery",area:areaLabel(load.delivery_area,load.delivery_postcode_area),when:[formatDT(load.delivery_datetime),load.delivery_time_slot].filter(Boolean).join(" / ")}]):[];
  const mapsParams = new URLSearchParams({api:"1",origin:journey[0]?.area??"",destination:journey.at(-1)?.area??"",travelmode:"driving"});
  if(journey.length>2)mapsParams.set("waypoints",journey.slice(1,-1).map(v=>v.area).join("|"));
  const miles = (load?.distance_miles??0)+Number(extraMiles);
  const costs = miles*Number(costPerMile)+Number(extraCosts);
  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <PageContainer><PageHeader registerHeader title="Marketplace load" description="Pre-award marketplace view; exact execution details protected." />
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground" style={{ justifyContent: 'space-between' }}><span><Button variant="secondary" type="button" onClick={() => router.back()}>← Back to Loads</Button></span><span>Pre-award marketplace view · exact execution details protected</span></div>
          {error && <div role="alert" style={{ minHeight: 32, display: 'flex', alignItems: 'center', padding: '6px 10px', border: '1px solid #fecaca', borderRadius: 4, background: '#fef2f2', color: '#b91c1c', fontSize: 12, fontWeight: 700 }}>{error}</div>}
          {error && <WorkspaceRestrictionBanner operation="quote" inline />}
          {success && <div style={{ minHeight: 32, display: 'flex', alignItems: 'center', padding: '6px 10px', border: '1px solid #bbf7d0', borderRadius: 4, background: '#ecfdf3', color: '#166534', fontSize: 12, fontWeight: 700 }}>{success}</div>}

          {loading ? <div className="rounded-xl border bg-card p-4"><EmptyState compact title="Loading marketplace load…" /></div> : load ? (
            <article className="min-w-0" data-state={load.myBid?.status ? 'quoted' : 'open'}>
              <div className="grid min-w-0 gap-4">
                <section className="rounded-xl border bg-card p-4">
                  <header className="flex flex-wrap items-center justify-between gap-3 pb-3">
                    <h2>{load.member.name}</h2>
                    <div className="flex flex-wrap items-center gap-2 text-sm [&>small]:text-muted-foreground"><b>{routeLabel+serviceLabel}</b><span>{load.requested_vehicle_label??load.requested_vehicle_type??load.vehicle_type??'Vehicle not supplied'}</span><small>{load.exchange_posted_at?'@ '+formatDT(load.exchange_posted_at):''}</small></div>
                    <small>XDL-{load.id.slice(0,8).toUpperCase()}</small>
                  </header>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {journey.map((v,i)=><div className="flex items-start gap-3 rounded-lg border p-3 text-sm [&>div]:flex [&>div]:flex-col [&_span]:text-muted-foreground" key={i}><i className={i===journey.length-1?'mt-1 size-3 shrink-0 rounded-full bg-green-600':'mt-1 size-3 shrink-0 rounded-full bg-primary'} aria-hidden="true"/><div><strong>{v.area.toUpperCase()}</strong><span>{v.when}</span></div></div>)}
                  </div>
                  {field('Vehicle',load.requested_vehicle_label??load.requested_vehicle_type??load.vehicle_type??'Not supplied')}
                  {field('Job Distance',load.distance_miles==null?'Not supplied':load.distance_miles.toFixed(2)+' miles'+(load.distance_minutes!=null?' ('+load.distance_minutes+' min)':''))}
                  {load.requested_cargo_label||load.cargo_type?field('Cargo',load.requested_cargo_label??load.cargo_type):null}
                  {load.weight_kg!=null&&field('Weight',load.weight_kg+' kg')}
                  {load.pallets!=null&&field('Pallets',load.pallets)}
                  {load.pallet_type&&field('Packaging',load.pallet_type)}
                  <div className="flex flex-wrap items-center gap-2"><Button variant="secondary" type="button" onClick={()=>setShowMap(v=>!v)}>{showMap?'Hide map':'View on Map'}</Button></div>
                  {showMap&&<div className="mt-3 space-y-2 text-sm [&_a]:font-semibold [&_a]:text-primary"><p>Approximate public postcode areas only.</p><QuotePublicRouteMap stops={journey}/><a href={'https://www.google.com/maps/dir/?'+mapsParams.toString()} target="_blank" rel="noreferrer">Open Google Maps</a></div>}
                </section>
                <section className="rounded-xl border bg-card p-4">
                  {field('Customer',<MemberIdentityLink companyId={load.member.companyId}>{load.member.name}{load.member.memberId&&<><br/>({load.member.memberId})</>}</MemberIdentityLink>)}
                  {field('Terms',load.payment_terms??'Not supplied')}
                  {load.member.phone&&/^\+?[0-9 ()-]{7,25}$/.test(load.member.phone)&&field('Tel:',<a href={'tel:'+load.member.phone.replace(/[ ()-]/g,'')}>{load.member.phone} · Call</a>)}
                  <details className="space-y-3 [&>summary]:cursor-pointer [&>summary]:font-semibold"><summary>Member information</summary>
                    {field('Member type',load.member.memberType??'Not supplied')}{field('Member since',formatDate(load.member.memberSince))}{field('Posted by',load.member.postedBy??'Not supplied')}
                    {field('To Collection',load.distance_to_pickup_miles==null?'Not available':load.distance_to_pickup_miles+' mi / '+(load.pickup_eta_minutes??'Unknown')+' min')}
                  </details>
                </section>
                <section className="rounded-xl border bg-card p-4">{field('Notes',load.public_quote_notes?.trim()||'No additional public instructions supplied.')}</section>
                <section className="rounded-xl border bg-card p-4">
                  <h3 className="mb-3 text-sm font-semibold">Feedback (Last 90 days)</h3>
                  {feedback?.companyId!==load.member.companyId ? <p role="status" className="text-xs text-muted-foreground">Loading member feedback...</p> : feedback.state==='unavailable' ? <p role="status" className="text-xs text-muted-foreground">Member feedback could not be verified.</p> : <>
                    {field('Verified records',feedback.count)}
                    {feedback.averageRating!=null&&field('Average rating',feedback.averageRating+' / 5')}
                    {feedback.deliveredPromptlyPercent!=null&&field('Prompt delivery',feedback.deliveredPromptlyPercent+'%')}
                    {feedback.wouldUseAgainPercent!=null&&field('Would use again',feedback.wouldUseAgainPercent+'%')}
                  </>}
                  <MemberIdentityLink companyId={load.member.companyId} title="View verified member feedback">View member profile and feedback</MemberIdentityLink>
                </section>
                <details className="space-y-3 rounded-xl border bg-card p-4 [&>summary]:cursor-pointer [&>summary]:font-semibold"><summary>Additional commercial &amp; freight requirements</summary>
                  {field('Collection timing',load.pickup_time_slot??'Not supplied')}{field('Delivery timing',load.delivery_time_slot??'Not supplied')}
                  {field('Dimensions',dimensions(load))}{field('Cargo value',load.cargo_value_gbp==null?'Not supplied':money(load.cargo_value_gbp))}{field('Stackable',yn(load.pallet_stackable))}
                  {field('Pricing',load.is_fixed_price?'Fixed price':hasProposedPrice?'Proposed rate':'Quote required')}
                  {hasProposedPrice&&field('Guide',money(load.budget_amount,load.currency))}
                  {field('Digital POD','Required for every job')}{field('Hard-copy POD',load.hard_copy_pod??'No additional requirement')}
                  {field('Collection forklift',yn(load.collection_forklift_available))}{field('Collection tail lift',yn(load.collection_tail_lift_required))}{field('Collection handball',yn(load.collection_handball_required))}
                  {field('Delivery forklift',yn(load.delivery_forklift_available))}{field('Delivery tail lift',yn(load.delivery_tail_lift_required))}{field('Delivery handball',yn(load.delivery_handball_required))}
                  {field('Public requirements',load.handling_requirements.join(' / ')||'Not supplied')}
                </details>
                <details className="space-y-3 rounded-xl border bg-card p-4 [&>summary]:cursor-pointer [&>summary]:font-semibold"><summary>Private quote calculator</summary><section style={panel}><h3>Quote Preparation Calculator</h3><p>Private estimate only. Not shared or submitted.</p>{([{name:'Operating cost (?/mile)',value:costPerMile,set:setCostPerMile},{name:'Empty mileage',value:extraMiles,set:setExtraMiles},{name:'Additional costs (?)',value:extraCosts,set:setExtraCosts},{name:'Proposed quote (?)',value:estimate,set:setEstimate}]).map(f=><label key={f.name} style={{display:'flex',justifyContent:'space-between',gap:8,margin:'8px 0'}}>{f.name}<Input type="number" min="0" step="any" value={f.value} onChange={e=>f.set(e.target.value)} className="w-28"/></label>)}{load.distance_miles!=null&&costPerMile!==''&&[costPerMile,extraMiles,extraCosts,estimate].every(v=>Number.isFinite(Number(v))&&Number(v)>=0)&&<>{field('Total mileage',miles.toFixed(1)+' mi')}{field('Estimated costs',money(costs))}{estimate!==''&&field('Estimated margin',money(Number(estimate)-costs))}</>}</section></details>
                <p className="text-xs text-muted-foreground">Exact execution details are protected until authorised allocation.</p>
                {load.myBid ? <div style={{ padding: 8, border: '1px solid #bae6fd', borderRadius: 4, background: '#f0f9ff', color: '#0369a1', fontSize: 12 }}><strong>Quote already submitted</strong><div style={{ marginTop: 3 }}>Amount: {money(load.myBid.amount)} · Status: {load.myBid.status ?? 'submitted'}</div>{load.myBid.message && <div style={{ marginTop: 3 }}>Message: {load.myBid.message}</div>}</div> : (
                  <div className="flex flex-wrap gap-2">
                    {hasProposedPrice ? <ActionButton tone="success" disabled={bidLoading} onClick={() => { setBidAmount(String(load.budget_amount ?? '')); setQuoteModalOpen(true); }}>{`Accept proposed price (${money(load.budget_amount, load.currency)})`}</ActionButton> : null}
                    <ActionButton tone="success" disabled={bidLoading} onClick={() => setQuoteModalOpen(true)}>Quote Now</ActionButton>
                  </div>
                )}
              </div>
            </article>
          ) : null}
          <MarketplaceQuoteModal
            target={load && quoteModalOpen ? {
              id: load.id,
              reference: "XDL-" + load.id.slice(0,8).toUpperCase(),
              distanceMiles: load.distance_miles, durationMinutes: load.distance_minutes,
              stops: (load.route_stops ?? []).map((s,i,all)=>({label:s.stop_type==="collection"?"Collection":"Delivery",area:i===0?[load.pickup_area,load.pickup_postcode_area].filter(Boolean).join(", "):i===all.length-1?[load.delivery_area,load.delivery_postcode_area].filter(Boolean).join(", "):s.area,when:s.window_start?formatDT(s.window_start)+(s.window_end?" - "+formatDT(s.window_end):""):"Time not specified"})),
              pallets: load.pallets, weight: load.weight_kg != null ? load.weight_kg+" kg" : null, dimensions: dimensions(load), cargo: load.requested_cargo_label ?? load.cargo_type,
              service: ((load.route_stops?.length ?? 0)>2 ? ((load.route_stops ?? []).filter(s=>s.stop_type==="collection").length>1?"Multi-stop / ":"Multi-drop / "):"")+(load.service_mode?.replace(/_/g," ")??"On Demand"),
              notes:load.public_quote_notes,paymentTerms:load.payment_terms,hardPod:load.hard_copy_pod,
              memberName: load.member.name,
              companyId: load.company_id, memberCode: load.member.memberId,
              pickup: `${load.pickup_area}${load.pickup_postcode_area ? `, ${load.pickup_postcode_area}` : ''}`,
              delivery: `${load.delivery_area}${load.delivery_postcode_area ? `, ${load.delivery_postcode_area}` : ''}`,
              pickupAt: load.pickup_datetime,
              deliveryAt: load.delivery_datetime,
              vehicle: load.requested_vehicle_label
                ?? load.requested_vehicle_type?.replace(/_/g, ' ')
                ?? load.vehicle_type?.replace(/_/g, ' ')
                ?? 'Vehicle not specified',
            } : null}
            amount={bidAmount}
            message={bidMessage}
            working={bidLoading}
            error={error}
            onAmountChange={setBidAmount}
            onMessageChange={setBidMessage}
            onSubmit={(payload) => void handleBidSubmit(payload)}
            onClose={() => {
              if (!bidLoading) {
                setQuoteModalOpen(false);
                setBidMessage('');
              }
            }}
          />
        </div>
      </PageContainer>
    </ProtectedRoute>
  );
}
