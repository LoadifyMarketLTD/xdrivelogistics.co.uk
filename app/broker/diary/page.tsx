'use client';
import HerculesDiary from '../../components/workspace/hercules/diary';
import OriginalPageHeader from "../../components/workspace/hercules/original/components/page-header";
import OriginalPageContainer from "../../components/workspace/hercules/original/components/page-container";
import { Input } from "../../components/workspace/hercules/original/components/ui/input";
import { NativeSelect, NativeSelectOption } from "../../components/workspace/hercules/original/components/ui/native-select";


import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../components/AuthContext';
import { CompanyJobSheetPanel, type JobSheetTab } from '../../components/workspace/CompanyJobSheetPanel';
import { MemberIdentityLink } from '../../components/workspace/MemberProfile';
import { useCompanyWorkspaceData, type WorkspaceJob } from '../../components/workspace/useCompanyWorkspaceData';
import HerculesDiaryBooking, { DIARY_JOB_SHEET_TABS, DiaryFact, HerculesDiaryActions } from '../../components/workspace/hercules/diary-booking';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import { ActionButton, EmptyState, WorkspaceDialog } from '../../components/workspace/WorkspaceUI';
import { brokerDiaryStage, normalizedJobStatus, workspaceJobOperationalLabel } from '../../../lib/jobs/workspaceJobStage';
import { supabase } from '../../../lib/supabaseClient';
import { canLeaveCompanyFeedback as isCompanyFeedbackEligible } from '../../../lib/feedback/canonicalFeedback';

type DiaryTab = 'all' | 'unallocated' | 'allocated' | 'in_progress' | 'completed' | 'cancelled' | 'expired' | 'awaiting_feedback' | 'recent_feedback';
type ReviewRow = {
  id: string;
  job_id: string | null;
  reviewer_company_id: string | null;
  rating: number | null;
  comment: string | null;
  would_use_again: boolean | null;
  delivered_promptly: boolean | null;
  courteous: boolean | null;
  created_at: string | null;
};

const when = (value: string | null | undefined) => value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';
const diaryTimeParts = (value: string | null | undefined) => {
  if (!value) return { primary: 'ASAP', meta: '' };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { primary: 'Not set', meta: '' };
  const zone = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? '';
  return { primary: date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), meta: `${zone ? ` (${zone})` : ''} ${date.toLocaleDateString('en-GB')}` };
};
const postcodeOrLocation = (postcode: string | null | undefined, location: string | null | undefined) => postcode || location || 'Not set';

const hasRecentFeedback = (reviews: ReviewRow[]) => reviews.length > 0;
const isAwaitingFeedback = (job: WorkspaceJob, reviews: ReviewRow[], companyId: string | null) =>
  brokerDiaryStage(job) === 'completed' && isCompanyFeedbackEligible(job, companyId) && !hasRecentFeedback(reviews);

function matchesTab(job: WorkspaceJob, tab: DiaryTab, reviews: ReviewRow[], companyId: string | null) {
  if (tab === 'all') return true;
  if (tab === 'awaiting_feedback') return isAwaitingFeedback(job, reviews, companyId);
  if (tab === 'recent_feedback') return hasRecentFeedback(reviews);
  return brokerDiaryStage(job) === tab;
}

export default function BrokerDiaryPage() {
  const router = useRouter();
  const { user } = useAuth();
  const data = useCompanyWorkspaceData();
  const [tab, setTab] = useState<DiaryTab>('all');
  const [reference, setReference] = useState('');
  const [customer, setCustomer] = useState('');
  const [carrier, setCarrier] = useState('');
  const [pickup, setPickup] = useState('');
  const [delivery, setDelivery] = useState('');
  const [date, setDate] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detailTabs, setDetailTabs] = useState<Record<string, JobSheetTab>>({});
  const [expandAll, setExpandAll] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [reviewsByJob, setReviewsByJob] = useState<Record<string, ReviewRow[]>>({});
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');
  const [notice, setNotice] = useState('');
  const [feedbackJobId, setFeedbackJobId] = useState<string | null>(null);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackWouldUseAgain, setFeedbackWouldUseAgain] = useState(true);
  const [feedbackDeliveredPromptly, setFeedbackDeliveredPromptly] = useState(true);
  const [feedbackCourteous, setFeedbackCourteous] = useState(true);
  const [feedbackSaving, setFeedbackSaving] = useState(false);
  const companyId = data.companyId;
  const canLeaveCompanyFeedback = Boolean(user?.membershipRole && ['owner', 'admin', 'dispatcher'].includes(user.membershipRole));

  const loadReviews = useCallback(async () => {
    if (!companyId) {
      setReviewsByJob({});
      setFeedbackLoading(false);
      return;
    }
    setFeedbackLoading(true);
    setFeedbackError('');
    const { data: reviewRows, error } = await supabase
      .from('reviews')
      .select('id,job_id,reviewer_company_id,rating,comment,would_use_again,delivered_promptly,courteous,created_at')
      .eq('reviewer_company_id', companyId)
      .order('created_at', { ascending: false });
    if (error) {
      setReviewsByJob({});
      setFeedbackError('Feedback records are temporarily unavailable. Core Diary operations remain available.');
      setFeedbackLoading(false);
      return;
    }
    const next: Record<string, ReviewRow[]> = {};
    for (const review of (reviewRows ?? []) as ReviewRow[]) {
      if (!review.job_id) continue;
      (next[review.job_id] ??= []).push(review);
    }
    setReviewsByJob(next);
    setFeedbackLoading(false);
  }, [companyId]);

  useEffect(() => { void loadReviews(); }, [loadReviews]);

  const acceptedCarrierByJob = useMemo(() => {
    const map = new Map<string, { companyId: string | null; companyName: string | null }>();
    for (const bid of data.bids) {
      if (bid.status !== 'accepted') continue;
      map.set(bid.job_id, {
        companyId: bid.company_id ?? null,
        companyName: bid.companies?.name ?? null,
      });
    }
    return map;
  }, [data.bids]);

  const rows = useMemo(() => {
    const refTerm = reference.trim().toLowerCase();
    const customerTerm = customer.trim().toLowerCase();
    const carrierTerm = carrier.trim().toLowerCase();
    const pickupTerm = pickup.trim().toLowerCase();
    const deliveryTerm = delivery.trim().toLowerCase();
    return data.jobs
      .filter((job) => matchesTab(job, tab, reviewsByJob[job.id] ?? [], companyId))
      .filter((job) => !refTerm || `${job.id} ${job.booking_reference ?? ''} ${job.customer_reference ?? ''}`.toLowerCase().includes(refTerm))
      .filter((job) => !customerTerm || String(job.client_name || '').toLowerCase().includes(customerTerm))
      .filter((job) => {
        if (!carrierTerm) return true;
        const carrierInfo = acceptedCarrierByJob.get(job.id);
        return `${carrierInfo?.companyName ?? ''} ${carrierInfo?.companyId ?? ''} ${job.awarded_carrier_company_id ?? ''} ${job.assigned_company_id ?? ''}`.toLowerCase().includes(carrierTerm);
      })
      .filter((job) => !pickupTerm || `${job.pickup_postcode || ''} ${job.pickup_location || ''}`.toLowerCase().includes(pickupTerm))
      .filter((job) => !deliveryTerm || `${job.delivery_postcode || ''} ${job.delivery_location || ''}`.toLowerCase().includes(deliveryTerm))
      .filter((job) => !date || String(job.pickup_datetime || '').slice(0, 10) === date)
      .sort((a, b) => String(b.pickup_datetime || b.created_at).localeCompare(String(a.pickup_datetime || a.created_at)));
  }, [acceptedCarrierByJob, carrier, companyId, customer, data.jobs, date, delivery, pickup, reference, reviewsByJob, tab]);


  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);
  useEffect(() => { setPage(1); setExpanded(null); setExpandAll(false); }, [tab, reference, customer, carrier, pickup, delivery, date, pageSize]);

  const reset = () => { setReference(''); setCustomer(''); setCarrier(''); setPickup(''); setDelivery(''); setDate(''); };
  const tabs: Array<{ id: DiaryTab; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'unallocated', label: 'Unallocated' },
    { id: 'allocated', label: 'Allocated' },
    { id: 'in_progress', label: 'In Progress' },
    { id: 'completed', label: 'Completed' },
    { id: 'cancelled', label: 'Cancelled' },
    { id: 'expired', label: 'Expired' },
    { id: 'awaiting_feedback', label: 'Awaiting Feedback' },
    { id: 'recent_feedback', label: 'Recent Feedback' },
  ];

  const openFeedback = (job: WorkspaceJob) => {
    const existing = reviewsByJob[job.id]?.[0];
    setFeedbackJobId(job.id);
    setFeedbackRating(existing?.rating ?? 5);
    setFeedbackComment(existing?.comment ?? '');
    setFeedbackWouldUseAgain(existing?.would_use_again ?? true);
    setFeedbackDeliveredPromptly(existing?.delivered_promptly ?? true);
    setFeedbackCourteous(existing?.courteous ?? true);
    setFeedbackError('');
    setNotice('');
  };

  const saveFeedback = async () => {
    if (!feedbackJobId || !companyId) return;
    setFeedbackSaving(true);
    setFeedbackError('');
    setNotice('');
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error('Session expired.');
      const response = await fetch(`/api/admin/jobs/${encodeURIComponent(feedbackJobId)}/feedback`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          rating: feedbackRating,
          comment: feedbackComment,
          wouldUseAgain: feedbackWouldUseAgain,
          deliveredPromptly: feedbackDeliveredPromptly,
          courteous: feedbackCourteous,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string; updated?: boolean };
      if (!response.ok) throw new Error(payload.error || 'Company feedback could not be saved.');
      setNotice(payload.updated ? 'Company feedback updated.' : 'Company feedback saved.');
      setFeedbackJobId(null);
      await loadReviews();
    } catch (reason) {
      setFeedbackError(reason instanceof Error ? reason.message : 'Company feedback could not be saved.');
    } finally {
      setFeedbackSaving(false);
    }
  };

  const [diaryView, setDiaryView] = useState<'calendar'|'list'>('calendar');
  const openDiaryBooking=(id:string)=>{const index=rows.findIndex(job=>job.id===id);if(index<0)return;setPage(Math.floor(index/pageSize)+1);setExpandAll(false);setExpanded(id);setDiaryView('list');};
  const field=(label:string,value:string,onChange:(value:string)=>void,type="text",placeholder?:string)=><label className="flex flex-col gap-1 text-xs font-medium">{label}<Input type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></label>;
  const diaryAdvancedFilters=<details className="rounded-lg border bg-card p-3"><summary className="cursor-pointer text-sm font-semibold">Advanced search and contacts</summary>
    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {field('Date',date,setDate,'date')}{field('Pickup',pickup,setPickup,'text','Town / postcode')}{field('Delivery',delivery,setDelivery,'text','Town / postcode')}
      {field('Load ID / Ref',reference,setReference,'text','Job, booking or customer ref')}
      {field('Customer',customer,setCustomer,'text','Customer name')}
      {field('Carrier / Member',carrier,setCarrier,'text','Carrier name / ID')}
    </div>
    <div className="mt-3 flex flex-wrap gap-2">
      <Button variant="secondary" onClick={()=>router.push('/broker/carrier-network/directory')}>Contacts</Button>
      <Button variant="secondary" onClick={()=>router.push('/broker/finance')}>Payment Report</Button>
      <Button onClick={()=>setPage(1)}>Search</Button><Button variant="secondary" onClick={reset}>Clear</Button>
    </div>
  </details>;
  const diaryRegisterControls=<div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect aria-label="Broker diary states" value={tab} onChange={e=>setTab(e.target.value as DiaryTab)}>
        {tabs.map(item=><NativeSelectOption key={item.id} value={item.id}>{item.label}</NativeSelectOption>)}
      </NativeSelect>
      {diaryView==='list'&&<><Button variant="secondary" onClick={()=>setDiaryView('calendar')}>Calendar</Button><Button variant="secondary" disabled={!visibleRows.length} onClick={()=>{setExpandAll(current=>!current);setExpanded(null);}}>{expandAll?'Collapse All Entries':'Expand All Entries'}</Button></>}
    </div>
    {diaryAdvancedFilters}
  </div>;
  const listPagination=diaryView==='list'?<div className="flex flex-wrap items-center justify-end gap-2" aria-label="Diary pagination">
    <label className="flex items-center gap-2 text-sm">Items per Page:
      <NativeSelect aria-label="Items per Page" value={pageSize} onChange={e=>setPageSize(Number(e.target.value))}><NativeSelectOption value={10}>10</NativeSelectOption><NativeSelectOption value={25}>25</NativeSelectOption><NativeSelectOption value={50}>50</NativeSelectOption></NativeSelect>
    </label>
    <Button variant="secondary" size="sm" disabled={safePage<=1} onClick={()=>setPage(current=>Math.max(1,current-1))} aria-label="Previous Diary page">Previous</Button>
    <span className="text-xs text-muted-foreground">{rows.length===0?'0':((safePage-1)*pageSize+1)+'-'+Math.min(safePage*pageSize,rows.length)+' of '+rows.length}</span>
    <Button variant="secondary" size="sm" disabled={safePage>=totalPages} onClick={()=>setPage(current=>Math.min(totalPages,current+1))} aria-label="Next Diary page">Next</Button>
  </div>:null;
  const diarySupplement=<>{diaryRegisterControls}{listPagination}</>;
  const listHeader=<OriginalPageHeader eyebrow="Operations" title="Diary" description="Collections and deliveries by booking, including evidence and feedback." actions={<Button variant="secondary" onClick={()=>{void data.refresh();void loadReviews();}}>Refresh</Button>} toolbar={diarySupplement}/>;
  return (
    <div className="hercules-original-surface" data-hercules-shipper-diary="broker">
      {data.error && <Alert variant="destructive">{data.error}</Alert>}
      {feedbackError && <Alert>{feedbackError}</Alert>}
      {notice && <Alert role="status">{notice}</Alert>}

      <div>


        <div className="min-w-0">
          {(diaryView!=='calendar' || data.loading || (!!data.error && !rows.length) || (feedbackLoading && (tab==='awaiting_feedback'||tab==='recent_feedback'))) && <OriginalPageContainer>{listHeader}</OriginalPageContainer>}
                    {feedbackLoading && (tab === 'awaiting_feedback' || tab === 'recent_feedback') ? (
            <div className="rounded-lg border bg-card p-4"><EmptyState compact title="Loading feedback..." /></div>
          ) : data.loading ? (
            <div className="rounded-lg border bg-card p-4"><EmptyState compact title="Loading Diary..." /></div>
          ) : data.error && !rows.length ? <EmptyState title="Diary unavailable" description="Refresh to retry loading records."/> : diaryView==='calendar' ? <HerculesDiary onList={()=>setDiaryView('list')} onRefresh={()=>{void data.refresh();void loadReviews();}} registerControls={diaryRegisterControls} key={date||'all-dates'} jobs={rows} onOpen={openDiaryBooking} initialDay={date||undefined}/> : visibleRows.length === 0 ? (
            <div className="rounded-lg border bg-card p-4"><EmptyState title="No diary records" description="Adjust the filters or select another operational status." /></div>
          ) : (
            <OriginalPageContainer className="space-y-3">
              {visibleRows.map((job) => {
                const open = expandAll || expanded === job.id;
                const deliveryPhotoAvailable = (job.delivery_photos?.length || 0) > 0;
                const carrierInfo = acceptedCarrierByJob.get(job.id);
                const carrierCompanyId = carrierInfo?.companyId ?? job.awarded_carrier_company_id ?? job.assigned_company_id ?? null;
                const carrierName = carrierInfo?.companyName ?? (carrierCompanyId ? 'Executing carrier' : 'Not awarded');
                const reviews = reviewsByJob[job.id] ?? [];
                const review = reviews[0];
                const feedbackAvailable = isCompanyFeedbackEligible(job, companyId);
                const stage = brokerDiaryStage(job);
                const pickupWhen = diaryTimeParts(job.pickup_datetime);
                const deliveryWhen = diaryTimeParts(job.delivery_datetime);
                const vehicle = (job.vehicle_type || 'Vehicle not set').replaceAll('_', ' ');
                const band = stage === 'completed' ? 'Delivered' : workspaceJobOperationalLabel(job);
                return (
                  <HerculesDiaryBooking
                    key={job.id}
                    from={postcodeOrLocation(job.pickup_postcode, job.pickup_location)}
                    to={postcodeOrLocation(job.delivery_postcode, job.delivery_location)}
                    pickup={pickupWhen}
                    delivery={deliveryWhen}
                    band={band}
                    statusLine={carrierCompanyId ? <MemberIdentityLink companyId={carrierCompanyId}>{carrierName}</MemberIdentityLink> : <strong>{carrierName}</strong>}
                    statusStamp={job.client_name || 'Customer not set'}
                    loadId={job.id.slice(0, 8).toUpperCase()}
                    vehicle={vehicle}
                    state={normalizedJobStatus(job)}
                    stage={stage}
                    expanded={open}
                    footer={<HerculesDiaryActions
                      expanded={open}
                      onToggle={() => { if (expandAll) { setExpandAll(false); setExpanded(null); } else setExpanded(open ? null : job.id); }}
                      onOpenTab={(tab) => { setExpanded(job.id); setDetailTabs(current => ({ ...current, [job.id]: DIARY_JOB_SHEET_TABS[tab] })); }}
                      feedback={canLeaveCompanyFeedback && feedbackAvailable ? <Button type="button" variant="secondary" onClick={() => openFeedback(job)}>{review ? 'Edit Feedback' : 'Leave Feedback'}</Button> : null}
                    >
                      <Button type="button" variant="secondary" onClick={() => router.push(`/broker/jobs?job=${job.id}`)}>Open booking</Button>
                      <Button type="button" variant="secondary" onClick={() => router.push(`/job-replay/${job.id}`)}>Replay</Button>
                    </HerculesDiaryActions>}
                    facts={<>
                      {job.booking_reference && <DiaryFact label="Booking">{job.booking_reference}</DiaryFact>}
                      {job.customer_reference && <DiaryFact label="Customer ref">{job.customer_reference}</DiaryFact>}
                      <DiaryFact label="Delivery photo">{deliveryPhotoAvailable ? 'Available' : 'Not recorded'}</DiaryFact>
                      {review ? <DiaryFact label="Feedback">{review.rating ?? '—'}/5 · {when(review.created_at)}</DiaryFact> : feedbackAvailable ? <DiaryFact label="Feedback">Awaiting</DiaryFact> : null}
                    </>}
                    expandedContent={<CompanyJobSheetPanel jobId={job.id} mode="broker" initialTab={detailTabs[job.id] ?? 'agreement'} />}
                  />
                );
              })}
            </OriginalPageContainer>
          )}
        </div>
      </div>

      {feedbackJobId && <WorkspaceDialog
        ariaLabel="Carrier feedback"
        title="Carrier feedback"
        description="Rate the external carrier for this completed broker booking. One company review is kept per booking."
        width={520}
        onDismiss={() => setFeedbackJobId(null)}
        dismissDisabled={feedbackSaving}
        actions={<><ActionButton tone="secondary" disabled={feedbackSaving} onClick={() => setFeedbackJobId(null)}>Cancel</ActionButton><ActionButton tone="success" disabled={feedbackSaving} onClick={() => void saveFeedback()}>{feedbackSaving ? 'Saving...' : 'Save Feedback'}</ActionButton></>}
      >
        <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 700, color: '#334155' }}>RATING<select value={feedbackRating} onChange={(event) => setFeedbackRating(Number(event.target.value))}>{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} / 5</option>)}</select></label>
        <div style={{ display: 'grid', gap: 8 }}>
          <label style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center', fontSize: 12, fontWeight: 700, color: '#334155' }}><span>Would use again</span><input type="checkbox" checked={feedbackWouldUseAgain} onChange={(event) => setFeedbackWouldUseAgain(event.target.checked)} /></label>
          <label style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center', fontSize: 12, fontWeight: 700, color: '#334155' }}><span>Delivered promptly</span><input type="checkbox" checked={feedbackDeliveredPromptly} onChange={(event) => setFeedbackDeliveredPromptly(event.target.checked)} /></label>
          <label style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center', fontSize: 12, fontWeight: 700, color: '#334155' }}><span>Courteous / professional</span><input type="checkbox" checked={feedbackCourteous} onChange={(event) => setFeedbackCourteous(event.target.checked)} /></label>
        </div>
        <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 700, color: '#334155' }}>COMMENT<textarea value={feedbackComment} onChange={(event) => setFeedbackComment(event.target.value.slice(0, 2000))} rows={5} placeholder="Operational feedback about this booking" /></label>
      </WorkspaceDialog>}
    </div>
  );
}
