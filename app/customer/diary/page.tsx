'use client';
import HerculesDiary from '../../components/workspace/hercules/diary';
import OriginalPageHeader from "../../components/workspace/hercules/original/components/page-header";
import OriginalPageContainer from "../../components/workspace/hercules/original/components/page-container";
import { Input } from "../../components/workspace/hercules/original/components/ui/input";
import { NativeSelect, NativeSelectOption } from "../../components/workspace/hercules/original/components/ui/native-select";


import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CompanyJobSheetPanel, type JobSheetTab } from '../../components/workspace/CompanyJobSheetPanel';
import { CompanyFeedbackDialog } from '../../components/workspace/CompanyFeedbackDialog';
import { MemberIdentityLink } from '../../components/workspace/MemberProfile';
import { useAuth } from '../../components/AuthContext';
import { useCompanyWorkspaceData, type WorkspaceJob } from '../../components/workspace/useCompanyWorkspaceData';
import HerculesDiaryBooking, { DIARY_JOB_SHEET_TABS, DiaryFact, HerculesDiaryActions } from '../../components/workspace/hercules/diary-booking';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import { EmptyState } from '../../components/workspace/WorkspaceUI';
import { classifyWorkspaceJobStage, normalizedJobStatus, workspaceJobOperationalLabel } from '../../../lib/jobs/workspaceJobStage';
import { getCanonicalDiaryTabs, matchesCanonicalDiaryBucket, type CanonicalDiaryBucket } from '../../../lib/diary/canonicalDiary';
import { supabase } from '../../../lib/supabaseClient';
import { canLeaveCompanyFeedback } from '../../../lib/feedback/canonicalFeedback';

type DiaryTab = CanonicalDiaryBucket;
type ReviewRow = { id: string; job_id: string | null; reviewer_company_id: string | null; rating: number | null; comment: string | null; would_use_again: boolean | null; delivered_promptly: boolean | null; courteous: boolean | null; created_at: string | null };
const CUSTOMER_DIARY_TABS = getCanonicalDiaryTabs('customer');
const when = (value: string | null | undefined) => value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';
const diaryTimeParts = (value: string | null | undefined) => {
  if (!value) return { primary: 'ASAP', meta: '' };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { primary: 'Not set', meta: '' };
  const zone = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? '';
  return { primary: date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), meta: `${zone ? ` (${zone})` : ''} ${date.toLocaleDateString('en-GB')}` };
};
const routeLocationLabel = (location: string | null | undefined, postcode: string | null | undefined, fallback: string) => {
  const place = location?.trim() ?? '';
  const code = postcode?.trim() ?? '';
  if (place && code) return place.toUpperCase().includes(code.toUpperCase()) ? place : place + ', ' + code;
  return place || code || fallback;
};

function matchesTab(job: WorkspaceJob, tab: DiaryTab, hasSubmittedQuote: boolean, hasFeedback: boolean, companyId: string | null) {
  return matchesCanonicalDiaryBucket(job, tab, {
    hasSubmittedQuote,
    hasFeedback,
    feedbackEligible: canLeaveCompanyFeedback(job, companyId),
    hasEvidence: job.pod_generated === true || job.has_delivery_evidence === true || (job.delivery_photos?.length ?? 0) > 0 || (job.pod_photos?.length ?? 0) > 0,
  });
}

export default function CustomerDiaryPage() {
  const router = useRouter();
  const { user } = useAuth();
  const data = useCompanyWorkspaceData();
  const [tab, setTab] = useState<DiaryTab>('all');
  const [reference, setReference] = useState('');
  const [pickup, setPickup] = useState('');
  const [delivery, setDelivery] = useState('');
  const [carrier, setCarrier] = useState('');
  const [date, setDate] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detailTabs, setDetailTabs] = useState<Record<string, JobSheetTab>>({});
  const [expandAll, setExpandAll] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [reviewsByJob, setReviewsByJob] = useState<Record<string, ReviewRow[]>>({});
  const [feedbackJobId, setFeedbackJobId] = useState<string | null>(null);

  const companyId = data.companyId;
  const canManageFeedback = Boolean(user?.membershipRole && ['owner', 'admin', 'dispatcher', 'fleet_manager'].includes(user.membershipRole));

  const loadReviews = useCallback(async () => {
    const jobIds = data.jobs.map((job) => job.id).filter(Boolean);
    if (!companyId || !jobIds.length) {
      setReviewsByJob({});
      return;
    }
    const { data: reviews, error } = await supabase
      .from('reviews')
      .select('id, job_id, reviewer_company_id, rating, comment, would_use_again, delivered_promptly, courteous, created_at')
      .eq('reviewer_company_id', companyId)
      .in('job_id', jobIds)
      .order('created_at', { ascending: false });
    if (error) return;
    const grouped: Record<string, ReviewRow[]> = {};
    for (const review of (reviews ?? []) as ReviewRow[]) {
      if (!review.job_id) continue;
      (grouped[review.job_id] ??= []).push(review);
    }
    setReviewsByJob(grouped);
  }, [companyId, data.jobs]);

  useEffect(() => { void loadReviews(); }, [loadReviews]);

  const quoteInfoByJob = useMemo(() => {
    const map = new Map<string, {
      submitted: number;
      acceptedCompanyId: string | null;
      acceptedCompanyName: string | null;
      acceptedDriverId: string | null;
    }>();
    for (const bid of data.bids) {
      const row = map.get(bid.job_id) ?? {
        submitted: 0,
        acceptedCompanyId: null,
        acceptedCompanyName: null,
        acceptedDriverId: null,
      };
      if (bid.status === 'submitted') row.submitted += 1;
      if (bid.status === 'accepted') {
        row.acceptedCompanyId = bid.company_id ?? null;
        row.acceptedCompanyName = bid.companies?.name ?? null;
        row.acceptedDriverId = bid.bidder_driver_id ?? null;
      }
      map.set(bid.job_id, row);
    }
    return map;
  }, [data.bids]);

  const rows = useMemo(() => {
    const refNeedle = reference.trim().toLowerCase();
    const pickupNeedle = pickup.trim().toLowerCase();
    const deliveryNeedle = delivery.trim().toLowerCase();
    const carrierNeedle = carrier.trim().toLowerCase();
    return data.jobs
      .filter((job) => matchesTab(job, tab, (quoteInfoByJob.get(job.id)?.submitted ?? 0) > 0, (reviewsByJob[job.id]?.length ?? 0) > 0, companyId))
      .filter((job) => !refNeedle || `${job.id} ${job.booking_reference ?? ''} ${job.customer_reference ?? ''}`.toLowerCase().includes(refNeedle))
      .filter((job) => !pickupNeedle || `${job.pickup_postcode ?? ''} ${job.pickup_location ?? ''}`.toLowerCase().includes(pickupNeedle))
      .filter((job) => !deliveryNeedle || `${job.delivery_postcode ?? ''} ${job.delivery_location ?? ''}`.toLowerCase().includes(deliveryNeedle))
      .filter((job) => {
        if (!carrierNeedle) return true;
        const info = quoteInfoByJob.get(job.id);
        return `${info?.acceptedCompanyName ?? ''} ${info?.acceptedCompanyId ?? ''} ${info?.acceptedDriverId ?? ''} ${info?.acceptedDriverId && !info.acceptedCompanyId ? 'owner driver' : ''} ${job.awarded_carrier_company_id ?? ''}`.toLowerCase().includes(carrierNeedle);
      })
      .filter((job) => !date || String(job.pickup_datetime ?? '').slice(0, 10) === date)
      .sort((a, b) => String(b.updated_at ?? b.created_at ?? '').localeCompare(String(a.updated_at ?? a.created_at ?? '')));
  }, [carrier, companyId, data.jobs, date, delivery, pickup, quoteInfoByJob, reference, reviewsByJob, tab]);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);
  useEffect(() => { setPage(1); setExpanded(null); setExpandAll(false); }, [tab, reference, pickup, delivery, carrier, date, pageSize]);

  const tabs = CUSTOMER_DIARY_TABS;
  const clear = () => { setReference(''); setPickup(''); setDelivery(''); setCarrier(''); setDate(''); };
  const [diaryView, setDiaryView] = useState<'calendar'|'list'>('calendar');
  const openDiaryBooking=(id:string)=>{const index=rows.findIndex(job=>job.id===id);if(index<0)return;setPage(Math.floor(index/pageSize)+1);setExpandAll(false);setExpanded(id);setDiaryView('list');};
  const field=(label:string,value:string,onChange:(value:string)=>void,type="text",placeholder?:string)=><label className="flex flex-col gap-1 text-xs font-medium">{label}<Input type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></label>;
  const diaryAdvancedFilters=<details className="rounded-lg border bg-card p-3"><summary className="cursor-pointer text-sm font-semibold">Advanced search and contacts</summary>
    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {field('Date',date,setDate,'date')}{field('Pickup',pickup,setPickup,'text','Town / postcode')}{field('Delivery',delivery,setDelivery,'text','Town / postcode')}
      {field('Load ID / Ref',reference,setReference,'text','Job, booking or customer ref')}

      {field('Carrier / Member',carrier,setCarrier,'text','Carrier name / ID')}
    </div>
    <div className="mt-3 flex flex-wrap gap-2">
      <Button variant="secondary" onClick={()=>router.push('/customer/network/directory')}>Contacts</Button>
      <Button variant="secondary" onClick={()=>router.push('/customer/invoices')}>Invoices</Button>
      <Button onClick={()=>setPage(1)}>Search</Button><Button variant="secondary" onClick={clear}>Clear</Button>
    </div>
  </details>;
  const diaryRegisterControls=<div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect aria-label="Customer diary states" value={tab} onChange={e=>setTab(e.target.value as DiaryTab)}>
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
  const listHeader=<OriginalPageHeader eyebrow="Operations" title="Diary" description="Collections and deliveries by booking, including evidence and feedback." actions={<Button variant="secondary" onClick={()=>{void data.refresh()}}>Refresh</Button>} toolbar={diarySupplement}/>;
  return (
    <div className="hercules-original-surface" data-hercules-shipper-diary="customer">
      {data.error && <Alert variant="destructive">{data.error}</Alert>}

      <div>


        <div className="min-w-0">
          {(diaryView!=='calendar' || data.loading || (!!data.error && !rows.length)) && <OriginalPageContainer>{listHeader}</OriginalPageContainer>}
                    {data.loading ? (
            <div className="rounded-lg border bg-card p-4"><EmptyState compact title="Loading diary…" /></div>
          ) : data.error && !rows.length ? <EmptyState title="Diary unavailable" description="Refresh to retry loading records."/> : diaryView==='calendar' ? <HerculesDiary onList={()=>setDiaryView('list')} onRefresh={()=>void data.refresh()} registerControls={diaryRegisterControls} key={date||'all-dates'} jobs={rows} onOpen={openDiaryBooking} initialDay={date||undefined}/> : visibleRows.length === 0 ? (
            <div className="rounded-lg border bg-card p-4"><EmptyState title="No bookings in this view" description="Adjust the filters or select another operational state." /></div>
          ) : (
            <OriginalPageContainer className="space-y-3">
              {visibleRows.map((job) => {
                const quoteInfo = quoteInfoByJob.get(job.id);
                const open = expandAll || expanded === job.id;
                const deliveryPhotoAvailable = (job.delivery_photos?.length ?? 0) > 0;
                const carrierCompanyId = quoteInfo?.acceptedCompanyId ?? job.awarded_carrier_company_id ?? null;
                const awardedDriverId = quoteInfo?.acceptedDriverId ?? null;
                const awardedOwnerDriverId = !carrierCompanyId ? awardedDriverId : null;
                const carrierName = quoteInfo?.acceptedCompanyName ?? (carrierCompanyId ? 'Awarded carrier' : awardedOwnerDriverId ? 'Owner Driver' : 'Not awarded');
                const review = reviewsByJob[job.id]?.[0] ?? null;
                const feedbackAvailable = canLeaveCompanyFeedback(job, companyId);
                const stage = classifyWorkspaceJobStage(job);
                const pickupWhen = diaryTimeParts(job.pickup_datetime);
                const deliveryWhen = diaryTimeParts(job.delivery_datetime);
                const vehicle = (job.vehicle_type ?? 'Not supplied').replaceAll('_', ' ');
                const band = stage === 'completed' ? 'Delivered' : workspaceJobOperationalLabel(job);
                return (
                  <HerculesDiaryBooking
                    key={job.id}
                    from={routeLocationLabel(job.pickup_location, job.pickup_postcode, 'Collection')}
                    to={routeLocationLabel(job.delivery_location, job.delivery_postcode, 'Delivery')}
                    pickup={pickupWhen}
                    delivery={deliveryWhen}
                    band={band}
                    statusLine={carrierCompanyId || awardedOwnerDriverId ? <MemberIdentityLink companyId={carrierCompanyId} driverId={awardedOwnerDriverId}>{carrierName}</MemberIdentityLink> : <strong>{carrierName}</strong>}
                    statusStamp={<>{quoteInfo?.submitted ?? 0} submitted quote{(quoteInfo?.submitted ?? 0) === 1 ? '' : 's'}{job.assigned_driver_id ? ' · executing driver assigned' : ''}</>}
                    loadId={job.id.slice(0, 8).toUpperCase()}
                    vehicle={vehicle}
                    state={normalizedJobStatus(job)}
                    stage={stage}
                    expanded={open}
                    footer={<HerculesDiaryActions
                      expanded={open}
                      onToggle={() => { if (expandAll) { setExpandAll(false); setExpanded(null); } else setExpanded(open ? null : job.id); }}
                      onOpenTab={(tab) => { setExpanded(job.id); setDetailTabs(current => ({ ...current, [job.id]: DIARY_JOB_SHEET_TABS[tab] })); }}
                      feedback={canManageFeedback && feedbackAvailable ? <Button type="button" variant="secondary" onClick={() => setFeedbackJobId(job.id)}>{review ? 'Edit Feedback' : 'Leave Feedback'}</Button> : null}
                    >
                      {stage !== 'open' ? <Button type="button" variant="secondary" onClick={() => router.push(`/customer/jobs/${job.id}`)}>Open booking</Button> : null}
                      <Button type="button" variant="secondary" onClick={() => router.push(`/job-replay/${job.id}`)}>Replay</Button>
                    </HerculesDiaryActions>}
                    facts={<>
                      {job.booking_reference && <DiaryFact label="Booking">{job.booking_reference}</DiaryFact>}
                      {job.customer_reference && <DiaryFact label="Customer ref">{job.customer_reference}</DiaryFact>}
                      <DiaryFact label="POD">{job.pod_generated || job.has_delivery_evidence ? 'Available' : job.pod_required ? 'Required' : 'Not recorded'}</DiaryFact>
                      <DiaryFact label="Delivery photo">{deliveryPhotoAvailable ? 'Available' : 'Not recorded'}</DiaryFact>
                      <DiaryFact label="Updated">{when(job.updated_at)}</DiaryFact>
                    </>}
                    expandedContent={<CompanyJobSheetPanel jobId={job.id} mode="customer" initialTab={detailTabs[job.id] ?? 'agreement'} />}
                  />
                );
              })}
            </OriginalPageContainer>
          )}


        </div>
      </div>
      {feedbackJobId && companyId ? (() => {
        const job = data.jobs.find((item) => item.id === feedbackJobId);
        const quoteInfo = job ? quoteInfoByJob.get(job.id) : null;
        const counterpartyLabel = quoteInfo?.acceptedCompanyName ?? (job?.awarded_carrier_company_id ? 'Awarded carrier' : 'Executing carrier');
        const existing = reviewsByJob[feedbackJobId]?.[0] ?? null;
        return <CompanyFeedbackDialog jobId={feedbackJobId} companyId={companyId} existing={existing ? { rating: existing.rating, comment: existing.comment, would_use_again: existing.would_use_again, delivered_promptly: existing.delivered_promptly, courteous: existing.courteous } : null} counterpartyLabel={counterpartyLabel} onClose={() => setFeedbackJobId(null)} onSaved={loadReviews} />;
      })() : null}
    </div>
  );
}
