'use client';

import { use, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { workspaceJobPresentationStatus } from '../../../../lib/jobs/workspaceJobStage';
import { supabase } from '../../../../lib/supabaseClient';
import { bookingPaymentObligationRequestBody } from '../../../../lib/legal/paymentObligationClient';
import BookingConfirmationFullPage from '../../quotes/BookingConfirmationFullPage';
import { bookingOfferReviewDetails } from '../../quotes/bookingOfferReviewDetails';
import JobLiveTrackingPanel from '../../../components/tracking/JobLiveTrackingPanel';
import { CompanyJobSheetPanel } from '../../../components/workspace/CompanyJobSheetPanel';
import DriverInstructionPanel from '../../../components/workspace/DriverInstructionPanel';
import { MemberIdentityLink } from '../../../components/workspace/MemberProfile';
import { useCompanyWorkspaceData } from '../../../components/workspace/useCompanyWorkspaceData';
import type { OwnerEditCapabilities } from '../../../components/workspace/JobOwnerEditForm';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import DataTable, { type Column } from '../../../components/workspace/hercules/original/components/data-table';
import StatusBadge from '../../../components/workspace/hercules/original/components/status-badge';
import { Button } from '../../../components/workspace/hercules/original/components/ui/button';
import { Alert } from '../../../components/workspace/hercules/original/components/ui/alert';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';

const money = (value: number | null | undefined, currency = 'GBP') =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(value)
    : 'Not supplied';

const when = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';

const quoteAmount = (bid: { bid_price_gbp?: number | string | null; amount?: number | string | null }) => {
  const value = Number(bid.bid_price_gbp ?? bid.amount ?? 0);
  return Number.isFinite(value) && value > 0 ? value : null;
};

export default function CustomerBookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const data = useCompanyWorkspaceData();
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [ownerCapabilities, setOwnerCapabilities] = useState<OwnerEditCapabilities | null>(null);
  const [awardReview, setAwardReview] = useState<{bidId:string;details:import('../../quotes/BookingConfirmationFullPage').BookingConfirmationDetails}|null>(null);
  const [deleteArmed, setDeleteArmed] = useState(false);

  const job = data.jobs.find((row) => row.id === id) ?? null;
  const quotes = useMemo(
    () => data.bids
      .filter((bid) => bid.job_id === id && bid.status === 'submitted')
      .sort((a, b) => Number(a.bid_price_gbp ?? a.amount ?? 0) - Number(b.bid_price_gbp ?? b.amount ?? 0)),
    [data.bids, id],
  );
  const lowestQuote = useMemo(() => quotes.map(quoteAmount).filter((value): value is number => value != null)[0] ?? null, [quotes]);
  const invoice = data.invoices.find((row) => row.job_id === id) ?? null;

  useEffect(() => {
    let cancelled = false;
    const loadCapabilities = async () => {
      try {
        const { data: session } = await supabase.auth.getSession();
        const token = session.session?.access_token;
        if (!token) return;
        const response = await fetch(`/api/workspace/jobs/${encodeURIComponent(id)}/owner`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!response.ok) return;
        const payload = await response.json().catch(() => ({})) as { job?: { capabilities?: OwnerEditCapabilities } };
        if (!cancelled) setOwnerCapabilities(payload.job?.capabilities ?? null);
      } catch {
        if (!cancelled) setOwnerCapabilities(null);
      }
    };
    void loadCapabilities();
    return () => { cancelled = true; };
  }, [id]);

  const award = async (bidId: string) => {
    setWorking(bidId);
    setMessage('');
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch(`/api/customer/bids/${bidId}/award`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: bookingPaymentObligationRequestBody,
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'The quote could not be awarded.');
      setAwardReview(null);
      setMessage('Booking offer sent - awaiting carrier acceptance.');
      setDeleteArmed(false);
      await data.refresh();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'The quote could not be awarded.');
    } finally {
      setWorking(null);
    }
  };

  const deleteLoad = async () => {
    setWorking('delete');
    setMessage('');
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch(`/api/workspace/jobs/${encodeURIComponent(id)}/owner`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'The load could not be deleted.');
      router.push('/customer/loads');
      router.refresh();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'The load could not be deleted.');
      setDeleteArmed(false);
    } finally {
      setWorking(null);
    }
  };

  const presentationStatus = job ? workspaceJobPresentationStatus(job) : null;

  const columns:Column<(typeof quotes)[number]>[]=[
    {key:'carrier',header:'Carrier / member',cell:bid=><div><strong><MemberIdentityLink companyId={bid.company_id}>{bid.companies?.name??'Carrier'}</MemberIdentityLink></strong><p className="text-xs text-muted-foreground">Open member profile before award</p></div>},
    {key:'price',header:'Quote',align:'right',cell:bid=><strong>{money(quoteAmount(bid),bid.currency??'GBP')}</strong>,sortValue:bid=>quoteAmount(bid)},
    {key:'comparison',header:'Price comparison',cell:bid=>{const amount=quoteAmount(bid);const delta=amount!=null&&lowestQuote!=null?amount-lowestQuote:null;return delta===0?<StatusBadge tone="success">Lowest visible price</StatusBadge>:delta!=null?<div><strong>+{money(delta,bid.currency??'GBP')}</strong><p className="text-xs text-muted-foreground">vs lowest visible quote</p></div>:<span className="text-muted-foreground">Comparison unavailable</span>;}},
    {key:'message',header:'Message / terms',cell:bid=>bid.message??'No message supplied'},
    {key:'date',header:'Submitted',cell:bid=>when(bid.created_at),sortValue:bid=>bid.created_at},
    {key:'decision',header:'Decision',cell:bid=><Button size="sm" variant="positive" disabled={working===bid.id} onClick={()=>job&&setAwardReview({bidId:bid.id,details:bookingOfferReviewDetails(job,bid)})}>{working===bid.id?'Awarding...':'Award / Book'}</Button>}
  ];
  return <div className="hercules-original-surface"><PageContainer>
    {awardReview&&<BookingConfirmationFullPage key={awardReview.bidId} details={awardReview.details} error={message} working={working===awardReview.bidId} onCancel={()=>setAwardReview(null)} onConfirm={()=>void award(awardReview.bidId)}/>}
    <PageHeader eyebrow="Customer booking" title={job?'XDrive XDL-'+job.id.slice(0,8).toUpperCase():'Booking detail'} description="The authoritative customer-side transport record from quote through signed delivery." actions={<>
      <Button variant="secondary" onClick={()=>router.push('/customer/bookings')}>Back to Bookings</Button>
      {ownerCapabilities?.canEdit&&job&&<Button variant="secondary" onClick={()=>router.push('/customer/jobs/'+job.id+'/edit')}>Edit Job</Button>}
      {ownerCapabilities?.canDelete&&job&&<Button variant="danger" disabled={working==='delete'} onClick={()=>setDeleteArmed(true)}>Delete Load</Button>}
      {quotes.length>0&&<Button variant="secondary" onClick={()=>router.push('/customer/quotes')}>Quotes awaiting decision ({quotes.length})</Button>}
      {invoice&&<Button onClick={()=>router.push('/customer/invoices/'+invoice.id)}>Open invoice</Button>}
    </>}/>
    {data.error&&<Alert variant="destructive">{data.error}</Alert>}{message&&<Alert role="status">{message}</Alert>}
    {deleteArmed&&job&&<Panel title={'Delete XDL-'+job.id.slice(0,8).toUpperCase()+' permanently?'} description="This is allowed only while the load is unawarded, unallocated and has no protected quote, POD, invoice or execution history." bodyClassName="flex flex-wrap gap-2 p-4"><Button variant="secondary" disabled={working==='delete'} onClick={()=>setDeleteArmed(false)}>Keep Load</Button><Button variant="danger" disabled={working==='delete'} onClick={()=>void deleteLoad()}>{working==='delete'?'Deleting...':'Confirm Delete'}</Button></Panel>}
    {data.loading&&!job?<Panel bodyClassName="p-4"><p role="status">Loading booking...</p></Panel>:!job?<Panel title="Booking not found" description="This transport record is not available in the current customer workspace." bodyClassName="p-4"><Button variant="secondary" onClick={()=>router.push('/customer/bookings')}>Back to Bookings</Button></Panel>:<>
      <Panel bodyClassName="flex flex-wrap items-center justify-between gap-2 p-4"><strong>{job.pickup_postcode??job.pickup_location??'Collection'} to {job.delivery_postcode??job.delivery_location??'Delivery'}</strong><span className="text-sm">Pickup {when(job.pickup_datetime)} <StatusBadge tone="neutral">{presentationStatus??'unknown'}</StatusBadge></span></Panel>
      {job.awarded_carrier_company_id&&<JobLiveTrackingPanel jobId={job.id}/>}
      {!job.awarded_carrier_company_id&&quotes.length>0&&<Panel title="Compare carrier quotes" description="Price, member identity, quote message and submission time are verified fields. Reputation and live ETA are not supplied by this quote projection."><DataTable rows={quotes} columns={columns} rowKey={bid=>bid.id}/></Panel>}
      {!job.awarded_carrier_company_id&&quotes.length===0&&<Alert>This load has not been awarded yet. The full customer-owned job record remains visible here, while carriers see only the quote-safe Marketplace projection.</Alert>}
      <DriverInstructionPanel jobId={job.id}/>
      <Panel title={job.awarded_carrier_company_id?'Booking / Order':'Customer job record'} description={job.awarded_carrier_company_id?'Awarded booking details and execution evidence.':'Customer-owned job details before carrier award.'}><CompanyJobSheetPanel jobId={job.id} mode="customer"/></Panel>
    </>}
  </PageContainer></div>;
}