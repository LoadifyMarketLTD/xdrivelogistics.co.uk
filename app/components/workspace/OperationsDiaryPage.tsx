'use client';


import OriginalPageContainer from './hercules/original/components/page-container';
import OriginalPageHeader from './hercules/original/components/page-header';
import OriginalPanel from './hercules/original/components/panel';
import { Button as OriginalButton } from './hercules/original/components/ui/button';
import { Input as OriginalInput } from './hercules/original/components/ui/input';
import { NativeSelect as OriginalSelect } from './hercules/original/components/ui/native-select';
import './hercules/original/hercules-source-scoped.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../AuthContext';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import HerculesDiary from './hercules/diary';
import {londonDay} from './companyAdminDiaryCalendarModel';
import {companyDiaryDefaultKey,diaryDateMatches,diaryTimeMatches,diaryTomorrow,knownPositiveNumber,validDiaryDate} from './companyAdminDiaryFilters';
import { resolveActiveCompanyId } from '../../../lib/activeCompany';
import { classifyWorkspaceJobStage, workspaceJobOperationalLabel, workspaceJobPresentationStatus } from '../../../lib/jobs/workspaceJobStage';
import { getCanonicalDiaryTabs, matchesCanonicalDiaryBucket, type CanonicalDiaryBucket, type CanonicalDiaryRole } from '../../../lib/diary/canonicalDiary';
import { supabase } from '../../../lib/supabaseClient';
import { canLeaveCompanyFeedback as isCompanyFeedbackEligible } from '../../../lib/feedback/canonicalFeedback';
import { CompanyJobSheetPanel, type JobSheetTab } from './CompanyJobSheetPanel';
import { useOperationsIntelligence, type OperationsTrackingEvent } from './useOperationsIntelligence';
import { useVisibleRefresh } from './useVisibleRefresh';
import { isCompanyDiaryJobChangeRelevant } from '../../../lib/diary/companyDiaryRealtime';
import { operationalLocationLabel } from './locationPresentation';
import HerculesDiaryBooking, { DIARY_JOB_SHEET_TABS, DiaryFact, HerculesDiaryActions } from './hercules/diary-booking';
import { Button } from './hercules/original/components/ui/button';
import {
  ActionButton,
  AlertBanner,
  EmptyState,

  StatusBadge,
  WorkspaceDialog,
} from './WorkspaceUI';

type DiaryViewMode = 'list' | 'split' | 'calendar';
type DiaryTab = CanonicalDiaryBucket;
type JobRow = {
  id: string;
  company_id: string | null;
  assigned_company_id: string | null;
  awarded_carrier_company_id: string | null;
  assigned_driver_id: string | null;
  status: string;
  current_status: string | null;
  pickup_location: string | null;
  pickup_postcode: string | null;
  pickup_datetime: string | null;
  pickup_time_slot: string | null;
  delivery_location: string | null;
  delivery_postcode: string | null;
  delivery_datetime: string | null;
  delivery_time_slot: string | null;
  vehicle_type: string | null;
  requested_vehicle_type: string | null;
  requested_vehicle_label: string | null;
  cargo_type: string | null;
  requested_cargo_label: string | null;
  weight_kg: number | string | null;
  pallets: number | null;
  length_cm: number | string | null;
  width_cm: number | string | null;
  height_cm: number | string | null;
  job_distance_miles: number | string | null;
  distance_miles: number | string | null;
  pod_required: boolean | null;
  hard_copy_pod: string | null;
  special_requirements: string | null;
  access_restrictions: string | null;
  client_name: string | null;
  customer_reference: string | null;
  booking_reference: string | null;
  pod_generated: boolean | null;
  pod_generated_at: string | null;
  delivery_photos: string[] | null;
  updated_at: string | null;
  created_at: string | null;
};

type DriverRow = {
  id: string;
  display_name: string | null;
  email: string | null;
  status: string | null;
  availability_status: string | null;
};

type ReviewRow = {
  id: string;
  job_id: string | null;
  reviewer_company_id: string | null;
  rating: number | null;
  comment: string | null;
  created_at: string | null;
};

type SearchState = {
  scope: 'all' | 'ours' | 'subcontracted';
  from: string;
  to: string;
  reference: string;
  customer: string;
  driver: string;
  bookedBy: string;
  pickupWindow: 'any' | 'morning' | 'afternoon' | 'evening';
  deliveryWindow: 'any' | 'morning' | 'afternoon' | 'evening';
  dateFrom: string;
  dateTo: string;
};

type DiarySavedViewRow = {
  id: string;
  name: string;
  filters: Partial<SearchState> | null;
  updated_at: string | null;
};

type DiaryGroupRow = { id: string; name: string; created_at: string | null; updated_at: string | null };
type DiaryGroupJobRow = { group_id: string; job_id: string };

const EMPTY_SEARCH: SearchState = { scope: 'all', from: '', to: '', reference: '', customer: '', driver: '', bookedBy: '', pickupWindow: 'any', deliveryWindow: 'any', dateFrom: '', dateTo: '' };


const normalise = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase();
const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';
const cxDiaryTimeParts = (value: string | null | undefined, slot: string | null | undefined) => {
  const cleanSlot = String(slot ?? '').trim();
  if (cleanSlot.toUpperCase() === 'ASAP') return { primary: 'ASAP', meta: '' };
  if (!value) return { primary: cleanSlot || 'Not set', meta: '' };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { primary: cleanSlot || 'Not set', meta: '' };
  const zone = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? '';
  const primary = cleanSlot ? cleanSlot.replace(/\s*[–-]\s*/g, ' – ') : date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return { primary, meta: `${zone ? ` (${zone})` : ''} ${date.toLocaleDateString('en-GB')}` };
};
const cxDiaryStamp = (value: string | null | undefined) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const zone = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? '';
  return `${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}${zone ? ` (${zone})` : ''} ${date.toLocaleDateString('en-GB')}`;
};
const timeWindowMatches = (value: string | null | undefined, window: SearchState['pickupWindow']) => {
  if (window === 'any') return true;
  if (!value) return false;
  const hour = new Date(value).getHours();
  if (Number.isNaN(hour)) return false;
  if (window === 'morning') return hour < 12;
  if (window === 'afternoon') return hour >= 12 && hour < 17;
  return hour >= 17;
};
const numberLabel = (value: number | string | null | undefined, suffix: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toLocaleString('en-GB') + suffix : null;
};
const dimensionsLabel = (job: JobRow) => {
  const values = [job.length_cm, job.width_cm, job.height_cm].map((value) => Number(value));
  return values.every((value) => Number.isFinite(value)) ? values.map((value) => value.toLocaleString('en-GB')).join(' × ') + ' cm' : null;
};
const moneyLabel = (value: number | null | undefined, currency = 'GBP') => {
  if (value == null || !Number.isFinite(value)) return null;
  try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(value); }
  catch { return `£${value.toFixed(2)}`; }
};
// Client-side account-state filter only. Full driver + canonical vehicle
// operational eligibility is revalidated by the authorised allocation endpoint.
const isActiveDriverAccount = (driver: DriverRow) => normalise(driver.status) === 'active';

function effectiveStatus(job: JobRow) {
  return workspaceJobPresentationStatus(job);
}

function isOperatingCompanyJob(job: JobRow, companyId: string) {
  if (job.awarded_carrier_company_id) return job.awarded_carrier_company_id === companyId;
  if (job.assigned_company_id) return job.assigned_company_id === companyId;
  if (job.company_id !== companyId) return false;
  const stage = classifyWorkspaceJobStage(job);
  // A company can execute its own transport when no separate carrier is
  // awarded, but draft/posted/quoted customer-marketplace records are not an
  // operational Diary merely because company_id matches.
  return Boolean(job.assigned_driver_id) || !['open', 'draft'].includes(stage);
}

function hasRecentFeedback(reviews: ReviewRow[]) {
  return reviews.length > 0;
}

const MILESTONE_LABELS: Record<string, string> = {
  on_my_way_to_pickup: 'On my way to pickup',
  on_site_pickup: 'On site pickup',
  loaded: 'Loaded',
  on_my_way_to_delivery: 'On my way to delivery',
  on_site_delivery: 'On site delivery',
  delivered: 'Delivered',
};
const diaryMilestones = (events: OperationsTrackingEvent[]) => events
  .filter((event) => Boolean(MILESTONE_LABELS[event.eventType]))
  .filter((event, index, list) => list.findIndex((candidate) => candidate.eventType === event.eventType) === index)
  .slice(0, 6);

function matchesTab(job: JobRow, tab: DiaryTab, reviews: ReviewRow[] = [], companyId: string | null = null) {
  return matchesCanonicalDiaryBucket(job, tab, {
    hasFeedback: hasRecentFeedback(reviews),
    feedbackEligible: isCompanyFeedbackEligible(job, companyId),
    hasEvidence: job.pod_generated === true || (job.delivery_photos?.length ?? 0) > 0,
  });
}

function stageTone(job: JobRow): 'green' | 'blue' | 'orange' | 'red' | 'grey' | 'purple' {
  const stage = classifyWorkspaceJobStage(job);
  if (stage === 'completed') return 'green';
  if (stage === 'in_progress') return 'orange';
  if (stage === 'awarded' || stage === 'allocated') return 'blue';
  if (stage === 'disputed') return 'purple';
  if (stage === 'cancelled' || stage === 'expired') return 'red';
  return 'grey';
}

export default function OperationsDiaryPage({ fixtureData }: { fixtureData?: { companyId: string; jobs: JobRow[]; drivers?: DriverRow[]; reviewsByJob?: Record<string, ReviewRow[]> } } = {}) {
  const { user } = useAuth();
  const companyAdmin = (user?.workspaceRole ?? resolveWorkspaceRole(user)) === 'company_admin';
  const searchParams = useSearchParams();
  const router = useRouter();
  const companyId = fixtureData?.companyId ?? resolveActiveCompanyId(user);
  const intelligence = useOperationsIntelligence(companyId);
  const deepJob = searchParams.get('job');
  const exactJobId = companyAdmin ? deepJob : null;
  const defaultSearchKey = companyAdmin ? companyDiaryDefaultKey(companyId,user?.id) : 'xdrive:operations-diary:default-search';
  const [jobs, setJobs] = useState<JobRow[]>(() => fixtureData?.jobs ?? []);
  const jobsRef = useRef<JobRow[]>(fixtureData?.jobs ?? []);
  useEffect(() => { jobsRef.current = jobs; }, [jobs]);
  const [drivers, setDrivers] = useState<DriverRow[]>(() => fixtureData?.drivers ?? []);
  const [reviewsByJob, setReviewsByJob] = useState<Record<string, ReviewRow[]>>(() => fixtureData?.reviewsByJob ?? {});
  const [loading, setLoading] = useState(() => !fixtureData);
  const hasLoadedRef = useRef(false);
  const loadInFlightRef = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<DiaryTab>('all');
  const [viewMode, setViewMode] = useState<DiaryViewMode>(deepJob ? 'split' : 'calendar');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(deepJob);
  const [search, setSearch] = useState<SearchState>(EMPTY_SEARCH);
  const [customDateMode,setCustomDateMode]=useState(false);
  const [searchError,setSearchError]=useState('');
  const [exactBooking,setExactBooking]=useState<{id:string;companyId:string;userId:string;status:'found'|'unavailable'}|null>(null);
  const [appliedSearch, setAppliedSearch] = useState<SearchState>(EMPTY_SEARCH);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(deepJob ? [deepJob] : []));
  const [assigning, setAssigning] = useState<string | null>(null);
  const [managingJobId, setManagingJobId] = useState<string | null>(null);
  const [driverSelections, setDriverSelections] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(() => companyAdmin ? 25 : 10);
  const [detailTabByJob, setDetailTabByJob] = useState<Record<string, JobSheetTab>>({});
  const [saveAsDefault, setSaveAsDefault] = useState(false);
  const [feedbackJobId, setFeedbackJobId] = useState<string | null>(null);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSaving, setFeedbackSaving] = useState(false);
  const [savedViews, setSavedViews] = useState<DiarySavedViewRow[]>([]);
  const [selectedSavedViewId, setSelectedSavedViewId] = useState('');
  const [savedViewName, setSavedViewName] = useState('');
  const [groups, setGroups] = useState<DiaryGroupRow[]>([]);
  const [groupJobs, setGroupJobs] = useState<DiaryGroupJobRow[]>([]);
  const [selectedGroupFilter, setSelectedGroupFilter] = useState('');
  const [groupManagerOpen, setGroupManagerOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [groupNameDrafts, setGroupNameDrafts] = useState<Record<string, string>>({});
  const [groupWorking, setGroupWorking] = useState(false);
  const canManageCompanyBookings = Boolean(user?.membershipRole && ['owner', 'admin', 'dispatcher'].includes(user.membershipRole));
  const canManageDiaryGroups = Boolean(user?.membershipRole && ['owner', 'admin', 'fleet_manager', 'dispatcher'].includes(user.membershipRole));
  const canLeaveCompanyFeedback = Boolean(user?.membershipRole && ['owner', 'admin', 'dispatcher', 'fleet_manager'].includes(user.membershipRole));
  const diaryRole: CanonicalDiaryRole = user?.membershipRole === 'fleet_manager'
    ? 'fleet_manager'
    : user?.membershipRole === 'dispatcher'
      ? 'dispatcher'
      : 'carrier';
  const diaryTabs = useMemo(() => getCanonicalDiaryTabs(diaryRole), [diaryRole]);

  const load = useCallback(async () => {
    if (fixtureData) {
      setJobs(fixtureData.jobs); setDrivers(fixtureData.drivers ?? []); setReviewsByJob(fixtureData.reviewsByJob ?? {}); setLoading(false); hasLoadedRef.current = true;
      return;
    }
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    const finishLoad = () => {
      loadInFlightRef.current = false;
      hasLoadedRef.current = true;
      setLoading(false);
    };
    if (!companyId || !user?.id) { setJobs([]); setDrivers([]); setReviewsByJob({}); setSavedViews([]); setGroups([]); setGroupJobs([]); finishLoad(); return; }
    if (!hasLoadedRef.current) setLoading(true);
    setError('');
    const [jobsResult, driversResult, reviewsResult, savedViewsResult, groupsResult, groupJobsResult] = await Promise.all([
      supabase
        .from('jobs')
        .select('id, company_id, assigned_company_id, awarded_carrier_company_id, assigned_driver_id, status, current_status, pickup_location, pickup_postcode, pickup_datetime, pickup_time_slot, delivery_location, delivery_postcode, delivery_datetime, delivery_time_slot, vehicle_type, requested_vehicle_type, requested_vehicle_label, cargo_type, requested_cargo_label, weight_kg, pallets, length_cm, width_cm, height_cm, job_distance_miles, distance_miles, pod_required, hard_copy_pod, special_requirements, access_restrictions, client_name, customer_reference, booking_reference, pod_generated, pod_generated_at, delivery_photos, updated_at, created_at')
        .or(`company_id.eq.${companyId},assigned_company_id.eq.${companyId},awarded_carrier_company_id.eq.${companyId}`)
        .order('pickup_datetime', { ascending: true })
        .limit(300),
      supabase
        .from('drivers')
        .select('id, display_name, email, status, availability_status')
        .eq('company_id', companyId)
        .order('display_name', { ascending: true }),
      supabase
        .from('reviews')
        .select('id, job_id, reviewer_company_id, rating, comment, created_at')
        .eq('reviewer_company_id', companyId)
        .order('created_at', { ascending: false }),
      supabase
        .from('diary_saved_views')
        .select('id, name, filters, updated_at')
        .eq('company_id', companyId)
        .eq('user_id', user.id)
        .order('name', { ascending: true }),
      supabase
        .from('diary_groups')
        .select('id, name, created_at, updated_at')
        .eq('company_id', companyId)
        .order('name', { ascending: true }),
      supabase
        .from('diary_group_jobs')
        .select('group_id, job_id')
        .eq('company_id', companyId),
    ]);

    if (jobsResult.error) {
      setError('Diary jobs could not be loaded.');
      setJobs([]);
    } else {
      const loadedJobs = (jobsResult.data ?? []) as JobRow[];
      const scoped = loadedJobs.filter((job) => isOperatingCompanyJob(job, companyId));
      setJobs(scoped);
      if (loadedJobs.length >= 300) {
        setNotice((current) => current || (companyAdmin?'Diary reached the 300-record query limit. Additional bookings may not be included; direct booking links remain available.':'Diary reached the 300-record query limit. Older bookings may not be included in the current results.'));
      }
    }
    if (driversResult.error) {
      setError((current) => current || 'Driver roster could not be loaded.');
      setDrivers([]);
    } else {
      setDrivers((driversResult.data ?? []) as DriverRow[]);
    }
    if (reviewsResult.error) {
      setReviewsByJob({});
      setNotice('Feedback records are temporarily unavailable. Core Diary operations remain available.');
    } else {
      const grouped: Record<string, ReviewRow[]> = {};
      for (const review of (reviewsResult.data ?? []) as ReviewRow[]) {
        if (!review.job_id) continue;
        (grouped[review.job_id] ??= []).push(review);
      }
      setReviewsByJob(grouped);
    }
    if (savedViewsResult.error) {
      setSavedViews([]);
      setNotice((current) => current || 'Saved Diary views are temporarily unavailable. Core Diary operations remain available.');
    } else {
      setSavedViews((savedViewsResult.data ?? []) as DiarySavedViewRow[]);
    }
    if (groupsResult.error || groupJobsResult.error) {
      setGroups([]);
      setGroupJobs([]);
      setNotice((current) => current || 'Diary groups are temporarily unavailable. Core Diary operations remain available.');
    } else {
      setGroups((groupsResult.data ?? []) as DiaryGroupRow[]);
      setGroupJobs((groupJobsResult.data ?? []) as DiaryGroupJobRow[]);
      setGroupNameDrafts(Object.fromEntries(((groupsResult.data ?? []) as DiaryGroupRow[]).map((group) => [group.id, group.name])));
    }
    finishLoad();
  }, [companyId, fixtureData, user?.id,companyAdmin]);

  useEffect(() => { void load(); }, [load]);

  // Driver PWA and native Android persist the same canonical jobs statuses.
  // Realtime gives quick updates; visible polling also covers disconnected clients
  // and deployments where the jobs table is not in the Realtime publication.
  useVisibleRefresh(load, {
    enabled: companyAdmin && !fixtureData && Boolean(companyId && user?.id),
    intervalMs: 30_000,
    minGapMs: 5_000,
  });
  useEffect(() => {
    if (!companyAdmin || fixtureData || !companyId || !user?.id) return;
    let scheduled: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel(`company-admin-diary-jobs-${companyId}-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, (payload) => {
        const current = payload.new as Partial<JobRow> | undefined;
        const previous = payload.old as Partial<JobRow> | undefined;
        const relevant = isCompanyDiaryJobChangeRelevant(
          companyId,
          new Set(jobsRef.current.map((job) => job.id)),
          current,
          previous,
        );
        if (!relevant || document.visibilityState !== 'visible') return;
        if (scheduled) clearTimeout(scheduled);
        scheduled = setTimeout(() => { scheduled = null; void load(); }, 750);
      })
      .subscribe();
    return () => {
      if (scheduled) clearTimeout(scheduled);
      void supabase.removeChannel(channel);
    };
  }, [companyAdmin, companyId, fixtureData, load, user?.id]);
  useEffect(()=>{
    if(!exactJobId||!companyId||!user?.id)return;
    let cancelled=false;const userId=user.id;
    const finish=(found:boolean)=>{if(!cancelled)setExactBooking({id:exactJobId,companyId,userId,status:found?'found':'unavailable'})};
    setExactBooking(null);
    if(fixtureData){finish(fixtureData.jobs.some(job=>job.id===exactJobId&&isOperatingCompanyJob(job,companyId)));return;}
    void (async()=>{try {
      const result=await supabase.from('jobs').select('id,company_id,assigned_company_id,awarded_carrier_company_id,assigned_driver_id,status,current_status').eq('id',exactJobId).or(`company_id.eq.${companyId},assigned_company_id.eq.${companyId},awarded_carrier_company_id.eq.${companyId}`).maybeSingle();
      finish(!result.error&&!!result.data&&isOperatingCompanyJob(result.data as JobRow,companyId));
    }catch{finish(false)}})();
    return()=>{cancelled=true};
  },[exactJobId,companyId,user?.id,fixtureData]);
  useEffect(() => {
    try {
      if(companyAdmin){setSearch(EMPTY_SEARCH);setAppliedSearch(EMPTY_SEARCH);setSaveAsDefault(false);setCustomDateMode(false);}
      if(!defaultSearchKey)return;
      const stored = window.localStorage.getItem(defaultSearchKey);
      if (!stored) return;
      const parsed = JSON.parse(stored) as Partial<SearchState>;
      const restored = { ...EMPTY_SEARCH, ...parsed } as SearchState;
      setSearch(restored);
      setAppliedSearch(restored);
      setSaveAsDefault(true);
    } catch {
      if(defaultSearchKey)window.localStorage.removeItem(defaultSearchKey);
    }
  }, [defaultSearchKey,companyAdmin]);
  useEffect(() => {
    if (fixtureData && !deepJob) {
      setExpandedIds(new Set());
      return;
    }
    if (!deepJob || companyAdmin) return;
    setViewMode('split');
    setExpandedIds((current) => {
      const next = new Set(current);
      next.add(deepJob);
      return next;
    });
    setSelectedJobId(deepJob);
  }, [deepJob, fixtureData,companyAdmin]);

  const activeAccountDrivers = useMemo(() => drivers.filter(isActiveDriverAccount), [drivers]);
  const driverById = useMemo(() => new Map(drivers.map((driver) => [driver.id, driver])), [drivers]);
  const groupIdsByJob = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const membership of groupJobs) {
      const list = map.get(membership.job_id) ?? [];
      list.push(membership.group_id);
      map.set(membership.job_id, list);
    }
    return map;
  }, [groupJobs]);
  const groupById = useMemo(() => new Map(groups.map((group) => [group.id, group])), [groups]);

  const filtered = useMemo(() => {
    const from = appliedSearch.from.trim().toLowerCase();
    const to = appliedSearch.to.trim().toLowerCase();
    const reference = appliedSearch.reference.trim().toLowerCase();
    const customer = appliedSearch.customer.trim().toLowerCase();
    const memberDriver = appliedSearch.driver.trim().toLowerCase();
    const bookedBy = appliedSearch.bookedBy.trim().toLowerCase();
    const fromDate = appliedSearch.dateFrom ? new Date(`${appliedSearch.dateFrom}T00:00:00`).getTime() : null;
    const toDate = appliedSearch.dateTo ? new Date(`${appliedSearch.dateTo}T23:59:59`).getTime() : null;

    return jobs
      .filter((job) => matchesTab(job, tab, reviewsByJob[job.id] ?? [], companyId))
      .filter((job) => !selectedGroupFilter || (groupIdsByJob.get(job.id) ?? []).includes(selectedGroupFilter))
      .filter((job) => appliedSearch.scope === 'all' || (appliedSearch.scope === 'ours' ? job.company_id === companyId : job.company_id !== companyId))
      .filter((job) => !from || `${job.pickup_location ?? ''} ${job.pickup_postcode ?? ''}`.toLowerCase().includes(from))
      .filter((job) => !to || `${job.delivery_location ?? ''} ${job.delivery_postcode ?? ''}`.toLowerCase().includes(to))
      .filter((job) => !reference || `${job.id} ${job.customer_reference ?? ''} ${job.booking_reference ?? ''}`.toLowerCase().includes(reference))
      .filter((job) => !customer || String(job.client_name ?? '').toLowerCase().includes(customer))
      .filter((job) => {
        if (!memberDriver) return true;
        const detail = intelligence.jobDetailById.get(job.id);
        const driver = job.assigned_driver_id ? driverById.get(job.assigned_driver_id) : undefined;
        return [
          job.assigned_driver_id,
          driver?.display_name,
          driver?.email,
          detail?.ownerCompanyName,
          detail?.awardedCompanyName,
          detail?.executionCompanyName,
        ].filter(Boolean).join(' ').toLowerCase().includes(memberDriver);
      })
      .filter((job) => {
        if (!bookedBy) return true;
        const detail = intelligence.jobDetailById.get(job.id);
        return [detail?.createdByUserId, detail?.createdByName, detail?.createdByEmail]
          .filter(Boolean).join(' ').toLowerCase().includes(bookedBy);
      })
      .filter((job) => companyAdmin?diaryTimeMatches(job.pickup_datetime,appliedSearch.pickupWindow):timeWindowMatches(job.pickup_datetime, appliedSearch.pickupWindow))
      .filter((job) => companyAdmin?diaryTimeMatches(job.delivery_datetime,appliedSearch.deliveryWindow):timeWindowMatches(job.delivery_datetime, appliedSearch.deliveryWindow))
      .filter((job) => {
        if(companyAdmin)return diaryDateMatches(job.pickup_datetime,appliedSearch.dateFrom,appliedSearch.dateTo);
        if (!fromDate && !toDate) return true;
        if (!job.pickup_datetime) return false;
        const timestamp = new Date(job.pickup_datetime).getTime();
        if (Number.isNaN(timestamp)) return false;
        if (fromDate && timestamp < fromDate) return false;
        if (toDate && timestamp > toDate) return false;
        return true;
      });
  }, [appliedSearch, companyId, driverById, groupIdsByJob, intelligence.jobDetailById, jobs, reviewsByJob, selectedGroupFilter, tab,companyAdmin]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visible = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const openCalendarBooking = (jobId:string) => {
    const index=filtered.findIndex(job=>job.id===jobId);
    if(index<0)return;
    setPage(Math.floor(index/pageSize)+1);
    setSelectedJobId(jobId);
    setExpandedIds(current=>new Set([...current,jobId]));
    setViewMode('split');
  };
  const allVisibleExpanded = visible.length > 0 && visible.every((job) => expandedIds.has(job.id));
  useEffect(() => { setPage(1); }, [tab, appliedSearch, pageSize, selectedGroupFilter]);
  useEffect(() => {
    if (viewMode !== 'split') return;
    if (selectedJobId && visible.some((job) => job.id === selectedJobId)) return;
    setSelectedJobId(visible[0]?.id ?? null);
  }, [selectedJobId, viewMode, visible]);

  const toggleExpandAll = () => {
    const shouldExpand = !allVisibleExpanded;
    setExpandedIds((current) => {
      const next = new Set(current);
      for (const job of visible) {
        if (shouldExpand) next.add(job.id);
        else next.delete(job.id);
      }
      return next;
    });
  };

  const toggleJob = (jobId: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(jobId)) next.delete(jobId);
      else next.add(jobId);
      return next;
    });
  };

  const openJobTab = (jobId: string, tabId: JobSheetTab) => {
    setDetailTabByJob((current) => ({ ...current, [jobId]: tabId }));
    setSelectedJobId(jobId);
    setExpandedIds((current) => {
      const next = new Set(current);
      next.add(jobId);
      return next;
    });
  };

  const assignDriver = async (job: JobRow) => {
    const driverId = driverSelections[job.id];
    if (!driverId) { setError('Choose an active driver account before allocation. Full operational eligibility is verified by the server.'); return; }
    setAssigning(job.id); setError(''); setNotice('');
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error('Session expired.');
      const response = await fetch(`/api/admin/jobs/${encodeURIComponent(job.id)}/assign-driver`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverId, expectedDriverId: job.assigned_driver_id ?? null }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Driver allocation failed.');
      setNotice('Driver allocated successfully.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Driver allocation failed.');
    } finally { setAssigning(null); }
  };

  const cancelJob = async (job: JobRow) => {
    if (!companyId || job.company_id !== companyId) {
      setError('Only the load-owning company can cancel this booking.');
      return;
    }
    const reason = window.prompt('Cancellation reason (optional; minimum 5 characters if supplied):', '')?.trim();
    if (reason === undefined) return;
    if (reason.length > 0 && reason.length < 5) {
      setError('Cancellation reason must be at least 5 characters when supplied.');
      return;
    }
    if (!window.confirm('Confirm cancellation for this booking? Awarded or assigned work may create a cancellation request instead of cancelling immediately.')) return;

    setManagingJobId(job.id);
    setError('');
    setNotice('');
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error('Session expired.');
      const response = await fetch(`/api/admin/jobs/${encodeURIComponent(job.id)}/manage`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel', companyId, ...(reason ? { reason } : {}) }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string; cancellationRequested?: boolean };
      if (!response.ok) throw new Error(payload.error || 'Booking cancellation failed.');
      setNotice(payload.cancellationRequested ? 'Cancellation request submitted for the awarded / assigned booking.' : 'Booking cancelled successfully.');
      await load();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'Booking cancellation failed.');
    } finally {
      setManagingJobId(null);
    }
  };

  const openFeedback = (job: JobRow) => {
    const existing = reviewsByJob[job.id]?.[0];
    setFeedbackJobId(job.id);
    setFeedbackRating(existing?.rating ?? 5);
    setFeedbackComment(existing?.comment ?? '');
    setError('');
  };

  const saveFeedback = async () => {
    if (!feedbackJobId || !companyId) return;
    setFeedbackSaving(true);
    setError('');
    setNotice('');
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error('Session expired.');
      const response = await fetch(`/api/admin/jobs/${encodeURIComponent(feedbackJobId)}/feedback`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId, rating: feedbackRating, comment: feedbackComment }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string; updated?: boolean };
      if (!response.ok) throw new Error(payload.error || 'Company feedback could not be saved.');
      setNotice(payload.updated ? 'Company feedback updated.' : 'Company feedback saved.');
      setFeedbackJobId(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Company feedback could not be saved.');
    } finally {
      setFeedbackSaving(false);
    }
  };

  const applySavedView = (viewId: string) => {
    setSelectedSavedViewId(viewId);
    if (!viewId) return;
    const view = savedViews.find((item) => item.id === viewId);
    if (!view) return;
    const restored = { ...EMPTY_SEARCH, ...(view.filters ?? {}) } as SearchState;
    setSearch(restored);
    setAppliedSearch(restored);
    setNotice(`Saved view “${view.name}” applied.`);
  };

  const saveNamedView = async () => {
    if (!companyId || !user?.id) return;
    const name = savedViewName.trim();
    if (!name) {
      setError('Enter a name for the saved Diary view.');
      return;
    }
    setError('');
    const now = new Date().toISOString();
    const { data, error: saveError } = await supabase
      .from('diary_saved_views')
      .upsert({ company_id: companyId, user_id: user.id, name, filters: search, updated_at: now }, { onConflict: 'company_id,user_id,name' })
      .select('id, name, filters, updated_at')
      .single();
    if (saveError || !data) {
      setError('Saved Diary view could not be stored.');
      return;
    }
    const saved = data as DiarySavedViewRow;
    setSavedViews((current) => [...current.filter((item) => item.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)));
    setSelectedSavedViewId(saved.id);
    setSavedViewName('');
    setNotice(`Saved view “${saved.name}” stored for your account.`);
  };

  const deleteSavedView = async () => {
    if (!selectedSavedViewId || !companyId || !user?.id) return;
    const selected = savedViews.find((item) => item.id === selectedSavedViewId);
    if (!selected || !window.confirm(`Delete saved view “${selected.name}”?`)) return;
    const { error: deleteError } = await supabase
      .from('diary_saved_views')
      .delete()
      .eq('id', selectedSavedViewId)
      .eq('company_id', companyId)
      .eq('user_id', user.id);
    if (deleteError) {
      setError('Saved Diary view could not be deleted.');
      return;
    }
    setSavedViews((current) => current.filter((item) => item.id !== selectedSavedViewId));
    setSelectedSavedViewId('');
    setNotice(`Saved view “${selected.name}” deleted.`);
  };

  const createDiaryGroup = async () => {
    if (!companyId || !user?.id || !canManageDiaryGroups) return;
    const name = newGroupName.trim();
    if (!name) { setError('Enter a group name.'); return; }
    setGroupWorking(true); setError('');
    const { data, error: createError } = await supabase
      .from('diary_groups')
      .insert({ company_id: companyId, name, created_by: user.id })
      .select('id, name, created_at, updated_at')
      .single();
    setGroupWorking(false);
    if (createError || !data) {
      setError(createError?.code === '23505' ? 'A Diary group with this name already exists.' : 'Diary group could not be created.');
      return;
    }
    const group = data as DiaryGroupRow;
    setGroups((current) => [...current, group].sort((a, b) => a.name.localeCompare(b.name)));
    setGroupNameDrafts((current) => ({ ...current, [group.id]: group.name }));
    setNewGroupName('');
    setNotice(`Diary group “${group.name}” created.`);
  };

  const renameDiaryGroup = async (groupId: string) => {
    if (!companyId || !canManageDiaryGroups) return;
    const name = (groupNameDrafts[groupId] ?? '').trim();
    if (!name) { setError('Group name cannot be empty.'); return; }
    setGroupWorking(true); setError('');
    const { data, error: renameError } = await supabase
      .from('diary_groups')
      .update({ name, updated_at: new Date().toISOString() })
      .eq('id', groupId).eq('company_id', companyId)
      .select('id, name, created_at, updated_at').single();
    setGroupWorking(false);
    if (renameError || !data) {
      setError(renameError?.code === '23505' ? 'A Diary group with this name already exists.' : 'Diary group could not be renamed.');
      return;
    }
    const updated = data as DiaryGroupRow;
    setGroups((current) => current.map((group) => group.id === groupId ? updated : group).sort((a, b) => a.name.localeCompare(b.name)));
    setNotice(`Diary group renamed to “${updated.name}”.`);
  };

  const deleteDiaryGroup = async (groupId: string) => {
    if (!companyId || !canManageDiaryGroups) return;
    const group = groups.find((item) => item.id === groupId);
    if (!group || !window.confirm(`Delete Diary group “${group.name}”? Bookings will not be deleted.`)) return;
    setGroupWorking(true); setError('');
    const { error: deleteError } = await supabase.from('diary_groups').delete().eq('id', groupId).eq('company_id', companyId);
    setGroupWorking(false);
    if (deleteError) { setError('Diary group could not be deleted.'); return; }
    setGroups((current) => current.filter((item) => item.id !== groupId));
    setGroupJobs((current) => current.filter((item) => item.group_id !== groupId));
    setGroupNameDrafts((current) => { const next = { ...current }; delete next[groupId]; return next; });
    if (selectedGroupFilter === groupId) setSelectedGroupFilter('');
    setNotice(`Diary group “${group.name}” deleted.`);
  };

  const addJobToGroup = async (jobId: string, groupId: string) => {
    if (!groupId || !companyId || !user?.id || !canManageDiaryGroups) return;
    const { error: addError } = await supabase.from('diary_group_jobs').upsert(
      { group_id: groupId, job_id: jobId, company_id: companyId, added_by: user.id },
      { onConflict: 'group_id,job_id', ignoreDuplicates: true },
    );
    if (addError) { setError('Booking could not be added to this Diary group.'); return; }
    setGroupJobs((current) => current.some((item) => item.group_id === groupId && item.job_id === jobId) ? current : [...current, { group_id: groupId, job_id: jobId }]);
    setNotice('Booking added to Diary group.');
  };

  const removeJobFromGroup = async (jobId: string, groupId: string) => {
    if (!companyId || !canManageDiaryGroups) return;
    const { error: removeError } = await supabase.from('diary_group_jobs').delete()
      .eq('group_id', groupId).eq('job_id', jobId).eq('company_id', companyId);
    if (removeError) { setError('Booking could not be removed from this Diary group.'); return; }
    setGroupJobs((current) => current.filter((item) => !(item.group_id === groupId && item.job_id === jobId)));
    setNotice('Booking removed from Diary group.');
  };

  const applySearch = () => {
    if(companyAdmin&&((search.dateFrom&&!validDiaryDate(search.dateFrom))||(search.dateTo&&!validDiaryDate(search.dateTo))||(search.dateFrom&&search.dateTo&&search.dateFrom>search.dateTo))){setSearchError('Enter a valid date range. From must not be after To.');return;}
    setSearchError('');
    setAppliedSearch(search);
    if (saveAsDefault&&defaultSearchKey) window.localStorage.setItem(defaultSearchKey, JSON.stringify(search));
  };
  const clearSearch = () => {
    setSearchError('');setCustomDateMode(false);
    setSearch(EMPTY_SEARCH);
    setAppliedSearch(EMPTY_SEARCH);
    setSelectedGroupFilter('');
    setSelectedSavedViewId('');
    setPage(1);
  };
  const datePresetToday = new Date();
  const datePresetTomorrow = new Date(datePresetToday.getTime() + 86400000);
  const localDateKey = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const todayKey = companyAdmin?londonDay(datePresetToday):localDateKey(datePresetToday);
  const tomorrowKey = companyAdmin?diaryTomorrow(datePresetToday):localDateKey(datePresetTomorrow);
  const datePreset = companyAdmin&&customDateMode?'custom':!search.dateFrom && !search.dateTo ? 'anytime' : search.dateFrom === todayKey && search.dateTo === todayKey ? 'today' : search.dateFrom === tomorrowKey && search.dateTo === tomorrowKey ? 'tomorrow' : 'custom';
  const setDatePreset = (value: string) => {
    if(companyAdmin)setCustomDateMode(value==='custom');
    if (value === 'anytime') setSearch((current) => ({ ...current, dateFrom: '', dateTo: '' }));
    else if (value === 'today') setSearch((current) => ({ ...current, dateFrom: todayKey, dateTo: todayKey }));
    else if (value === 'tomorrow') setSearch((current) => ({ ...current, dateFrom: tomorrowKey, dateTo: tomorrowKey }));
  };
  const toggleDefaultSearch = (checked: boolean) => {
    setSaveAsDefault(checked);
    if(!defaultSearchKey)return;
    if (checked) window.localStorage.setItem(defaultSearchKey, JSON.stringify(companyAdmin?appliedSearch:search));
    else window.localStorage.removeItem(defaultSearchKey);
  };

  const diaryAdvancedFilters = <details className="rounded-md border p-3"><summary className="cursor-pointer text-sm font-medium">Advanced search and saved views</summary><OriginalPanel title="Search Panel" bodyClassName="grid gap-3 p-4" className="mt-3">
          <div className="flex flex-wrap gap-2">
            <OriginalButton variant="secondary" onClick={() => router.push('/admin/marketplace/directory')}>Contacts</OriginalButton>
            <OriginalButton variant="secondary" onClick={() => router.push('/admin/finance')}>Payment Report</OriginalButton>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <fieldset className="min-w-0 space-y-1"><legend className="text-xs font-medium">Booking Scope</legend><label className="flex items-center gap-2 text-sm"><input type="radio" name="diary-booking-scope" value="all" checked={search.scope === 'all'} onChange={() => setSearch((current) => ({ ...current, scope: 'all' }))} /> All</label><label className="flex items-center gap-2 text-sm"><input type="radio" name="diary-booking-scope" value="subcontracted" checked={search.scope === 'subcontracted'} onChange={() => setSearch((current) => ({ ...current, scope: 'subcontracted' }))} /> Jobs Sub-contracted</label><label className="flex items-center gap-2 text-sm"><input type="radio" name="diary-booking-scope" value="ours" checked={search.scope === 'ours'} onChange={() => setSearch((current) => ({ ...current, scope: 'ours' }))} /> Our Bookings</label></fieldset>
            <label className="grid gap-1 text-sm">Date:<OriginalSelect value={datePreset} onChange={(event) => setDatePreset(event.target.value)}><option value="anytime">Anytime</option><option value="today">Today</option><option value="tomorrow">Tomorrow</option>{companyAdmin || datePreset === 'custom' ? <option value="custom">Custom date</option> : null}</OriginalSelect></label>
            {companyAdmin&&datePreset==='custom'&&<><label className="grid gap-1 text-sm">Pickup date from:<OriginalInput type="date" value={search.dateFrom} onChange={event=>setSearch(current=>({...current,dateFrom:event.target.value}))}/></label><label className="grid gap-1 text-sm">Pickup date to:<OriginalInput type="date" value={search.dateTo} onChange={event=>setSearch(current=>({...current,dateTo:event.target.value}))}/></label></>}
            {companyAdmin&&<><label className="grid gap-1 text-sm">Collection location:<OriginalInput value={search.from} onChange={event=>setSearch(current=>({...current,from:event.target.value}))} placeholder="Town or postcode"/></label><label className="grid gap-1 text-sm">Delivery location:<OriginalInput value={search.to} onChange={event=>setSearch(current=>({...current,to:event.target.value}))} placeholder="Town or postcode"/></label></>}
            {searchError&&<AlertBanner tone="danger">{searchError}</AlertBanner>}
            <label className="grid gap-1 text-sm">Pickup Time Within:<OriginalSelect value={search.pickupWindow} onChange={(event) => setSearch((current) => ({ ...current, pickupWindow: event.target.value as SearchState['pickupWindow'] }))}><option value="any">Any</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option></OriginalSelect></label>
            <label className="grid gap-1 text-sm">Delivery Time Within:<OriginalSelect value={search.deliveryWindow} onChange={(event) => setSearch((current) => ({ ...current, deliveryWindow: event.target.value as SearchState['deliveryWindow'] }))}><option value="any">Any</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option></OriginalSelect></label>
            <label className="grid gap-1 text-sm">Load ID / Ref:<OriginalInput value={search.reference} onChange={(event) => setSearch((current) => ({ ...current, reference: event.target.value }))} placeholder="Job, customer or booking ref" /></label>
            <label className="grid gap-1 text-sm">Member / Driver:<OriginalInput value={search.driver} onChange={(event) => setSearch((current) => ({ ...current, driver: event.target.value }))} placeholder="Member or driver" /></label>
            <label className="grid gap-1 text-sm">Booked by:<OriginalInput value={search.bookedBy} onChange={(event) => setSearch((current) => ({ ...current, bookedBy: event.target.value }))} placeholder="Name, email or user ID" /></label>
            <label className="grid gap-1 text-sm">Customer Name:<OriginalInput value={search.customer} onChange={(event) => setSearch((current) => ({ ...current, customer: event.target.value }))} placeholder="Customer name" /></label>
            <div className="min-w-0 space-y-2"><p className="text-xs font-medium">Groups</p><div className="flex flex-wrap items-center gap-2"><OriginalSelect value={selectedGroupFilter} onChange={(event) => setSelectedGroupFilter(event.target.value)}><option value="">All groups</option>{groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</OriginalSelect>{canManageDiaryGroups && <OriginalButton variant="secondary" onClick={() => setGroupManagerOpen(true)}>Add / Edit Groups</OriginalButton>}</div></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={saveAsDefault} onChange={(event) => toggleDefaultSearch(event.target.checked)} /> Save as Default</label>
            <div className="flex flex-wrap items-center gap-2"><OriginalButton variant="positive" onClick={applySearch}>Search</OriginalButton><OriginalButton variant="secondary" onClick={clearSearch}>Clear</OriginalButton></div>
            <details><summary className="cursor-pointer text-sm font-medium">Saved Views</summary><div className="grid gap-2 pt-2"><OriginalSelect value={selectedSavedViewId} onChange={(event) => applySavedView(event.target.value)}><option value="">Select saved view</option>{savedViews.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}</OriginalSelect><OriginalInput value={savedViewName} onChange={(event) => setSavedViewName(event.target.value.slice(0, 80))} placeholder="Save current view as..." /><div className="flex flex-wrap items-center gap-2"><OriginalButton variant="secondary" onClick={() => void saveNamedView()}>Save View</OriginalButton><OriginalButton variant="secondary" disabled={!selectedSavedViewId} onClick={() => void deleteSavedView()}>Delete</OriginalButton></div></div></details>
          </div>
        </OriginalPanel></details>;
  const diaryViewControls = <div className="flex rounded-lg bg-muted p-0.5" role="group" aria-label="Diary view mode">
      {(['list','split','calendar'] as const).map(mode => <button key={mode} type="button" onClick={() => mode==='list'?setViewMode('list'):mode==='split'?setViewMode('split'):setViewMode('calendar')} aria-pressed={viewMode===mode} className={'cursor-pointer rounded-md px-3 py-1 text-xs font-medium capitalize '+(viewMode===mode?'bg-card shadow-sm':'text-muted-foreground')}>{mode==='list'?'List View':mode==='split'?'Split View':'Calendar View'}</button>)}
    </div>;
  const diaryActions = <><OriginalButton variant="secondary" disabled={!visible.length || viewMode==='calendar'} onClick={toggleExpandAll}>{allVisibleExpanded?'Collapse All Entries':'Expand All Entries'}</OriginalButton><OriginalButton variant="secondary" disabled={loading} onClick={()=>void load()}>{loading?'Refreshing…':'Refresh'}</OriginalButton></>;
  const diaryStateControls = <div className="flex flex-wrap rounded-lg bg-muted p-0.5" role="tablist" aria-label="Diary states">
      {diaryTabs.map(item=><button key={item.id} type="button" role="tab" aria-selected={tab===item.id} onClick={()=>setTab(item.id)} className={'cursor-pointer rounded-md px-3 py-1 text-xs font-medium '+(tab===item.id?'bg-card shadow-sm':'text-muted-foreground')}>{item.label}</button>)}
    </div>;
  const diaryPagination = viewMode!=='calendar'?<div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm">Items per Page: <OriginalSelect size="sm" value={pageSize} onChange={event=>setPageSize(Number(event.target.value))}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></OriginalSelect></label>
      <OriginalButton variant="ghost" size="icon-sm" disabled={safePage<=1} onClick={()=>setPage(current=>Math.max(1,current-1))} aria-label="Previous Diary page">‹</OriginalButton>
      <span className="text-xs tabular-nums">{filtered.length===0?'0':`${(safePage-1)*pageSize+1}-${Math.min(safePage*pageSize,filtered.length)} of ${filtered.length}`}</span>
      <OriginalButton variant="ghost" size="icon-sm" disabled={safePage>=totalPages} onClick={()=>setPage(current=>Math.min(totalPages,current+1))} aria-label="Next Diary page">›</OriginalButton>
    </div>:null;
  const diarySupplement = <div className="space-y-3" data-hercules-original-diary-register>
      {viewMode==='calendar'?<OriginalPanel title="Register controls" actions={diaryActions} bodyClassName="flex flex-wrap items-center gap-2 p-3">{diaryViewControls}{diaryStateControls}</OriginalPanel>:<OriginalPageHeader eyebrow="Operations" title="Diary" description="Collections and deliveries, booking states and authorised operational detail." actions={diaryActions} toolbar={<>{diaryViewControls}{diaryStateControls}{diaryPagination}</>}/>}
      {diaryAdvancedFilters}
    </div>;
  return (
    <div className="hercules-original-surface" data-hercules-carrier-diary><OriginalPageContainer className="max-w-none">
      {error && <AlertBanner tone="danger">{error}</AlertBanner>}
      {notice && <AlertBanner tone="success">{notice}</AlertBanner>}

      {companyAdmin&&exactJobId&&<OriginalPanel title="Requested booking" actions={<OriginalButton variant="secondary" onClick={()=>router.replace('/admin/diary')}>Close booking</OriginalButton>} bodyClassName="p-3">{exactBooking?.id===exactJobId&&exactBooking.companyId===companyId&&exactBooking.userId===user?.id?exactBooking.status==='found'?<CompanyJobSheetPanel key={exactJobId} jobId={exactJobId} mode="carrier"/>:<AlertBanner tone="warning">This booking is unavailable in the active company's operational Diary.</AlertBanner>:<p role="status">Checking booking access…</p>}</OriginalPanel>}
      <div className="min-w-0">


        <main className="min-w-0 space-y-3">
          {(viewMode!=='calendar' || loading || (!!error && !jobs.length)) && diarySupplement}
                    {loading ? (
            <div className="rounded-xl border bg-card p-4"><EmptyState compact title="Loading Diary…" /></div>
          ) : error && !jobs.length ? <EmptyState title="Diary unavailable" description="Refresh to retry loading records."/> : viewMode==='calendar' ? <HerculesDiary onList={()=>setViewMode('list')} onRefresh={()=>void load()} registerControls={diarySupplement} key={appliedSearch.dateFrom||'all-dates'} jobs={filtered.map(job=>({...job,driverName:job.assigned_driver_id?driverById.get(job.assigned_driver_id)?.display_name:null}))} conflictJobs={jobs} allowDriverFilter onOpen={openCalendarBooking} initialDay={appliedSearch.dateFrom||undefined}/> : visible.length === 0 ? (
            <div className="rounded-xl border bg-card p-4"><EmptyState compact title="No bookings in this view" description="Adjust the status or search filters." /></div>
          ) : viewMode === 'split' ? (
            <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
              <div className="min-w-0 space-y-2" aria-label="Diary split booking list">
                {visible.map((job) => {
                  const stage = classifyWorkspaceJobStage(job);
                  const status = effectiveStatus(job);
                  const driver = job.assigned_driver_id ? driverById.get(job.assigned_driver_id) : undefined;
                  const selected = selectedJobId === job.id;
                  return (
                    <article key={job.id} className={'rounded-xl border bg-card p-2 '+(selected?'ring-2 ring-primary':'')} data-state={status}>
                      <button type="button" onClick={() => setSelectedJobId(job.id)} aria-pressed={selected} style={{ width: '100%', border: 0, background: 'transparent', padding: 8, textAlign: 'left', cursor: 'pointer' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                          <span style={{ minWidth: 0 }}>
                            <strong style={{ display: 'block', fontSize: 12 }}>{job.pickup_postcode ?? job.pickup_location ?? 'Collection'} → {job.delivery_postcode ?? job.delivery_location ?? 'Delivery'}</strong>
                            <span style={{ display: 'block', color: '#64748b', fontSize: 11, marginTop: 2 }}>#{job.id.slice(0, 8).toUpperCase()} · {when(job.pickup_datetime)}</span>
                            <span style={{ display: 'block', color: '#64748b', fontSize: 11, marginTop: 2 }}>{driver?.display_name ?? driver?.email ?? (job.assigned_driver_id ? 'Assigned driver' : 'Unallocated')} · {(job.vehicle_type ?? 'Vehicle not supplied').replace(/_/g, ' ')}</span>
                          </span>
                          <StatusBadge value={workspaceJobOperationalLabel(job)} tone={stageTone(job)} />
                        </div>
                      </button>
                      {!job.assigned_driver_id && (stage === 'awarded' || stage === 'allocated') && (
                        <div style={{ display: 'flex', gap: 4, padding: '0 8px 8px', alignItems: 'center' }}>
                          <select value={driverSelections[job.id] ?? ''} onChange={(event) => setDriverSelections((current) => ({ ...current, [job.id]: event.target.value }))} style={{ height: 28, minWidth: 0, flex: 1, border: '1px solid var(--ws-border)', borderRadius: 4 }}>
                            <option value="">Choose active driver</option>
                            {activeAccountDrivers.map((item) => <option key={item.id} value={item.id}>{item.display_name ?? item.email ?? 'Driver'} · {item.availability_status ?? 'availability unknown'}</option>)}
                          </select>
                          <ActionButton tone="success" disabled={assigning === job.id} onClick={() => void assignDriver(job)}>{assigning === job.id ? 'Allocating…' : 'Allocate'}</ActionButton>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
              <section className="min-w-0 rounded-xl border bg-card" aria-label="Diary split booking detail">
                {selectedJobId ? <CompanyJobSheetPanel jobId={selectedJobId} mode="carrier" initialTab={detailTabByJob[selectedJobId] ?? 'agreement'} /> : <EmptyState compact title="Select a booking" description="Choose a booking from the list to inspect its authorised operational detail." />}
              </section>
            </div>
          ) : (
            <div className="min-w-0 space-y-3">
              {visible.map((job) => {
                const open = expandedIds.has(job.id);
                const stage = classifyWorkspaceJobStage(job);
                const status = effectiveStatus(job);
                const driver = job.assigned_driver_id ? driverById.get(job.assigned_driver_id) : undefined;
                const distanceValue=job.job_distance_miles??job.distance_miles;
                const distance = companyAdmin&&knownPositiveNumber(distanceValue)===null?null:numberLabel(distanceValue,' mi');
                const weight = companyAdmin?(knownPositiveNumber(job.weight_kg)===null?null:numberLabel(job.weight_kg,' kg')):numberLabel(job.weight_kg, ' kg');
                const dimensions = companyAdmin&&[job.length_cm,job.width_cm,job.height_cm].some(v=>knownPositiveNumber(v)===null)?null:dimensionsLabel(job);
                const cargo = job.requested_cargo_label || job.cargo_type?.replace(/_/g, ' ') || 'Cargo not supplied';
                const requestedVehicle = job.requested_vehicle_label || job.requested_vehicle_type?.replace(/_/g, ' ') || job.vehicle_type?.replace(/_/g, ' ') || 'Vehicle not supplied';
                const operationalNotes = [job.special_requirements, job.access_restrictions].filter(Boolean).join(' · ');
                const detail = intelligence.jobDetailById.get(job.id) ?? null;
                const milestones = diaryMilestones(intelligence.eventsByJob.get(job.id) ?? []);
                const agreedRate = moneyLabel(detail?.agreedRate, detail?.currency ?? 'GBP');
                const bookedTo = detail?.awardedCompanyName ?? detail?.executionCompanyName ?? null;
                const counterpartyPhone = job.company_id === companyId ? detail?.awardedCompanyPhone : detail?.ownerCompanyPhone;
                const feedbackAvailable = isCompanyFeedbackEligible(job, companyId);
                const showFeedbackAction = fixtureData ? stage === 'completed' : canLeaveCompanyFeedback && feedbackAvailable;
                const pickupWhen = cxDiaryTimeParts(job.pickup_datetime, job.pickup_time_slot);
                const deliveryWhen = cxDiaryTimeParts(job.delivery_datetime, job.delivery_time_slot || (!job.delivery_datetime ? 'ASAP' : null));
                const driverLabel = driver?.display_name ?? driver?.email ?? (job.assigned_driver_id ? 'Assigned driver' : 'Unallocated');
                const cxBandLabel = stage === 'completed' ? 'Delivered' : workspaceJobOperationalLabel(job);
                const cxStatusLine = stage === 'completed' ? `Completed by ${driverLabel}` : stage === 'cancelled' ? 'Cancelled' : driverLabel;
                const cxStatusStamp = cxDiaryStamp(job.updated_at || job.delivery_datetime || job.pickup_datetime);
                const assignedGroupIds = groupIdsByJob.get(job.id) ?? [];
                const assignedGroups = assignedGroupIds.map((groupId) => groupById.get(groupId)).filter((group): group is DiaryGroupRow => Boolean(group));
                const availableGroups = groups.filter((group) => !assignedGroupIds.includes(group.id));
                return (
                  <HerculesDiaryBooking
                    key={job.id}
                    from={operationalLocationLabel(job.pickup_location, job.pickup_postcode, 'Collection not supplied')}
                    to={operationalLocationLabel(job.delivery_location, job.delivery_postcode, 'Delivery not supplied')}
                    pickup={pickupWhen}
                    delivery={deliveryWhen}
                    band={cxBandLabel}
                    statusLine={<strong>{cxStatusLine}</strong>}
                    statusStamp={cxStatusStamp ? <>@ {cxStatusStamp}</> : null}
                    loadId={job.id.slice(0, 8).toUpperCase()}
                    vehicle={requestedVehicle}
                    state={status}
                    stage={stage}
                    expanded={open}
                    footer={<HerculesDiaryActions
                      expanded={open}
                      onToggle={() => toggleJob(job.id)}
                      onOpenTab={(tab) => openJobTab(job.id, DIARY_JOB_SHEET_TABS[tab])}
                      feedback={showFeedbackAction ? <Button type="button" variant="secondary" onClick={() => openFeedback(job)}>{reviewsByJob[job.id]?.length ? 'Edit Feedback' : 'Leave Feedback'}</Button> : null}
                    />}
                    facts={<>
                      <DiaryFact label="Dist">{distance ?? 'Not Supplied'}</DiaryFact>
                      <DiaryFact label="Weight">{weight ?? 'Not Supplied'}</DiaryFact>
                      <DiaryFact label="Packaging">{job.pallets != null ? `${job.pallets} pallet${job.pallets === 1 ? '' : 's'}` : cargo}</DiaryFact>
                      <DiaryFact label="Dims">{dimensions ?? 'Not Supplied'}</DiaryFact>
                      {job.booking_reference && <DiaryFact label="Booking">{job.booking_reference}</DiaryFact>}
                      {job.customer_reference && <DiaryFact label="Customer ref">{job.customer_reference}</DiaryFact>}
                      {job.hard_copy_pod && <DiaryFact label="Hard-copy POD">{job.hard_copy_pod}</DiaryFact>}
                      {detail?.vehicleRegistration && <DiaryFact label="Vehicle reg">{detail.vehicleRegistration}</DiaryFact>}
                      {detail?.receivedBy && <DiaryFact label="Received by">{detail.receivedBy}</DiaryFact>}
                      {detail?.leftAt && <DiaryFact label="Left at">{detail.leftAt}</DiaryFact>}
                      {detail?.deliveredAt && <DiaryFact label="Delivered">{when(detail.deliveredAt)}</DiaryFact>}
                      {operationalNotes && <DiaryFact label="Load Notes" wide>{operationalNotes}</DiaryFact>}
                      {detail?.ownerCompanyName && <DiaryFact label="Posted by" wide>{detail.ownerCompanyName}{bookedTo ? ` · Booked to ${bookedTo}` : null}{counterpartyPhone ? <> · <a href={`tel:${counterpartyPhone.replace(/\s+/g, '')}`}>{counterpartyPhone}</a></> : null}</DiaryFact>}
                      {agreedRate && <DiaryFact label="Agreed rate">{agreedRate}</DiaryFact>}
                      {detail?.paymentTerms && <DiaryFact label="Payment terms">{detail.paymentTerms}</DiaryFact>}
                      {assignedGroups.map((group) => <DiaryFact key={`${job.id}-group-${group.id}`} label="Group">{group.name}{canManageDiaryGroups && <Button type="button" variant="ghost" size="xs" onClick={() => void removeJobFromGroup(job.id, group.id)} aria-label={`Remove booking from ${group.name}`}>×</Button>}</DiaryFact>)}
                    </>}
                  >
                    {open && (milestones.length > 0 || detail?.driverNotes || detail?.deliveryNotes) && <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                      {milestones.map((milestone) => <span key={`${job.id}-${milestone.eventType}`}><strong>{MILESTONE_LABELS[milestone.eventType]}</strong> {when(milestone.createdAt)}</span>)}
                      {detail?.driverNotes && <span><strong>Driver notes:</strong> {detail.driverNotes}</span>}
                      {detail?.deliveryNotes && <span><strong>Delivery notes:</strong> {detail.deliveryNotes}</span>}
                    </div>}
                    {open && <div className="flex flex-wrap items-center gap-2">
                      {!job.assigned_driver_id && (stage === 'awarded' || stage === 'allocated') && <span className="flex flex-wrap items-center gap-2"><select value={driverSelections[job.id] ?? ''} onChange={(event) => setDriverSelections((current) => ({ ...current, [job.id]: event.target.value }))}><option value="">Choose active driver</option>{activeAccountDrivers.map((item) => <option key={item.id} value={item.id}>{item.display_name ?? item.email ?? 'Driver'} · {item.availability_status ?? 'availability unknown'}</option>)}</select><ActionButton tone="success" disabled={assigning === job.id} onClick={() => void assignDriver(job)}>{assigning === job.id ? 'Allocating…' : 'Allocate'}</ActionButton></span>}
                      {canManageDiaryGroups && availableGroups.length > 0 && <select value="" aria-label="Add booking to Diary group" onChange={(event) => { const groupId = event.target.value; if (groupId) void addJobToGroup(job.id, groupId); }}><option value="">Add to group…</option>{availableGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select>}
                      {companyAdmin && canManageCompanyBookings && job.assigned_driver_id && stage === 'in_progress' && <ActionButton tone="secondary" onClick={() => openJobTab(job.id, 'progress')}>Update Status</ActionButton>}
                      {!['completed', 'cancelled', 'expired'].includes(stage) && <ActionButton tone="secondary" onClick={() => router.push(`/admin/freight-vision?jobId=${encodeURIComponent(job.id)}`)}>Track</ActionButton>}
                      <ActionButton tone="secondary" onClick={() => router.push(`/admin/messages?jobId=${encodeURIComponent(job.id)}`)}>Message</ActionButton>
                      {canManageCompanyBookings && job.company_id === companyId && <ActionButton tone="secondary" onClick={() => router.push(`/admin/jobs/${encodeURIComponent(job.id)}`)}>Edit</ActionButton>}
                      {canManageCompanyBookings && job.company_id === companyId && !['completed', 'cancelled', 'expired'].includes(stage) && <ActionButton tone="danger" disabled={managingJobId === job.id} onClick={() => void cancelJob(job)}>{managingJobId === job.id ? 'Cancelling…' : 'Cancel'}</ActionButton>}
                      {canManageCompanyBookings && job.company_id === companyId && ['completed', 'cancelled', 'expired'].includes(stage) && <ActionButton tone="secondary" onClick={() => router.push(`/admin/post-load?sourceJob=${encodeURIComponent(job.id)}&sourceAction=rebook`)}>Re-book</ActionButton>}
                      {canManageCompanyBookings && job.company_id === companyId && ['cancelled', 'expired'].includes(stage) && <ActionButton tone="secondary" onClick={() => router.push(`/admin/post-load?sourceJob=${encodeURIComponent(job.id)}&sourceAction=repost`)}>Re-post</ActionButton>}
                      <ActionButton tone="secondary" onClick={() => openJobTab(job.id, 'exception')}>Exception</ActionButton>
                      <ActionButton tone="secondary" onClick={() => openJobTab(job.id, 'payment')}>Payment</ActionButton>
                      <ActionButton tone="secondary" onClick={() => openJobTab(job.id, 'dispute')}>Dispute</ActionButton>
                    </div>}
                    {open && (fixtureData ? (
                      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <DiaryFact label="On my Way to Pickup">{when(job.pickup_datetime)}</DiaryFact>
                        <DiaryFact label="Loaded At">{when(job.pickup_datetime)}{job.customer_reference ? ` · Your Ref: ${job.customer_reference}` : null}</DiaryFact>
                        <DiaryFact label="On Site (Delivery) At">{when(job.delivery_datetime)}</DiaryFact>
                        <DiaryFact label={stage === 'completed' ? 'Delivered On' : 'Delivery ETA'}>{when(job.delivery_datetime)} · {job.pod_generated ? 'POD generated' : 'POD pending'}</DiaryFact>
                      </dl>
                    ) : <CompanyJobSheetPanel jobId={job.id} mode="carrier" initialTab={detailTabByJob[job.id] ?? 'agreement'} />)}
                  </HerculesDiaryBooking>
                );
              })}
            </div>

          )}

        </main>
      </div>

      {groupManagerOpen && <WorkspaceDialog
        ariaLabel="Add or edit Diary groups"
        title="Add / Edit Groups"
        description="Groups organise bookings inside this company workspace only."
        onDismiss={() => setGroupManagerOpen(false)}
        dismissDisabled={groupWorking}
        actions={<ActionButton tone="secondary" disabled={groupWorking} onClick={() => setGroupManagerOpen(false)}>Close</ActionButton>}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 6 }}><input value={newGroupName} onChange={(event) => setNewGroupName(event.target.value.slice(0, 80))} placeholder="New group name" aria-label="New Diary group name" /><ActionButton tone="success" disabled={groupWorking || !newGroupName.trim()} onClick={() => void createDiaryGroup()}>Add Group</ActionButton></div>
        {groups.length === 0 ? <EmptyState compact title="No Diary groups yet" description="Create a group to organise bookings for your company team." /> : <div style={{ display: 'grid', gap: 6 }}>{groups.map((group) => <div key={group.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto auto', gap: 6, alignItems: 'center', border: '1px solid #e2e8f0', borderRadius: 4, padding: 6 }}><input value={groupNameDrafts[group.id] ?? group.name} onChange={(event) => setGroupNameDrafts((current) => ({ ...current, [group.id]: event.target.value.slice(0, 80) }))} aria-label={`Rename ${group.name}`} /><ActionButton tone="secondary" disabled={groupWorking || !(groupNameDrafts[group.id] ?? '').trim() || (groupNameDrafts[group.id] ?? '').trim() === group.name} onClick={() => void renameDiaryGroup(group.id)}>Save</ActionButton><ActionButton tone="danger" disabled={groupWorking} onClick={() => void deleteDiaryGroup(group.id)}>Delete</ActionButton></div>)}</div>}
      </WorkspaceDialog>}

      {feedbackJobId && <WorkspaceDialog
        ariaLabel="Company feedback"
        title="Company feedback"
        description="Rate the external carrier for this completed booking. One company review is kept per booking."
        width={520}
        onDismiss={() => setFeedbackJobId(null)}
        dismissDisabled={feedbackSaving}
        actions={<><ActionButton tone="secondary" disabled={feedbackSaving} onClick={() => setFeedbackJobId(null)}>Cancel</ActionButton><ActionButton tone="success" disabled={feedbackSaving} onClick={() => void saveFeedback()}>{feedbackSaving ? 'Saving…' : 'Save Feedback'}</ActionButton></>}
      >
        <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 700, color: '#334155' }}>RATING<select value={feedbackRating} onChange={(event) => setFeedbackRating(Number(event.target.value))}>{[5,4,3,2,1].map((rating) => <option key={rating} value={rating}>{rating} / 5</option>)}</select></label>
        <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 700, color: '#334155' }}>COMMENT<textarea value={feedbackComment} onChange={(event) => setFeedbackComment(event.target.value.slice(0, 2000))} rows={5} placeholder="Operational feedback about this booking" /></label>
      </WorkspaceDialog>}
    </OriginalPageContainer></div>
  );
}
