'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import DriverWorkspaceShell from '../_components/DriverWorkspaceShell';
import DriverInvoicePreviewModal from '../_components/DriverInvoicePreviewModal';
import { useAuth } from '../../components/AuthContext';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';
import { classifyWorkspaceJobStage, workspaceJobOperationalLabel } from '../../../lib/jobs/workspaceJobStage';
import { getCanonicalDiaryTabs, matchesCanonicalDiaryBucket, type CanonicalDiaryBucket } from '../../../lib/diary/canonicalDiary';
import { hasCompletePodEvidence } from '../../../lib/jobs/podCompletion';
import { isDeliveredAwaitingPod } from '../../../lib/jobs/podCompletion';
import { MemberIdentityLink } from '../../components/workspace/MemberProfile';
import HerculesDiary from '../../components/workspace/hercules/diary';
import { CompanyJobSheetPanel } from '../../components/workspace/CompanyJobSheetPanel';
import { CompanyFeedbackDialog } from '../../components/workspace/CompanyFeedbackDialog';
import { AlertBanner } from '../../components/workspace/WorkspaceUI';
import { canLeaveCompanyFeedback, canonicalFeedbackState } from '../../../lib/feedback/canonicalFeedback';
import { useVisibleRefresh } from '../../components/workspace/useVisibleRefresh';
import HerculesDiaryBooking, { HerculesDiaryActions } from '../../components/workspace/hercules/diary-booking';
import { operationalLocationLabel } from '../../components/workspace/locationPresentation';
import { Button } from '../../components/workspace/hercules/original-button';
import PageContainer from '../../components/workspace/hercules/page-container';
import Panel from '../../components/workspace/hercules/panel';
import PageHeader from '../../components/workspace/hercules/page-header';
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from '../../components/workspace/hercules/empty';
import OwnerJobDocuments from '../_components/OwnerJobDocuments';

function DiaryEmpty({ title, description, compact = false }: { title: string; description?: string; compact?: boolean }) {
  return <Empty className={compact ? 'p-4' : undefined} role="status"><EmptyHeader><EmptyTitle>{title}</EmptyTitle>{description && <EmptyDescription>{description}</EmptyDescription>}</EmptyHeader></Empty>;
}

type CompanyRelation = { name: string } | Array<{ name: string }> | null;
type TimeWindow = 'any' | '2' | '4' | '8' | '24';
type DateRange = 'any' | 'today' | '7d' | '30d';
type ArchiveFilter = 'all' | 'active' | 'closed';
type HistoryFilter = CanonicalDiaryBucket;
type DetailTab = 'pod' | 'order' | 'notes' | 'history' | 'documents' | 'invoice';
type StatusHistoryEntry = { status?: string | null; timestamp?: string | null; at?: string | null };

type HistoryJob = {
  id: string;
  company_id: string;
  assigned_company_id?: string | null;
  awarded_carrier_company_id?: string | null;
  status: string;
  current_status: string | null;
  assigned_driver_id: string | null;
  pickup_location: string | null;
  pickup_postcode: string | null;
  delivery_location: string | null;
  delivery_postcode: string | null;
  pickup_datetime: string | null;
  delivery_datetime: string | null;
  collection_window_start: string | null;
  delivery_window_start: string | null;
  deadline_at: string | null;
  vehicle_type: string | null;
  requested_vehicle_label: string | null;
  cargo_type: string | null;
  requested_cargo_label: string | null;
  weight_kg: number | null;
  pallets: number | null;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  cargo_value_gbp: number | null;
  load_details: string | null;
  load_notes: string | null;
  collection_notes: string | null;
  delivery_notes: string | null;
  driver_notes: string | null;
  collection_contact_name: string | null;
  collection_contact_phone: string | null;
  delivery_contact_name: string | null;
  delivery_contact_phone: string | null;
  purchase_order_number: string | null;
  special_requirements: string | null;
  access_restrictions: string | null;
  document_checklist: string[] | null;
  hard_copy_pod: string | null;
  pod_required: boolean | null;
  pod_generated: boolean | null;
  pod_generated_at: string | null;
  pod_photos: unknown[] | null;
  delivery_photos: string[] | null;
  delivery_signature_data: unknown;
  client_signature_name: string | null;
  status_history: StatusHistoryEntry[] | null;
  feedback_status: string | null;
  broker_pod_review_status: string | null;
  broker_pod_review_note: string | null;
  updated_at: string | null;
  created_at: string | null;
  customer_reference: string | null;
  booking_reference: string | null;
  companies: { name: string } | null;
};

type OrderSheet = {
  reference: string;
  loadId: string;
  status: string;
  bookedAt: string | null;
  postingCompanyId: string | null;
  bookedBy: string;
  memberCode: string | null;
  memberPhone: string | null;
  executingCompanyId: string | null;
  driverId: string;
  driverName: string | null;
  agreedRate: number | null;
  agreedGross: number | null;
  vatRate: number | null;
  vatAmount: number | null;
  currency: string;
  paymentTerms: string | null;
  paymentDueDays: number | null;
  commercialSnapshotAvailable: boolean;
  customerName: string | null;
  customerReference: string | null;
  purchaseOrderNumber: string | null;
  bookingReference: string | null;
  distanceMiles: number | null;
  requestedVehicle: string | null;
  allocatedVehicle: {
    id: string | null;
    ref: string | null;
    type: string | null;
    make: string | null;
    model: string | null;
    payloadKg: number | null;
    palletsCapacity: number | null;
    hasTailLift: boolean | null;
    source: 'job' | 'driver_current' | 'none';
  };
  cargo: {
    type: string | null;
    weightKg: number | null;
    pallets: number | null;
    lengthCm: number | null;
    widthCm: number | null;
    heightCm: number | null;
    cargoValueGbp: number | null;
    palletType: string | null;
    stackable: boolean | null;
  };
  requirements: string[];
  hardCopyPod: string;
  podRequired: boolean;
  pickup: {
    address: string | null;
    postcode: string | null;
    dateTime: string | null;
    slot: string | null;
    contactName: string | null;
    contactPhone: string | null;
    notes: string | null;
  };
  delivery: {
    address: string | null;
    postcode: string | null;
    dateTime: string | null;
    slot: string | null;
    contactName: string | null;
    contactPhone: string | null;
    notes: string | null;
  };
  publicQuoteNotes: string | null;
  executionInstructions: string | null;
  driverNotes: string | null;
  documentChecklist: string[];
  timeline: Array<{ id?: string | null; eventType: string; message?: string | null; createdAt: string | null }>;
  documents: Array<{ id: string | null; type: string; fileName: string | null; filePath: string | null; createdAt: string | null }>;
  invoices: Array<{ id: string | null; number: string | null; status: string | null; paymentStatus: string | null; amount: number | null; currency: string; dueDate: string | null }>;
  partial: boolean;
  unavailable: { bodyType: string; extras: string; bookingFooter: string };
};

type ReviewRow = { id: string; job_id: string | null; reviewer_company_id?: string | null; rating: number | null; comment: string | null; would_use_again: boolean | null; delivered_promptly: boolean | null; courteous: boolean | null; created_at: string | null };
type DocumentRow = { id: string; job_id: string | null; file_name: string | null; file_type: string | null; file_url: string | null; uploaded_at: string | null };
type TrackingEventRow = { id: string; job_id: string | null; event_type: string | null; event_time: string | null; user_name: string | null; notes: string | null; message: string | null };
type DiaryMemberRow = { jobId: string; companyId: string | null; name: string | null };
type SearchFilters = { dateRange: DateRange; pickupWithin: TimeWindow; deliveryWithin: TimeWindow; loadRef: string; memberName: string; archive: ArchiveFilter };

const EMPTY_SEARCH: SearchFilters = { dateRange: 'any', pickupWithin: 'any', deliveryWithin: 'any', loadRef: '', memberName: '', archive: 'all' };

const DETAIL_TABS: Array<{ id: DetailTab; label: string }> = [
  { id: 'pod', label: 'POD' }, { id: 'order', label: 'Order' }, { id: 'notes', label: 'Notes' },
  { id: 'history', label: 'History' }, { id: 'documents', label: 'Documents' }, { id: 'invoice', label: 'Invoice' },
];
const TIME_WINDOWS: Array<{ value: TimeWindow; label: string }> = [
  { value: 'any', label: 'Any' }, { value: '2', label: '2 hours' }, { value: '4', label: '4 hours' }, { value: '8', label: '8 hours' }, { value: '24', label: '24 hours' },
];
const STATUS_LABELS: Record<string, string> = {
  posted: 'Posted', quoted: 'Quoted', awarded: 'Awarded', allocated: 'Allocated', accepted: 'Accepted',
  on_my_way: 'On my way to pickup', on_my_way_to_pickup: 'On my way to pickup', on_site_pickup: 'On site pickup',
  collected: 'Loaded', loaded: 'Loaded', in_transit: 'In transit', on_my_way_to_delivery: 'On my way to delivery', on_site_delivery: 'On site delivery',
  delivered: 'Delivered', completed: 'Completed', invoiced: 'Invoiced', paid: 'Paid', cancelled: 'Cancelled', disputed: 'Disputed',
  driver_declined: 'Declined', expired: 'Expired',
};

function normalizeCompany(value: CompanyRelation) { return !value ? null : Array.isArray(value) ? (value[0] ?? null) : value; }
function fmtDate(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function cxDriverTimeParts(value: string | null) {
  if (!value) return { primary: 'ASAP', meta: '' };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { primary: 'Not set', meta: '' };
  const zone = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? '';
  return { primary: date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), meta: `${zone ? ` (${zone})` : ''} ${date.toLocaleDateString('en-GB')}` };
}
function rawDateLabel(value: string | null) {
  const raw = value?.trim();
  if (!raw) return 'Date not supplied';
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return fmtDate(value);
  const [, year, month, day] = match;
  return new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString('en-GB', { dateStyle: 'medium' });
}
function transportSchedule(dateTime: string | null, slot: string | null) {
  const cleanSlot = slot?.trim();
  if (!cleanSlot) return fmtDate(dateTime);
  if (/^\d{1,2}:\d{2}(?:\s*[-–]\s*\d{1,2}:\d{2})?$/.test(cleanSlot) || cleanSlot.toUpperCase() === 'ASAP') {
    return `${rawDateLabel(dateTime)} · ${cleanSlot}`;
  }
  return `${fmtDate(dateTime)} · ${cleanSlot}`;
}
function formatExecutionAddress(address: string | null, postcode: string | null) {
  const compact = (value: string) => value.toUpperCase().replace(/\s/g, '');
  if (address && postcode && compact(address).includes(compact(postcode))) return address;
  return operationalLocationLabel(address, postcode, 'Not supplied');
}
function money(value: number, currency = 'GBP') { return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(value); }
function human(value: string | null | undefined) { return value ? value.replace(/_/g, ' ') : 'Not supplied'; }
function effectiveStatus(job: HistoryJob) { return String(job.current_status || job.status || '').trim().toLowerCase(); }
function jobStage(job: HistoryJob) { return classifyWorkspaceJobStage(job); }
function withinHours(value: string | null, window: TimeWindow) {
  if (window === 'any') return true;
  if (!value) return false;
  const timestamp = new Date(value).getTime();
  return !Number.isNaN(timestamp) && timestamp >= Date.now() && timestamp <= Date.now() + Number(window) * 60 * 60 * 1000;
}
function withinDateRange(value: string | null, range: DateRange) {
  if (range === 'any') return true;
  if (!value) return false;
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return false;
  const now = new Date();
  if (range === 'today') {
    const target = new Date(value);
    return target.getFullYear() === now.getFullYear() && target.getMonth() === now.getMonth() && target.getDate() === now.getDate();
  }
  const nowMs = Date.now();
  return timestamp >= nowMs - (range === '7d' ? 7 : 30) * 86400000 && timestamp <= nowMs;
}
function groupByJobId<T extends { job_id: string | null }>(rows: T[]) {
  const grouped: Record<string, T[]> = {};
  for (const row of rows) { if (row.job_id) (grouped[row.job_id] ??= []).push(row); }
  return grouped;
}
function isDerivedExpired(job: HistoryJob) {
  return jobStage(job) === 'expired';
}
function hasRecentFeedback(_job: HistoryJob, reviews: ReviewRow[]) {
  return reviews.length > 0;
}
function isAwaitingFeedback(job: HistoryJob, reviews: ReviewRow[], reviewerCompanyId?: string | null) {
  return canonicalFeedbackState(job, reviewerCompanyId, hasRecentFeedback(job, reviews)) === 'awaiting_feedback';
}
function isClosedRecord(job: HistoryJob) { const stage = jobStage(job); return stage === 'completed' || stage === 'cancelled' || stage === 'expired'; }
function filterMatches(job: HistoryJob, filter: HistoryFilter, reviews: ReviewRow[], reviewerCompanyId?: string | null) {
  if (filter === 'awaiting_feedback') return isAwaitingFeedback(job, reviews, reviewerCompanyId);
  return matchesCanonicalDiaryBucket(job, filter, {
    hasFeedback: hasRecentFeedback(job, reviews),
    feedbackEligible: canLeaveCompanyFeedback(job, reviewerCompanyId),
    hasEvidence: hasCompletePodEvidence(job),
  });
}
function parsePrivateNotes(value: unknown) {
  const raw = typeof value === 'string' ? value.trim() : null;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return raw;
    const object = parsed as Record<string, unknown>;
    const candidate = object.executionInstructions ?? object.notes;
    return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
  } catch { return raw; }
}
function cargoDimensions(sheet: OrderSheet | null | undefined, job: HistoryJob) {
  const cargo = sheet?.cargo;
  const values = [cargo?.lengthCm ?? job.length_cm, cargo?.widthCm ?? job.width_cm, cargo?.heightCm ?? job.height_cm];
  return values.every((value) => value == null) ? 'Not supplied' : `${values.map((value) => value == null ? '—' : value).join(' × ')} cm`;
}

export default function JobHistoryPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const driverId = typeof user?.driverId === 'string' ? user.driverId.trim() : '';
  const companyId = typeof user?.companyId === 'string' ? user.companyId.trim() : '';
  const canGenerateInvoices = user?.membershipRole === 'owner' || user?.membershipRole === 'admin';
  const canViewCompanyDiary = canGenerateInvoices && Boolean(companyId);
  // Open the driver's own authenticated job history by default. Owners may
  // explicitly switch to Company Diary without losing the wider scope.
  const [selectedDiaryScope, setSelectedDiaryScope] = useState<'company' | 'mine'>('mine');
  const diaryScope: 'company' | 'mine' = canViewCompanyDiary ? selectedDiaryScope : 'mine';
  const feedbackReviewerCompanyId = canViewCompanyDiary && diaryScope === 'company' ? companyId : null;
  const historyFilters = useMemo(() => getCanonicalDiaryTabs(canViewCompanyDiary ? 'owner_driver' : 'driver'), [canViewCompanyDiary]);
  const [jobs, setJobs] = useState<HistoryJob[]>([]);
  const [reviewsByJob, setReviewsByJob] = useState<Record<string, ReviewRow[]>>({});
  const [documentsByJob, setDocumentsByJob] = useState<Record<string, DocumentRow[]>>({});
  const [eventsByJob, setEventsByJob] = useState<Record<string, TrackingEventRow[]>>({});
  const [orderSheetsByJob, setOrderSheetsByJob] = useState<Record<string, OrderSheet | null>>({});
  const [orderLoadingByJob, setOrderLoadingByJob] = useState<Record<string, boolean>>({});
  const [orderErrorsByJob, setOrderErrorsByJob] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);
  const refreshInFlightRef = useRef(false);
  const [error, setError] = useState('');
  const [detailWarning, setDetailWarning] = useState('');
  const [statusFilter, setStatusFilter] = useState<HistoryFilter>('all');
  const [search, setSearch] = useState<SearchFilters>(EMPTY_SEARCH);
  const [appliedSearch, setAppliedSearch] = useState<SearchFilters>(EMPTY_SEARCH);
  const [itemsPerPage, setItemsPerPage] = useState(25);
  const [page, setPage] = useState(1);
  const [selectedDiaryDate, setSelectedDiaryDate] = useState<string | null>(null);
  const [pickupAreaFilter, setPickupAreaFilter] = useState('');
  const [deliveryAreaFilter, setDeliveryAreaFilter] = useState('');
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState('');
  const [diarySortBy, setDiarySortBy] = useState<'earliest'|'latest'>('earliest');
  const [diaryViewMode, setDiaryViewMode] = useState<'list'|'calendar'>('calendar');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [detailTabs, setDetailTabs] = useState<Record<string, DetailTab>>({});
  const [invoicePreview, setInvoicePreview] = useState<{ id: string; number: string | null } | null>(null);
  const [invoiceCreatingJobId, setInvoiceCreatingJobId] = useState<string | null>(null);
  const [cancellingJobId, setCancellingJobId] = useState<string | null>(null);
  const [feedbackJobId, setFeedbackJobId] = useState<string | null>(null);

  const fetchOrderSheet = useCallback(async (jobId: string) => {
    if (orderSheetsByJob[jobId] != null || orderLoadingByJob[jobId]) return;
    setOrderLoadingByJob((current) => ({ ...current, [jobId]: true }));
    setOrderErrorsByJob((current) => ({ ...current, [jobId]: '' }));
    try {
      const token = readRouteAuthAccessToken();
      if (!token) throw new Error('Session expired.');
      const response = await fetch(`/api/driver/jobs/${encodeURIComponent(jobId)}/sheet`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const payload = await response.json().catch(() => ({})) as { sheet?: OrderSheet; error?: string };
      if (!response.ok || !payload.sheet) throw new Error(payload.error || 'Order confirmation is unavailable.');
      setOrderSheetsByJob((current) => ({ ...current, [jobId]: payload.sheet ?? null }));
    } catch (reason) {
      setOrderSheetsByJob((current) => ({ ...current, [jobId]: null }));
      setOrderErrorsByJob((current) => ({ ...current, [jobId]: reason instanceof Error ? reason.message : 'Order confirmation is unavailable.' }));
    } finally {
      setOrderLoadingByJob((current) => ({ ...current, [jobId]: false }));
    }
  }, [orderLoadingByJob, orderSheetsByJob]);

  const openDetail = useCallback((jobId: string, tab: DetailTab) => {
    setExpandedIds((current) => new Set(current).add(jobId));
    setDetailTabs((current) => ({ ...current, [jobId]: tab }));
    if (tab === 'order' || tab === 'notes' || tab === 'invoice') void fetchOrderSheet(jobId);
  }, [fetchOrderSheet]);

  const fetchHistory = useCallback(async () => {
    if (!isSupabaseConfigured || authLoading || refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    const finishLoad = () => {
      refreshInFlightRef.current = false;
      hasLoadedRef.current = true;
      setLoading(false);
      setRefreshing(false);
    };
    if (!driverId) { finishLoad(); return; }
    if (hasLoadedRef.current) setRefreshing(true); else setLoading(true);
    setError(''); setDetailWarning('');

    try {
    let token = readRouteAuthAccessToken();
    if (!token) {
      const refreshed = await supabase.auth.refreshSession();
      token = refreshed.data.session?.access_token ?? null;
    }

    let resolvedJobs: HistoryJob[] = [];
    let companyReviews: ReviewRow[] | null = null;

    if (diaryScope === 'company' && canViewCompanyDiary) {
      if (!token) {
        setError('Your session has expired. Sign in again.');

        return;
      }
      try {
        const response = await fetch('/api/driver/diary/company-snapshot', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const payload = await response.json().catch(() => ({})) as {
          jobs?: Array<Omit<HistoryJob, 'companies'> & { companies: CompanyRelation }>;
          reviews?: ReviewRow[];
          warning?: string;
          error?: string;
        };
        if (!response.ok || !Array.isArray(payload.jobs)) throw new Error(payload.error || 'Company Diary could not be loaded.');
        resolvedJobs = payload.jobs.map((job) => ({ ...job, companies: normalizeCompany(job.companies) }));
        companyReviews = Array.isArray(payload.reviews) ? payload.reviews : [];
        if (payload.warning) setDetailWarning(payload.warning);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Company Diary could not be loaded.');
        if (!hasLoadedRef.current) setJobs([]);

        return;
      }
    } else {
      const { data, error: fetchError } = await supabase
        .from('jobs')
        .select('id, company_id, status, current_status, assigned_driver_id, pickup_location, pickup_postcode, delivery_location, delivery_postcode, pickup_datetime, delivery_datetime, collection_window_start, delivery_window_start, deadline_at, vehicle_type, requested_vehicle_label, cargo_type, requested_cargo_label, weight_kg, pallets, length_cm, width_cm, height_cm, cargo_value_gbp, load_details, load_notes, collection_notes, delivery_notes, driver_notes, collection_contact_name, collection_contact_phone, delivery_contact_name, delivery_contact_phone, purchase_order_number, special_requirements, access_restrictions, document_checklist, hard_copy_pod, pod_required, pod_generated, pod_generated_at, pod_photos, delivery_photos, delivery_signature_data, client_signature_name, status_history, feedback_status, broker_pod_review_status, broker_pod_review_note, updated_at, created_at, customer_reference, booking_reference, companies:companies!jobs_company_id_fkey(name)')
        .eq('assigned_driver_id', driverId)
        .order('updated_at', { ascending: false })
        .limit(250);

      if (fetchError) {
        setError('Diary records could not be loaded. Please refresh and try again.');
        if (!hasLoadedRef.current) setJobs([]);

        return;
      }

      const normalized = ((data ?? []) as unknown as Array<Omit<HistoryJob, 'companies'> & { companies: CompanyRelation }>).map((job) => ({ ...job, companies: normalizeCompany(job.companies) }));
      resolvedJobs = normalized;
      if (token) {
        try {
          const memberResponse = await fetch('/api/driver/diary/company-names', {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          });
          const memberPayload = await memberResponse.json().catch(() => ({})) as { members?: DiaryMemberRow[] };
          if (memberResponse.ok && Array.isArray(memberPayload.members)) {
            const memberByJob = new Map(memberPayload.members.map((row) => [row.jobId, row]));
            resolvedJobs = normalized.map((job) => {
              if (job.companies?.name) return job;
              const member = memberByJob.get(job.id);
              return member?.name ? { ...job, companies: { name: member.name } } : job;
            });
          }
        } catch {
          setDetailWarning('Diary member names could not be refreshed. Existing booking data remains available.');
        }
      }
    }

    setJobs(resolvedJobs);
    const jobIds = resolvedJobs.map((job) => job.id);
    if (!jobIds.length) {
      setReviewsByJob({}); setDocumentsByJob({}); setEventsByJob({});  return;
    }

    const [reviewsRes, documentsRes, eventsRes] = await Promise.all([
      companyReviews !== null
        ? Promise.resolve({ data: companyReviews, error: null })
        : supabase.from('reviews').select('id, job_id, rating, comment, would_use_again, delivered_promptly, courteous, created_at').in('job_id', jobIds).order('created_at', { ascending: false }),
      supabase.from('job_documents').select('id, job_id, file_name, file_type, file_url, uploaded_at').in('job_id', jobIds).order('uploaded_at', { ascending: false }),
      supabase.from('job_tracking_events').select('id, job_id, event_type, event_time, user_name, notes, message').in('job_id', jobIds).order('event_time', { ascending: false }),
    ]);
    const warnings: string[] = [];
    if (reviewsRes.error) warnings.push('feedback'); else setReviewsByJob(groupByJobId((reviewsRes.data ?? []) as ReviewRow[]));
    if (documentsRes.error) warnings.push('documents'); else setDocumentsByJob(groupByJobId((documentsRes.data ?? []) as DocumentRow[]));
    if (eventsRes.error) warnings.push('history'); else setEventsByJob(groupByJobId((eventsRes.data ?? []) as TrackingEventRow[]));
    if (warnings.length) setDetailWarning((current) => current || `Some Diary detail data is temporarily unavailable: ${warnings.join(', ')}.`);

    } catch (reason) {
      console.error('Diary refresh failed', reason instanceof Error ? reason.name : 'Unknown error');
      setError('Diary records could not be refreshed. Please try again.');
    } finally {
      finishLoad();
    }
  }, [authLoading, canViewCompanyDiary, diaryScope, driverId]);

  const createInvoiceForJob = async (job: HistoryJob) => {
    if (!canGenerateInvoices) {
      setDetailWarning('Company owner or admin access is required to create invoices.');
      return;
    }
    if (!hasCompletePodEvidence(job)) {
      setDetailWarning('Complete POD before creating an invoice. POD is mandatory for every job and must include delivery evidence, recipient name and signature.');
      router.push(`/driver/jobs/${job.id}`);
      return;
    }

    setInvoiceCreatingJobId(job.id);
    setDetailWarning('');
    try {
      let token = readRouteAuthAccessToken();
      if (!token) {
        const refreshed = await supabase.auth.refreshSession();
        token = refreshed.data.session?.access_token ?? null;
      }
      if (!token) throw new Error('Your session has expired. Sign in again.');

      const response = await fetch(`/api/driver/finance/jobs/${encodeURIComponent(job.id)}/generate-invoice`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotency_key: crypto.randomUUID() }),
      });
      const payload = await response.json().catch(() => null) as { invoice?: { id?: string }; error?: string } | null;
      if (!response.ok || !payload?.invoice?.id) {
        throw new Error(payload?.error ?? 'Invoice could not be created.');
      }

      // Creating a Draft never sends email; the authorised user must review it first.
      router.push(`/driver/finance/invoices/${payload.invoice.id}/edit`);
    } catch (reason) {
      setDetailWarning(reason instanceof Error ? reason.message : 'Invoice could not be created.');
    } finally {
      setInvoiceCreatingJobId(null);
    }
  };

  const requestDiaryCancellation = useCallback(async (job: HistoryJob) => {
    const rawReason = window.prompt('Reason for declining/cancelling this booking (minimum 5 characters):');
    if (rawReason === null) return;
    const reason = rawReason.trim();
    if (reason.length < 5) {
      setDetailWarning('A cancellation reason of at least 5 characters is required.');
      return;
    }

    setCancellingJobId(job.id);
    setDetailWarning('');
    try {
      let token = readRouteAuthAccessToken();
      if (!token) {
        const refreshed = await supabase.auth.refreshSession();
        token = refreshed.data.session?.access_token ?? null;
      }
      if (!token) throw new Error('Your session has expired. Sign in again.');

      const response = await fetch(`/api/driver/jobs/${encodeURIComponent(job.id)}/cancellation`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? 'Cancellation could not be requested.');

      await fetchHistory();
    } catch (reasonValue) {
      setDetailWarning(reasonValue instanceof Error ? reasonValue.message : 'Cancellation could not be requested.');
    } finally {
      setCancellingJobId(null);
    }
  }, [fetchHistory]);

  useEffect(() => { void fetchHistory(); }, [fetchHistory]);
  useVisibleRefresh(fetchHistory, { intervalMs: 30_000, minGapMs: 2_500 });

  const searchedJobs = useMemo(() => jobs.filter((job) => {
    const refDate = job.pickup_datetime ?? job.collection_window_start ?? job.updated_at ?? job.created_at;
    if (!withinDateRange(refDate, appliedSearch.dateRange)) return false;
    if (!withinHours(job.pickup_datetime ?? job.collection_window_start, appliedSearch.pickupWithin)) return false;
    if (!withinHours(job.delivery_datetime ?? job.delivery_window_start, appliedSearch.deliveryWithin)) return false;
    const pickupNeedle=pickupAreaFilter.trim().toLowerCase();
    const deliveryNeedle=deliveryAreaFilter.trim().toLowerCase();
    if(pickupNeedle && ![job.pickup_location,job.pickup_postcode].filter(Boolean).join(' ').toLowerCase().includes(pickupNeedle))return false;
    if(deliveryNeedle && ![job.delivery_location,job.delivery_postcode].filter(Boolean).join(' ').toLowerCase().includes(deliveryNeedle))return false;
    if(vehicleTypeFilter && job.vehicle_type!==vehicleTypeFilter)return false;
    if (appliedSearch.archive === 'active' && isClosedRecord(job)) return false;
    if (appliedSearch.archive === 'closed' && !isClosedRecord(job)) return false;
    const refNeedle = appliedSearch.loadRef.trim().toLowerCase(); const memberNeedle = appliedSearch.memberName.trim().toLowerCase();
    if (refNeedle && ![job.id, job.customer_reference, job.booking_reference].filter(Boolean).join(' ').toLowerCase().includes(refNeedle)) return false;
    if (memberNeedle && ![job.companies?.name, job.company_id].filter(Boolean).join(' ').toLowerCase().includes(memberNeedle)) return false;
    return true;
  }), [appliedSearch, jobs, pickupAreaFilter, deliveryAreaFilter, vehicleTypeFilter]);
  const visibleFiltered = useMemo(() => searchedJobs.filter((job) => {
    if (!filterMatches(job, statusFilter, reviewsByJob[job.id] ?? [], feedbackReviewerCompanyId)) return false;
    if (!selectedDiaryDate) return true;
    const pickupDate = (job.pickup_datetime ?? job.collection_window_start)?.slice(0, 10) ?? '';
    const deliveryDate = (job.delivery_datetime ?? job.delivery_window_start)?.slice(0, 10) ?? '';
    return pickupDate === selectedDiaryDate || deliveryDate === selectedDiaryDate;
  }).sort((a,b)=>diarySortBy==='earliest'
    ? String(a.pickup_datetime??a.collection_window_start??a.created_at??'').localeCompare(String(b.pickup_datetime??b.collection_window_start??b.created_at??''))
    : String(b.pickup_datetime??b.collection_window_start??b.created_at??'').localeCompare(String(a.pickup_datetime??a.collection_window_start??a.created_at??''))),
    [feedbackReviewerCompanyId, reviewsByJob, searchedJobs, statusFilter, selectedDiaryDate, diarySortBy]);
  const totalPages = Math.max(1, Math.ceil(visibleFiltered.length / itemsPerPage));
  const safePage = Math.min(page, totalPages);
  const visibleJobs = visibleFiltered.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);
  useEffect(() => { setPage(1); }, [statusFilter, appliedSearch, itemsPerPage, selectedDiaryDate, pickupAreaFilter, deliveryAreaFilter, vehicleTypeFilter]);
  useEffect(() => { if (!historyFilters.some((item) => item.id === statusFilter)) setStatusFilter('all'); }, [historyFilters, statusFilter]);

  const allExpanded = visibleJobs.length > 0 && visibleJobs.every((job) => expandedIds.has(job.id));
  const prefetchOrderSheets = useCallback(async (rows: HistoryJob[]) => {
    const ownRows = rows.filter((job) => job.assigned_driver_id === driverId);
    for (let index = 0; index < ownRows.length; index += 4) {
      await Promise.all(ownRows.slice(index, index + 4).map((job) => fetchOrderSheet(job.id)));
    }
  }, [driverId, fetchOrderSheet]);

  const toggleExpandAll = () => {
    const expanding = !allExpanded;
    setExpandedIds((previous) => { const next = new Set(previous); visibleJobs.forEach((job) => { if (expanding) next.add(job.id); else next.delete(job.id); }); return next; });
    if (expanding) void prefetchOrderSheets(visibleJobs);
  };

  const today = new Date().toDateString();
  const totalToday = jobs.filter((job) => job.pickup_datetime && new Date(job.pickup_datetime).toDateString() === today).length;
  const completedToday = jobs.filter((job) => jobStage(job) === 'completed' && job.delivery_datetime && new Date(job.delivery_datetime).toDateString() === today).length;
  const awaitingPod = jobs.filter(isDeliveredAwaitingPod).length;
  const upcomingJobs = jobs.filter((job) => job.pickup_datetime && new Date(job.pickup_datetime).getTime() >= Date.now() && new Date(job.pickup_datetime).getTime() <= Date.now() + 7 * 86400000).length;
  const tabCount = (bucket: HistoryFilter) => jobs.filter((job) => filterMatches(job, bucket, reviewsByJob[job.id] ?? [], feedbackReviewerCompanyId)).length;

  const vehicleTypes=useMemo(()=>[...new Set(jobs.map(job=>job.vehicle_type).filter((v):v is string=>typeof v === 'string' && Boolean(v.trim())))].sort(),[jobs]);
  const clearDiaryFilters=()=>{
    setSearch(EMPTY_SEARCH);setAppliedSearch(EMPTY_SEARCH);setSelectedDiaryDate(null);
    setPickupAreaFilter('');setDeliveryAreaFilter('');setVehicleTypeFilter('');
    setStatusFilter('all');setPage(1);
  };

  const filterRail = (
    <aside className="space-y-3 p-4" aria-label="Diary search filters">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => router.push('/driver/directory')}>Contacts</Button>
        <Button variant="secondary" onClick={() => router.push('/driver/finance')}>Payment Report</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid min-w-0 gap-1 text-sm font-medium">From (Town/Postcode)<input className="min-w-0 rounded-md border bg-background p-2 text-sm" value={pickupAreaFilter} onChange={e=>setPickupAreaFilter(e.target.value)} placeholder="e.g. Blackburn or BB1" /></label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">To (Town/Postcode)<input className="min-w-0 rounded-md border bg-background p-2 text-sm" value={deliveryAreaFilter} onChange={e=>setDeliveryAreaFilter(e.target.value)} placeholder="e.g. Leeds or LS1" /></label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">Vehicle<select className="min-w-0 rounded-md border bg-background p-2 text-sm disabled:opacity-60" value={vehicleTypeFilter} onChange={e=>setVehicleTypeFilter(e.target.value)}><option value="">Any vehicle</option>{vehicleTypes.map(type=><option key={type} value={type}>{type.replaceAll('_',' ').replace(/\b\w/g, char => char.toUpperCase())}</option>)}</select></label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">Specific Date<input className="min-w-0 rounded-md border bg-background p-2 text-sm" type="date" value={selectedDiaryDate??''} onChange={e=>setSelectedDiaryDate(e.target.value||null)}/></label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">Booking Scope<select className="min-w-0 rounded-md border bg-background p-2 text-sm disabled:opacity-60" value={diaryScope} disabled={!canViewCompanyDiary} aria-label="Diary source" onChange={(e) => setSelectedDiaryScope(e.target.value as 'company' | 'mine')}>{canViewCompanyDiary && <option value="company">Company Diary (all authorised company records)</option>}<option value="mine">My assigned jobs</option></select></label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">Date<select className="min-w-0 rounded-md border bg-background p-2 text-sm disabled:opacity-60" value={search.dateRange} onChange={(e) => setSearch((current) => ({ ...current, dateRange: e.target.value as DateRange }))}><option value="any">Anytime</option><option value="today">Today</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option></select></label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">Pickup Time Within<select className="min-w-0 rounded-md border bg-background p-2 text-sm disabled:opacity-60" value={search.pickupWithin} onChange={(e) => setSearch((current) => ({ ...current, pickupWithin: e.target.value as TimeWindow }))}>{TIME_WINDOWS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">Delivery Time Within<select className="min-w-0 rounded-md border bg-background p-2 text-sm disabled:opacity-60" value={search.deliveryWithin} onChange={(e) => setSearch((current) => ({ ...current, deliveryWithin: e.target.value as TimeWindow }))}>{TIME_WINDOWS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">Load ID / Ref<input className="min-w-0 rounded-md border bg-background p-2 text-sm" value={search.loadRef} onChange={(e) => setSearch((current) => ({ ...current, loadRef: e.target.value }))} placeholder="Job, booking or ref" /></label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">Member Name / ID<input className="min-w-0 rounded-md border bg-background p-2 text-sm" value={search.memberName} onChange={(e) => setSearch((current) => ({ ...current, memberName: e.target.value }))} placeholder="Company name" /></label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">Archived<select className="min-w-0 rounded-md border bg-background p-2 text-sm disabled:opacity-60" value={search.archive} onChange={(e) => setSearch((current) => ({ ...current, archive: e.target.value as ArchiveFilter }))}><option value="all">All records</option><option value="active">Active register</option><option value="closed">Closed records</option></select></label>
        <div className="flex flex-wrap items-end gap-2"><Button variant="positive" onClick={() => setAppliedSearch(search)}>Search</Button><Button variant="secondary" onClick={clearDiaryFilters}>Clear</Button></div>
      </div>
    </aside>
  );

  const diaryAdvancedFilters = <details className="rounded-xl border bg-card"><summary className="cursor-pointer p-4 text-sm font-medium">Advanced search and filters</summary>{filterRail}</details>;
  const diaryRegisterControls = <Panel bodyClassName="space-y-4 p-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Current booking statistics">
      {([['Today',totalToday],['Completed today',completedToday],['Awaiting POD',awaitingPod],['Next 7 days',upcomingJobs]] as const).map(([label,value]) =>
        <div key={label} className="rounded-lg border p-3"><p className="text-sm text-muted-foreground">{label}</p><strong className="text-xl font-semibold">{loading || error ? 'Unavailable' : value}</strong></div>)}
    </div>
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-sm">Sort by <select className="rounded-md border bg-background p-2" value={diarySortBy} onChange={e=>setDiarySortBy(e.target.value as 'earliest'|'latest')}><option value="earliest">Collection Time (Earliest)</option><option value="latest">Collection Time (Latest)</option></select></label>
      <Button type="button" variant={diaryViewMode==='list'?'default':'secondary'} aria-label="List view" aria-pressed={diaryViewMode==='list'} onClick={()=>setDiaryViewMode('list')}>List</Button>
      <Button type="button" variant={diaryViewMode==='calendar'?'default':'secondary'} aria-label="Calendar view" aria-pressed={diaryViewMode==='calendar'} onClick={()=>setDiaryViewMode('calendar')}>Calendar</Button>
      <Button type="button" variant="secondary" disabled={!visibleJobs.length||diaryViewMode==='calendar'} onClick={toggleExpandAll}>{allExpanded?'Collapse All Entries':'Expand All Entries'}</Button>
      <Button type="button" variant="secondary" onClick={()=>void fetchHistory()} disabled={loading||refreshing}>{refreshing ? 'Refreshing...' : 'Refresh'}</Button>
    </div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Diary booking states">
      {historyFilters.map(item=><Button key={item.id} type="button" variant={statusFilter===item.id?'default':'secondary'} aria-pressed={statusFilter===item.id} onClick={()=>setStatusFilter(item.id)}>{item.label} <span>{tabCount(item.id)}</span></Button>)}
    </div>
    {diaryViewMode==='list'&&<div className="flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
      <label>Per page <select className="rounded-md border bg-background p-2" aria-label="Diary items per page" value={itemsPerPage} onChange={e=>setItemsPerPage(Number(e.target.value))}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select></label>
      <Button type="button" variant="secondary" disabled={safePage<=1} onClick={()=>setPage(current=>Math.max(1,current-1))} aria-label="Previous Diary page">Previous</Button>
      <span>{visibleFiltered.length===0?'0':(safePage-1)*itemsPerPage+1+'-'+Math.min(safePage*itemsPerPage,visibleFiltered.length)+' of '+visibleFiltered.length}</span>
      <Button type="button" variant="secondary" disabled={safePage>=totalPages} onClick={()=>setPage(current=>Math.min(totalPages,current+1))} aria-label="Next Diary page">Next</Button>
    </div>}
  </Panel>;
  const diarySupplement = <div className="space-y-4">{diaryRegisterControls}{diaryAdvancedFilters}</div>;

  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <DriverWorkspaceShell hideHeader>
        {error && <AlertBanner tone="danger">{error}</AlertBanner>}
        {detailWarning && <AlertBanner tone="warning">{detailWarning}</AlertBanner>}
        <PageContainer className="max-w-none">

          <main className="min-w-0 space-y-4">
            {diaryViewMode === 'list' && <PageHeader eyebrow="Operations" title="Diary" />}
            {(diaryViewMode!=='calendar' || (loading && !jobs.length) || (!!error && !jobs.length)) && diarySupplement}
                      {loading && jobs.length === 0 ? <div className="rounded-xl border bg-card"><DiaryEmpty compact title="Loading diary…" /></div> : error && !jobs.length ? <DiaryEmpty title="Diary unavailable" description="Refresh to retry loading records."/> : diaryViewMode==='calendar' ? <HerculesDiary onList={()=>setDiaryViewMode('list')} onRefresh={()=>void fetchHistory()} registerControls={diarySupplement} key={selectedDiaryDate||'all-dates'} jobs={visibleFiltered.map(job=>({...job,pickup_datetime:job.pickup_datetime??job.collection_window_start,delivery_datetime:job.delivery_datetime??job.delivery_window_start}))} initialDay={selectedDiaryDate??undefined} onOpen={id=>{const index=visibleFiltered.findIndex(job=>job.id===id);if(index<0)return;setPage(Math.floor(index/itemsPerPage)+1);setExpandedIds(current=>new Set(current).add(id));setDiaryViewMode('list');if(visibleFiltered[index].assigned_driver_id===driverId)void fetchOrderSheet(id);}}/> : visibleJobs.length === 0 ? <div className="rounded-xl border bg-card"><DiaryEmpty compact title={error ? "Diary unavailable" : "No bookings in this view"} description={error ? "Refresh to retry loading records." : "Adjust the status or search filters."} /></div> : (
              <div className="grid gap-4">
                {visibleJobs.map((job) => {
                  const expanded = expandedIds.has(job.id); const reviews = reviewsByJob[job.id] ?? [];
                  const documents = documentsByJob[job.id] ?? []; const trackingEvents = eventsByJob[job.id] ?? []; const detailTab = detailTabs[job.id] ?? 'order';
                  const sheet = orderSheetsByJob[job.id]; const orderLoading = orderLoadingByJob[job.id] === true; const orderError = orderErrorsByJob[job.id] || '';
                  const invoice = sheet?.invoices?.[0] ?? null;
                  const podPhotos = Array.isArray(job.pod_photos) ? job.pod_photos : (Array.isArray(job.delivery_photos) ? job.delivery_photos : []);
                  const hasPod = hasCompletePodEvidence(job); const feedbackReceived = hasRecentFeedback(job, reviews); const awaitingFeedback = isAwaitingFeedback(job, reviews, feedbackReviewerCompanyId); const expired = isDerivedExpired(job);
                  const canManageFeedback = Boolean(feedbackReviewerCompanyId && canLeaveCompanyFeedback(job, feedbackReviewerCompanyId));
                  const currentStatus = effectiveStatus(job);
                  const stage = jobStage(job);
                  const isOwnAssignedJob = job.assigned_driver_id === driverId;
                  const canRequestCancellation = ['allocated', 'accepted', 'awarded'].includes(currentStatus) || stage === 'awarded' || stage === 'in_progress';
                  const cancellationLabel = isOwnAssignedJob && ['allocated', 'accepted'].includes(currentStatus) ? 'Decline' : 'Request cancellation';
                  const historyRows = [
                    ...(Array.isArray(job.status_history) ? job.status_history.map((entry, index) => ({ key: `status-${index}`, label: STATUS_LABELS[entry?.status ?? ''] ?? entry?.status ?? 'Status update', at: entry?.timestamp ?? entry?.at ?? null, detail: 'Job status history' })) : []),
                    ...trackingEvents.map((event) => ({ key: event.id, label: event.event_type ? (STATUS_LABELS[event.event_type] ?? event.event_type.replace(/_/g, ' ')) : 'Tracking event', at: event.event_time, detail: [event.message, event.notes, event.user_name ? 'Recorded by: '+event.user_name : null].filter(Boolean).join(' · ') || 'Operational event' })),
                  ].sort((a, b) => new Date(b.at ?? 0).getTime() - new Date(a.at ?? 0).getTime());
                  const noteRows = [
                    ['Public quote notes', sheet?.publicQuoteNotes],
                    ['Private execution instructions', sheet?.executionInstructions ?? job.load_notes ?? parsePrivateNotes(job.load_details)],
                    ['Collection notes', sheet?.pickup?.notes ?? job.collection_notes],
                    ['Delivery notes', sheet?.delivery?.notes ?? job.delivery_notes],
                    ['Driver notes', sheet?.driverNotes ?? job.driver_notes],
                    ['POD review note', job.broker_pod_review_note],
                  ].filter((entry): entry is [string, string] => Boolean(entry[1]));
                  const requestedVehicle = human(sheet?.requestedVehicle ?? job.requested_vehicle_label ?? job.vehicle_type);
                  const allocatedVehicleName = [sheet?.allocatedVehicle?.make, sheet?.allocatedVehicle?.model].filter(Boolean).join(' ') || human(sheet?.allocatedVehicle?.type ?? null);
                  const pickupAddress = sheet?.pickup?.address ?? job.pickup_location; const pickupPostcode = sheet?.pickup?.postcode ?? job.pickup_postcode;
                  const deliveryAddress = sheet?.delivery?.address ?? job.delivery_location; const deliveryPostcode = sheet?.delivery?.postcode ?? job.delivery_postcode;
                  const cargoType = human(sheet?.cargo?.type ?? job.requested_cargo_label ?? job.cargo_type);
                  const cargoWeight = sheet?.cargo?.weightKg ?? job.weight_kg; const cargoPallets = sheet?.cargo?.pallets ?? job.pallets; const cargoValue = sheet?.cargo?.cargoValueGbp ?? job.cargo_value_gbp;
                  const pickupWhen = cxDriverTimeParts(job.pickup_datetime ?? job.collection_window_start);
                  const deliveryWhen = cxDriverTimeParts(job.delivery_datetime ?? job.delivery_window_start);
                  const bandLabel = stage === 'completed' ? 'Delivered' : expired ? 'Expired' : workspaceJobOperationalLabel(job);
                  const memberLabel = job.companies?.name ?? 'Member not supplied';

                  return (
                    <HerculesDiaryBooking
                      key={job.id}
                      from={formatExecutionAddress(job.pickup_location, job.pickup_postcode)}
                      to={formatExecutionAddress(job.delivery_location, job.delivery_postcode)}
                      pickup={pickupWhen}
                      delivery={deliveryWhen}
                      band={bandLabel}
                      statusLine={<MemberIdentityLink companyId={job.company_id}>{memberLabel}</MemberIdentityLink>}
                      statusStamp={<>{isOwnAssignedJob ? 'Assigned to you' : 'Company booking'}{hasPod ? ' · POD captured' : ''}{awaitingFeedback ? ' · Awaiting feedback' : ''}{feedbackReceived ? (feedbackReviewerCompanyId ? ' · Feedback left' : ' · Feedback recorded') : ''}</>}
                      loadId={job.id.slice(0, 8).toUpperCase()}
                      vehicle={requestedVehicle}
                      state={expired ? 'expired' : currentStatus}
                      stage={expired ? 'expired' : stage}
                      expanded={expanded}
                      footerRole="toolbar"
                      footerAriaLabel={`Booking ${job.id} actions`}
                      footer={<HerculesDiaryActions
                        expanded={expanded}
                        onToggle={() => { const willExpand = !expanded; setExpandedIds(previous => { const next = new Set(previous); if (next.has(job.id)) next.delete(job.id); else next.add(job.id); return next; }); if (willExpand && isOwnAssignedJob) void fetchOrderSheet(job.id); }}
                        visibleTabs={isOwnAssignedJob ? DETAIL_TABS.filter(item => item.id !== 'invoice' || Boolean(invoice?.id) || (hasPod && canGenerateInvoices)).map(item => item.id) : []}
                        disabledTabs={invoiceCreatingJobId === job.id ? ['invoice'] : []}
                        activeTab={detailTab}
                        labels={{ documents: documents.length ? `Documents ${documents.length}` : 'Documents', invoice: invoice?.id ? 'View invoice (£)' : hasPod && sheet && !sheet.partial && !orderError ? (invoiceCreatingJobId === job.id ? 'Creating Invoice…' : 'Create Invoice') : 'View invoice (£)' }}
                        onOpenTab={(tab) => {
                          if (tab === 'invoice' && invoice?.id) { setInvoicePreview({ id: invoice.id, number: invoice.number }); return; }
                          if (tab === 'invoice' && hasPod && sheet && !orderLoading && !orderError && !sheet.partial) { void createInvoiceForJob(job); return; }
                          openDetail(job.id, tab);
                        }}
                        feedback={canManageFeedback ? <Button type="button" variant="secondary" onClick={() => setFeedbackJobId(job.id)}>{feedbackReceived ? 'Edit Feedback' : 'Leave Feedback'}</Button> : null}
                      >
                        {isOwnAssignedJob && currentStatus === 'delivered' && !hasPod ? <Button type="button" data-operation="primary" onClick={() => router.push(`/driver/jobs/${job.id}`)}>Complete POD</Button> : null}
                        {canRequestCancellation ? <Button type="button" variant="danger" data-operation="cancel" disabled={cancellingJobId === job.id} onClick={() => void requestDiaryCancellation(job)}>{cancellingJobId === job.id ? 'Sending…' : cancellationLabel}</Button> : null}
                        {isOwnAssignedJob && <Button type="button" variant="secondary" onClick={() => router.push(`/driver/jobs/${job.id}`)}>Open booking</Button>}
                        {canViewCompanyDiary && job.company_id===user?.companyId && ['delivered','completed','cancelled','expired'].includes(currentStatus) && <Button type="button" variant="secondary" onClick={()=>router.push('/driver/post-load?sourceJob='+encodeURIComponent(job.id)+'&sourceAction=rebook')}>Re-book</Button>}
                        {feedbackReceived && <Button type="button" variant="secondary" onClick={() => setExpandedIds(current => new Set(current).add(job.id))}>View feedback</Button>}
                      </HerculesDiaryActions>}
                      expandedContent={<>
                      {expanded && !isOwnAssignedJob && (
                        <div className="min-w-0 space-y-4"><CompanyJobSheetPanel jobId={job.id} mode="carrier" /></div>
                      )}

                      {expanded && isOwnAssignedJob && (
                        <div className="min-w-0 space-y-4">
                          <div className="space-y-4">
                            {detailTab === 'order' && (orderLoading ? <DiaryEmpty compact title="Loading Order confirmation…" /> : (
                              <>
                                {orderError && <AlertBanner tone="warning">{orderError} Existing assigned-job fields remain visible; unavailable commercial fields are not fabricated.</AlertBanner>}
                                {sheet?.partial && <AlertBanner tone="warning">Part of this execution sheet could not be enriched. Verified job data is shown and missing values stay explicit.</AlertBanner>}
                                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Booking / job reference</span><strong>{sheet?.bookingReference ?? job.booking_reference ?? sheet?.reference ?? `XDL-${job.id.slice(0, 8).toUpperCase()}`}</strong></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Booked / allocated</span><strong>{sheet?.bookedAt ? fmtDate(sheet.bookedAt) : 'Timestamp not supplied'}</strong></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Requested vehicle</span><strong>{requestedVehicle}</strong></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>{sheet?.allocatedVehicle?.source === 'driver_current' ? 'Current driver vehicle' : 'Allocated vehicle'}</span><strong>{allocatedVehicleName}</strong><small>{sheet?.allocatedVehicle?.ref ? `Vehicle ref: ${sheet.allocatedVehicle.ref}` : 'Vehicle ref not supplied'}{sheet?.allocatedVehicle?.source === 'driver_current' ? ' · no job-level vehicle snapshot' : ''}</small></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Body type</span><strong>Not supplied</strong><small>{sheet?.unavailable?.bodyType ?? 'Not available for this booking.'}</small></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Subcontracted by</span><strong><MemberIdentityLink companyId={sheet?.postingCompanyId ?? job.company_id}>{sheet?.bookedBy ?? job.companies?.name ?? 'Not supplied'}</MemberIdentityLink></strong><small>{[sheet?.memberCode ? `Member ID ${sheet.memberCode}` : null, sheet?.memberPhone].filter(Boolean).join(' · ') || 'Business contact not supplied'}</small></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Executing driver / carrier</span><strong>{sheet?.driverName ?? 'Assigned driver'}</strong><small>{sheet?.executingCompanyId ? <MemberIdentityLink companyId={sheet.executingCompanyId}>Open executing carrier profile</MemberIdentityLink> : 'Executing company not supplied'}</small></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Agreed rate</span><strong>{sheet?.agreedRate != null ? money(sheet.agreedRate, sheet.currency) : 'Not supplied'}</strong><small>{sheet?.agreedGross != null ? `Gross ${money(sheet.agreedGross, sheet.currency)}${sheet.vatRate != null ? ` · VAT ${sheet.vatRate}%` : ''}` : sheet?.commercialSnapshotAvailable ? 'Agreed rate recorded at award' : 'Historical agreed-rate record unavailable'}</small></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Extras</span><strong>Not supplied</strong><small>{sheet?.unavailable?.extras ?? 'No historical extras record is available for this booking.'}</small></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Payment terms</span><strong>{sheet?.paymentTerms ?? 'Historical terms unavailable'}</strong><small>{sheet?.paymentDueDays != null ? `${sheet.paymentDueDays} day(s)` : 'Due-day value not supplied'}</small></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>POD</span><strong>Digital POD mandatory</strong><small>Hard-copy: {sheet?.hardCopyPod ?? job.hard_copy_pod ?? 'No additional requirement supplied'}</small></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Customer</span><strong>{sheet?.customerName ?? 'Not supplied'}</strong></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Customer ref</span><strong>{sheet?.customerReference ?? job.customer_reference ?? 'Not supplied'}</strong></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>PO number</span><strong>{sheet?.purchaseOrderNumber ?? job.purchase_order_number ?? 'Not supplied'}</strong></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Distance</span><strong>{sheet?.distanceMiles != null ? `${sheet.distanceMiles} miles` : 'Not supplied'}</strong></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Cargo</span><strong>{cargoType}</strong><small>{cargoWeight != null ? `${cargoWeight} kg` : 'Weight not supplied'}{cargoPallets != null ? ` · ${cargoPallets} pallet(s)` : ''}</small></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Dimensions</span><strong>{cargoDimensions(sheet, job)}</strong></div>
                                  <div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Cargo value</span><strong>{cargoValue != null ? money(cargoValue) : 'Not supplied'}</strong></div>
                                </div>

                                <div className="grid gap-3 sm:grid-cols-2">
                                  <div className="flex min-w-0 flex-col gap-2 rounded-lg border p-3 text-sm break-words"><strong>Pickup</strong><span>{formatExecutionAddress(pickupAddress, pickupPostcode)} · {transportSchedule(sheet?.pickup?.dateTime ?? job.pickup_datetime ?? job.collection_window_start, sheet?.pickup?.slot ?? null)}</span><span>Company context: {sheet?.bookedBy ?? job.companies?.name ?? 'Not separately supplied'}</span><span>Contact: {sheet?.pickup?.contactName ?? job.collection_contact_name ?? 'Not supplied'} · {sheet?.pickup?.contactPhone ?? job.collection_contact_phone ?? 'Phone not supplied'}</span>{sheet?.pickup?.notes && <span>Notes: {sheet.pickup.notes}</span>}</div>
                                  <div className="flex min-w-0 flex-col gap-2 rounded-lg border p-3 text-sm break-words"><strong>Delivery</strong><span>{formatExecutionAddress(deliveryAddress, deliveryPostcode)} · {transportSchedule(sheet?.delivery?.dateTime ?? job.delivery_datetime ?? job.delivery_window_start, sheet?.delivery?.slot ?? null)}</span><span>Company context: {sheet?.customerName ?? 'Not separately supplied'}</span><span>Contact: {sheet?.delivery?.contactName ?? job.delivery_contact_name ?? 'Not supplied'} · {sheet?.delivery?.contactPhone ?? job.delivery_contact_phone ?? 'Phone not supplied'}</span>{sheet?.delivery?.notes && <span>Notes: {sheet.delivery.notes}</span>}</div>
                                </div>
                                {(sheet?.publicQuoteNotes || sheet?.executionInstructions) && <div className="grid gap-3 sm:grid-cols-2">{sheet.publicQuoteNotes && <div className="flex min-w-0 flex-col gap-2 rounded-lg border p-3 text-sm break-words"><strong>Public quote notes</strong><span>{sheet.publicQuoteNotes}</span></div>}{sheet.executionInstructions && <div className="flex min-w-0 flex-col gap-2 rounded-lg border p-3 text-sm break-words"><strong>Private execution instructions</strong><span>{sheet.executionInstructions}</span></div>}</div>}
                                {((sheet?.requirements?.length ?? 0) > 0 || (sheet?.documentChecklist?.length ?? 0) > 0) && <div className="flex min-w-0 flex-col gap-2 rounded-lg border p-3 text-sm break-words"><strong>Working &amp; paperwork requirements</strong>{sheet?.requirements?.map((instruction) => <span key={instruction}>{instruction}</span>)}{sheet?.documentChecklist?.length ? <span>Paperwork: {sheet.documentChecklist.join(' · ')}</span> : null}<span>Digital POD: mandatory · Hard-copy: {sheet?.hardCopyPod ?? 'No additional requirement supplied'}</span></div>}
                                <div className="flex min-w-0 flex-col gap-2 rounded-lg border p-3 text-sm break-words"><strong>Booking footer / working instructions</strong><span>{sheet?.unavailable?.bookingFooter ?? 'Not available for this historical booking.'}</span></div>
                              </>
                            ))}

                            {detailTab === 'notes' && (orderLoading ? <DiaryEmpty compact title="Loading notes…" /> : noteRows.length ? <div className="grid gap-3 sm:grid-cols-2">{noteRows.map(([label, value]) => <div key={label} className="flex min-w-0 flex-col gap-2 rounded-lg border p-3 text-sm break-words"><strong>{label}</strong><span>{value}</span></div>)}</div> : <DiaryEmpty compact title="No notes recorded" />)}
                            {detailTab === 'history' && (historyRows.length ? <div className="grid gap-2">{historyRows.map((row) => <div key={row.key} className="grid gap-1 rounded-lg border p-3 text-sm sm:grid-cols-3"><strong>{row.label}</strong><span>{fmtDate(row.at)}</span><span>{row.detail}</span></div>)}</div> : <DiaryEmpty compact title="No history events recorded" />)}
                            {detailTab === 'documents' && <OwnerJobDocuments key={job.id} jobId={job.id}/>}
                            {detailTab === 'pod' && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>POD required</span><strong>Yes</strong><small>Mandatory for every XDrive job</small></div><div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>POD status</span><strong>{hasPod ? 'Captured' : 'Pending'}</strong></div><div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Photos</span><strong>{podPhotos.length}</strong></div><div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Generated</span><strong>{job.pod_generated_at ? fmtDate(job.pod_generated_at) : '—'}</strong></div><div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Broker review</span><strong>{human(job.broker_pod_review_status ?? 'Not reviewed')}</strong></div><div className="flex flex-col items-start gap-2 rounded-lg border p-3 text-sm"><span>Execution record</span><Button variant="secondary" onClick={() => router.push(`/driver/jobs/${job.id}`)}>Open POD / job</Button></div></div>}
                            {detailTab === 'invoice' && (orderLoading ? <DiaryEmpty compact title="Loading carrier invoice…" /> : orderError ? <div className="flex flex-wrap items-center gap-3"><AlertBanner tone="warning">{orderError}</AlertBanner><Button variant="secondary" onClick={() => router.push('/driver/finance')}>Open Finance</Button></div> : invoice ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Invoice</span><strong>{invoice.number ?? invoice.id?.slice(0, 8).toUpperCase() ?? 'Invoice'}</strong></div><div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Amount</span><strong>{invoice.amount != null ? money(invoice.amount, invoice.currency) : 'Not supplied'}</strong></div><div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Status</span><strong>{human(invoice.status)}</strong></div><div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Payment</span><strong>{human(invoice.paymentStatus)}</strong></div><div className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm [&>span:first-child]:text-muted-foreground [&>small]:text-sm [&>small]:text-muted-foreground [&>strong]:break-words"><span>Due</span><strong>{invoice.dueDate ? fmtDate(invoice.dueDate) : '—'}</strong></div>{invoice.id && <div className="flex flex-col items-start gap-2 rounded-lg border p-3 text-sm"><span>Invoice record</span><Button variant="secondary" onClick={() => setInvoicePreview({ id: invoice.id as string, number: invoice.number })}>View invoice (£)</Button></div>}</div> : <div className="flex flex-wrap items-center gap-3"><DiaryEmpty compact title="No carrier invoice generated for this booking" /><Button variant="secondary" onClick={() => router.push('/driver/finance')}>Open Finance</Button></div>)}
                          </div>

                          {reviews.length > 0 && <div className="grid gap-3" aria-label="Booking feedback">{reviews.map((review) => <div key={review.id} className="flex flex-col gap-2 rounded-lg border p-3 text-sm"><strong>{review.rating != null ? `${review.rating}/5` : 'Feedback received'}</strong><span>{review.comment?.trim() || 'No written comment supplied.'}</span><small>{fmtDate(review.created_at)}</small></div>)}</div>}
                        </div>
                      )}
                      </>}
                    />
                  );
                })}
              </div>
            )}

          </main>
        </PageContainer>

        {feedbackJobId && feedbackReviewerCompanyId ? (() => {
          const job = jobs.find((item) => item.id === feedbackJobId);
          const existing = reviewsByJob[feedbackJobId]?.[0] ?? null;
          if (!job) return null;
          const counterpartyLabel = job.company_id === feedbackReviewerCompanyId ? 'Executing carrier' : (job.companies?.name ?? 'Posting company');
          return <CompanyFeedbackDialog jobId={feedbackJobId} companyId={feedbackReviewerCompanyId} existing={existing ? { rating: existing.rating, comment: existing.comment, would_use_again: existing.would_use_again, delivered_promptly: existing.delivered_promptly, courteous: existing.courteous } : null} counterpartyLabel={counterpartyLabel} onClose={() => setFeedbackJobId(null)} onSaved={fetchHistory} />;
        })() : null}
        <DriverInvoicePreviewModal invoiceId={invoicePreview?.id ?? null} invoiceNumber={invoicePreview?.number ?? null} onClose={() => setInvoicePreview(null)} />
      </DriverWorkspaceShell>
    </ProtectedRoute>
  );
}
