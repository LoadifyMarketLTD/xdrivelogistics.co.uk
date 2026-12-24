'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import { JOB_STATUS } from '../../config/company';
import { generateTimeOptions } from '../../utils/timeUtils';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import { getJobClientFields } from '../../../lib/jobClientFields';
import { resolveActiveCompanyId } from '../../../lib/activeCompany';
import { useAuth } from '../../components/AuthContext';
import { getAccessToken } from '../_lib/getAccessToken';
import { getLoadDetailSummary, type LoadDetailItem } from '../../../lib/loadPostingDetails';
import { JobsOperationalTable, jobToRow } from '../../components/workspace/JobsOperationalTable';
import HerculesJobs, {matchesHerculesJobGroup, type HerculesJobGroup} from '../../components/workspace/hercules/jobs';
import HerculesMyLoads from '../../components/workspace/hercules/original/routes/_app/loads';
import {Button as OriginalButton} from '../../components/workspace/hercules/original/components/ui/button';
import {allowedStatusTransitions,isDirectInviteEligible} from '../../../lib/jobs/jobOperationalContract';
import HerculesCompanyJobs from '../../components/workspace/hercules/company-jobs';
import {resolveWorkspaceRole} from '../../../lib/workspaceRole';
import {ownedCompanyLoads} from '../../components/workspace/hercules/my-loads-model';
import {
  validateJobTransition,
  resolveJobStatusFilter,
} from '../../../lib/jobs/jobOperationalContract';
import type { JobTransitionRecord } from '../../../lib/jobs/jobOperationalContract';
import PendingBookingOffers from '../../components/workspace/PendingBookingOffers';

interface Job {
 id: string;
 jobRef: string;
 /** Owner company — used for mutation eligibility checks (company_id column). */
 companyId: string;
 client: {
 name: string;
 email: string;
 phone: string;
 };
 pickup: {
 location: string;
 date: string;
 time: string;
 postcode?: string;
 };
 delivery: {
 location: string;
 date: string;
 time: string;
 postcode?: string;
 };
 cargo: {
 type: string;
 quantity: number;
 notes: string;
 };
 status: string;
 createdAt: string;
 updatedAt: string;
 distanceMiles: string;
 vehicleType: string;
 paymentTerms: string;
 loadDetailSummary: LoadDetailItem[];
 /** FK to drivers.id — null when unassigned */
 assignedDriverId?: string | null;
 exchange_visibility?: string | null;
 awarded_carrier_company_id?: string | null;
 direct_invite_company_id?: string | null;
}

type SelectOption = readonly [string, string];
type MultiSelectField = 'collectionAccessRestrictions' | 'deliveryAccessRestrictions' | 'specialRequirements' | 'documentChecklist';

const VEHICLE_GROUPS: ReadonlyArray<readonly [string, ReadonlyArray<SelectOption>]> = [
 ['Vans', [['Small Van', 'van_small'], ['SWB Van', 'swb_van'], ['MWB Van', 'mwb_van'], ['LWB Van', 'lwb_van'], ['XLWB Van', 'xlwb_van'], ['Luton', 'luton'], ['Luton Tail Lift', 'luton_tail_lift'], ['Curtainside Van', 'curtainside_van']]],
 ['Rigid Trucks', [['3.5T', 'truck_3_5t'], ['5T', 'truck_5t'], ['7.5T', 'truck_7_5t'], ['12T', 'truck_12t'], ['18T', 'truck_18t'], ['26T', 'truck_26t']]],
 ['HGV / Artics', [['Artic 44T Curtainsider', 'artic_44t_curtainsider'], ['Artic 44T Box Trailer', 'artic_44t_box_trailer'], ['Artic 44T Flatbed', 'artic_44t_flatbed'], ['Artic 44T Refrigerated', 'artic_44t_refrigerated'], ['Artic 44T Double Deck', 'artic_44t_double_deck']]],
 ['Specialist Vehicles', [['Hiab', 'hiab'], ['Moffett', 'moffett'], ['ADR Vehicle', 'adr_vehicle'], ['Refrigerated Vehicle', 'refrigerated_vehicle'], ['Temperature Controlled Vehicle', 'temperature_controlled_vehicle']]],
] as const;

const CARGO_OPTIONS: ReadonlyArray<SelectOption> = [
 ['Documents', 'documents'],
 ['Parcels', 'parcels'],
 ['Pallets', 'pallets'],
 ['Machinery', 'machinery'],
 ['Furniture', 'furniture'],
 ['Retail Goods', 'retail_goods'],
 ['Mixed Freight', 'mixed_freight'],
 ['ADR Goods', 'adr_goods'],
 ['Temperature Controlled Freight', 'temperature_controlled_freight'],
 ['Other', 'other'],
] as const;

const ACCESS_OPTIONS = ['Residential Address', 'Commercial Premises', 'Limited Access', 'City Centre Delivery', 'Timed Booking Required'];
const SPECIAL_OPTIONS = ['ADR Required', 'Temperature Controlled', 'Two Man Crew Required', 'Fragile Goods', 'High Value Goods'];
const DOCUMENT_OPTIONS = ['Commercial Invoice', 'Packing List', 'Delivery Notes', 'Customs Documents', 'Other Attachments'];
const PALLET_TYPES = ['Standard Pallet', 'Euro Pallet', 'Oversized Pallet'];
const JOB_FORM_STEPS = ['Customer', 'Collection & Delivery', 'References', 'Vehicle & Cargo', 'Requirements & Documents', 'Pricing'];

const vehicleLabelFor = (value: string) =>
 VEHICLE_GROUPS.flatMap(([, options]) => options).find(([, optionValue]) => optionValue === value)?.[0] ?? value.replace(/_/g, ' ');

const cargoLabelFor = (value: string) =>
 CARGO_OPTIONS.find(([, optionValue]) => optionValue === value)?.[0] ?? value.replace(/_/g, ' ');

const toNumberOrNull = (value: string) => {
 const parsed = Number(value);
 return value.trim() && Number.isFinite(parsed) ? parsed : null;
};

const cleanFileName = (value: string) =>
 value.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-');

const buildDateTime = (date: string, time: string) =>
 date && time && time !== 'ASAP' ? `${date}T${time}:00` : null;

function JobsPageInner() {
 const router = useRouter();
 const searchParams = useSearchParams();
 const { user, hasSupabaseSession } = useAuth();
 const [companyId, setCompanyId] = useState<string | null>(null);
 const [companyLoading, setCompanyLoading] = useState(false);
 const [companyError, setCompanyError] = useState<string | null>(null);
 const [dbError, setDbError] = useState<string | null>(null);
 const [flowMessage, setFlowMessage] = useState<string | null>(null);
 const [modalError, setModalError] = useState<string | null>(null);
 const [isSubmitting, setIsSubmitting] = useState(false);
 const [jobs, setJobs] = useState<Job[]>([]);
 const [jobsLoaded,setJobsLoaded]=useState(false);
 const [loadedJobsCompany,setLoadedJobsCompany]=useState<string|null>(null);
 const useHerculesJobs=['company_admin','company_owner','carrier_admin','fleet_manager','dispatcher'].includes(resolveWorkspaceRole(user));
 const [filteredJobs, setFilteredJobs] = useState<Job[]>([]);
 const [jobsPage, setJobsPage] = useState(0);
 const JOBS_PER_PAGE = 20;
 const [searchTerm, setSearchTerm] = useState('');
 const statusParam = searchParams.get('status');
 const companyAdmin = resolveWorkspaceRole(user)==='company_admin';
 const myLoadsView = companyAdmin && searchParams.get('view')==='my-loads';
 const [statusFilter, setStatusFilter] = useState(() => resolveJobStatusFilter(statusParam));
 const [jobGroup,setJobGroup]=useState<HerculesJobGroup>(()=>companyAdmin&&!myLoadsView&&!statusParam?'active':'all');
 useEffect(()=>{if(companyAdmin){setJobGroup(myLoadsView||statusParam?'all':'active');setJobsPage(0);}},[companyAdmin,myLoadsView,statusParam]);
 const [pickupFilter, setPickupFilter] = useState('');
 const [deliveryFilter, setDeliveryFilter] = useState('');
 const [dateFilter, setDateFilter] = useState('');
 const [customerFilter, setCustomerFilter] = useState('');
 const [driverFilter, setDriverFilter] = useState('');
 const [drivers, setDrivers] = useState<Array<{ id: string; displayName: string }>>([]);
 const [showModal, setShowModal] = useState(false);
 // Direct invite state
 const [directInviteJob, setDirectInviteJob] = useState<Job | null>(null);
 const [carrierCompanies, setCarrierCompanies] = useState<Array<{ id: string; name: string }>>([]);
 const [directInviteCarrierId, setDirectInviteCarrierId] = useState('');
 const [directInviteSending, setDirectInviteSending] = useState(false);
 const [directInviteError, setDirectInviteError] = useState('');
 const [jobFormStep, setJobFormStep] = useState(0);
 const [formData, setFormData] = useState({
 clientName: '',
 clientEmail: '',
 clientPhone: '',
 pickupPostcode: '',
 pickupAddress: '',
 pickupLocation: '',
 pickupDate: '',
 pickupTime: '',
 deliveryPostcode: '',
 deliveryAddress: '',
 deliveryLocation: '',
 deliveryDate: '',
 deliveryTime: '',
 collectionContactName: '',
 collectionContactPhone: '',
 deliveryContactName: '',
 deliveryContactPhone: '',
 customerReference: '',
 purchaseOrderNumber: '',
 bookingReference: '',
 vehicleType: 'lwb_van',
 cargoType: 'pallets',
 cargoQuantity: '1',
 totalWeightKg: '',
 lengthCm: '',
 widthCm: '',
 heightCm: '',
 cargoValueGbp: '',
 palletType: 'Standard Pallet',
 palletStackable: 'yes',
 collectionForkliftAvailable: false,
 collectionTailLiftRequired: false,
 collectionHandballRequired: false,
 deliveryForkliftAvailable: false,
 deliveryTailLiftRequired: false,
 deliveryHandballRequired: false,
 collectionAccessRestrictions: [] as string[],
 deliveryAccessRestrictions: [] as string[],
 specialRequirements: [] as string[],
 documentChecklist: [] as string[],
 exchangeVisibility: 'private',
 budgetAmount: '',
 isFixedPrice: false,
 cargoNotes: '',
 });
 const [formErrors, setFormErrors] = useState<Record<string, string>>({});
 const [documentFiles, setDocumentFiles] = useState<File[]>([]);

 const loadCompanyId = async (userId: string) => {
 setCompanyLoading(true);
 setCompanyError(null);
 const resolvedCompanyId = await resolveActiveCompanyId({ userId, fallbackCompanyId: null });
 if (resolvedCompanyId) {
 setCompanyId(resolvedCompanyId);
 } else {
 setCompanyError('Company profile not loaded yet. Please wait a moment and try again.');
 }
 setCompanyLoading(false);
 };

 useEffect(() => {
 if (user?.companyId) {
 // Fast path: company already resolved in auth context no RPC needed.
 setCompanyId(user.companyId);
 } else if (hasSupabaseSession && user?.id && !companyId) {
 loadCompanyId(user.id);
 }
 }, [user?.id, user?.companyId, hasSupabaseSession, companyId]);

 // Synchronize statusFilter when ?status= query parameter changes client-side
 // (e.g. navigating from /admin/jobs?status=delivered to ?status=posted without unmounting).
 useEffect(() => {
   setStatusFilter(resolveJobStatusFilter(statusParam));
 }, [statusParam]);
 useEffect(()=>{setJobGroup('all');setJobsPage(0);},[myLoadsView]);

 useEffect(() => {
 loadJobs();
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [hasSupabaseSession, companyId]);

 useEffect(() => {
 if (companyId && isSupabaseConfigured) {
 loadDrivers(companyId);
 }
 }, [companyId]);

 useEffect(() => {
 filterJobs();
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [jobs, searchTerm, statusFilter, pickupFilter, deliveryFilter, dateFilter, customerFilter, driverFilter, jobGroup, useHerculesJobs, myLoadsView, companyId, drivers]);

 const loadJobs = async () => {
 setJobsLoaded(false);
 setLoadedJobsCompany(null);
 setDbError(null);
 if (hasSupabaseSession) {
 if (!companyId) {
 setJobs([]);
 setFilteredJobs([]);
 return;
 }

 const { data, error } = await supabase
 .from('jobs')
 .select('id, company_id, status, current_status, vehicle_type, cargo_type, pickup_location, pickup_postcode, pickup_datetime, pickup_time_slot, delivery_location, delivery_postcode, delivery_datetime, delivery_time_slot, items, pallets, weight_kg, length_cm, width_cm, height_cm, client_name, client_email, client_phone, collection_contact_name, collection_contact_phone, delivery_contact_name, delivery_contact_phone, customer_reference, purchase_order_number, booking_reference, requested_vehicle_label, requested_cargo_label, cargo_value_gbp, pallet_type, pallet_stackable, collection_forklift_available, collection_tail_lift_required, collection_handball_required, delivery_forklift_available, delivery_tail_lift_required, delivery_handball_required, document_checklist, load_details, special_requirements, access_restrictions, job_distance_miles, exchange_visibility, awarded_carrier_company_id, direct_invite_company_id, assigned_driver_id, created_at, updated_at')
 .or('company_id.eq.' + companyId + ',assigned_company_id.eq.' + companyId + ',awarded_carrier_company_id.eq.' + companyId)
 .order('created_at', { ascending: false });

 if (error) {
 console.error('Failed to load jobs from Supabase:', error.message);
 setJobs([]);
 setFilteredJobs([]);
 setDbError(`Failed to load jobs: ${error.message}`);
 return;
 }
 if (data) {
 const mapped: Job[] = data.map((row: Record<string, unknown>) => {
 const clientFields = getJobClientFields(row);
 const rawDistanceMiles =
 typeof row.job_distance_miles === 'number'
 ? row.job_distance_miles
 : row.job_distance_miles !== null && row.job_distance_miles !== undefined
 ? Number(row.job_distance_miles)
 : null;
 const distanceMiles =
 rawDistanceMiles !== null && Number.isFinite(rawDistanceMiles)
 ? `${rawDistanceMiles.toFixed(1)} mi`
 : '';

 return {
 id: row.id as string,
 jobRef: (row.id as string).slice(0, 13).toUpperCase(),
 companyId: (row.company_id as string) || '',
 client: {
 name: clientFields.name,
 email: clientFields.email,
 phone: clientFields.phone,
 },
 pickup: {
 location: (row.pickup_location as string) || '',
 date: row.pickup_datetime ? (row.pickup_datetime as string).slice(0, 10) : '',
 time: row.pickup_datetime ? (row.pickup_datetime as string).slice(11, 16) : '',
 postcode: (row.pickup_postcode as string) || undefined,
 },
 delivery: {
 location: (row.delivery_location as string) || '',
 date: row.delivery_datetime ? (row.delivery_datetime as string).slice(0, 10) : '',
 time: row.delivery_datetime ? (row.delivery_datetime as string).slice(11, 16) : '',
 postcode: (row.delivery_postcode as string) || undefined,
 },
 cargo: {
 type: (row.cargo_type as string) || 'Other',
 quantity: (row.items as number) || 1,
 notes: clientFields.cargoNotes,
 },
 status: (row.current_status as string) || (row.status as string) || JOB_STATUS.RECEIVED,
 createdAt: row.created_at as string,
 updatedAt: row.updated_at as string,
 distanceMiles,
 vehicleType: ((row.requested_vehicle_label as string | null) || (row.vehicle_type as string | null) || 'unknown').replace(/_/g, ' '),
 paymentTerms: 'Not provided',
 loadDetailSummary: getLoadDetailSummary(row, 6),
 assignedDriverId: (row.assigned_driver_id as string | null) ?? null,
 exchange_visibility: (row.exchange_visibility as string | null) ?? null,
 awarded_carrier_company_id: (row.awarded_carrier_company_id as string | null) ?? null,
 direct_invite_company_id: (row.direct_invite_company_id as string | null) ?? null,
 };
 });
 setJobs(mapped);
 setLoadedJobsCompany(companyId);
 setJobsLoaded(true);
 return;
 }
 }
 setJobs([]);
 setFilteredJobs([]);
 };

 const loadDrivers = async (cid: string) => {
 if (!isSupabaseConfigured) return;
 const { data } = await supabase
 .from('drivers')
 .select('id, display_name')
 .eq('company_id', cid)
 .eq('status', 'active')
 .order('display_name');
 if (data) {
 setDrivers(
 (data as Array<{ id: string; display_name: string }>).map((d) => ({
  id: d.id,
  displayName: d.display_name,
 })),
 );
 }
 };

 const filterJobs = () => {
 let filtered = myLoadsView ? ownedCompanyLoads(jobs,companyId) : jobs;

 if (useHerculesJobs && jobGroup !== 'all') filtered=filtered.filter(job=>matchesHerculesJobGroup(job,jobGroup));
 if (statusFilter !== 'All') {
 filtered = filtered.filter(job => job.status === statusFilter);
 }

 if (searchTerm) {
 const term = searchTerm.toLowerCase();
 filtered = filtered.filter(job =>
 job.jobRef.toLowerCase().includes(term) ||
 job.client.name.toLowerCase().includes(term) ||
 job.pickup.location.toLowerCase().includes(term) ||
 job.delivery.location.toLowerCase().includes(term) ||
 (companyAdmin && (drivers.find(d=>d.id===job.assignedDriverId)?.displayName??'').toLowerCase().includes(term))
 );
 }

 if (pickupFilter.trim()) {
 const term = pickupFilter.trim().toLowerCase();
 filtered = filtered.filter((job) => job.pickup.location.toLowerCase().includes(term));
 }

 if (deliveryFilter.trim()) {
 const term = deliveryFilter.trim().toLowerCase();
 filtered = filtered.filter((job) => job.delivery.location.toLowerCase().includes(term));
 }

 if (customerFilter.trim()) {
 const term = customerFilter.trim().toLowerCase();
 filtered = filtered.filter((job) => job.client.name.toLowerCase().includes(term));
 }

 if (dateFilter) {
 filtered = filtered.filter((job) => job.pickup.date === dateFilter || job.delivery.date === dateFilter);
 }

 if (driverFilter) {
 filtered = filtered.filter((job) => job.assignedDriverId === driverFilter);
 }

 setFilteredJobs(filtered);
 setJobsPage(0);
 };

 const sendDirectInvite = async () => {
 if (!directInviteJob || !directInviteCarrierId || !companyId) return;
 setDirectInviteSending(true);
 setDirectInviteError('');
 setFlowMessage(null);
 const { accessToken, error: tokenError } = await getAccessToken();
 if (tokenError || !accessToken) {
  setDirectInviteError(tokenError ?? 'Your session has expired.');
  setDirectInviteSending(false);
  return;
 }
 const response = await fetch(`/api/admin/jobs/${encodeURIComponent(directInviteJob.id)}/manage`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
  body: JSON.stringify({
   action: 'direct_invite',
   companyId,
   carrierCompanyId: directInviteCarrierId,
  }),
 });
 const payload = (await response.json().catch(() => ({}))) as { error?: string };
 if (!response.ok) {
  setDirectInviteError(payload.error ?? 'Failed to send Direct Booking.');
 } else {
  setDirectInviteJob(null);
  setFlowMessage('Direct Booking sent to the selected carrier.');
  void loadJobs();
 }
 setDirectInviteSending(false);
 };


 /**
  * Transition a job to a new status.
  *
  * Guard order (fail-closed):
  *  1. Supabase and companyId must be available.
  *  2. validateJobTransition — resolves job from local state, verifies
  *     ownership (company_id = companyId), and checks the transition is in
  *     ALLOWED_STATUS_TRANSITIONS before any network call is made.
  *  3. Supabase update is additionally scoped with .eq('company_id', companyId)
  *     as a defense-in-depth server-side guard.
  */
 const handleStatusChange = async (id: string, newStatus: string) => {
 if (!companyId) return;
 setDbError(null);
 setFlowMessage(null);
 const transitionRecords: JobTransitionRecord[] = jobs.map((j) => ({ id: j.id, status: j.status, companyId: j.companyId }));
 const validation = validateJobTransition({ jobs: transitionRecords, id, newStatus, activeCompanyId: companyId });
 if (!validation.ok) { setDbError(validation.message); return; }

 const { accessToken, error: tokenError } = await getAccessToken();
 if (tokenError || !accessToken) { setDbError(tokenError ?? 'Your session has expired.'); return; }
 const action = newStatus === JOB_STATUS.POSTED ? 'publish' : newStatus === JOB_STATUS.CANCELLED ? 'cancel' : null;
 if (!action) { setDbError(`Status ${newStatus} must be changed through the canonical execution workflow.`); return; }
 const response = await fetch(`/api/admin/jobs/${encodeURIComponent(id)}/manage`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
  body: JSON.stringify({ action, companyId }),
 });
 const payload = (await response.json().catch(() => ({}))) as { error?: string; cancellationRequested?: boolean };
 if (!response.ok) { setDbError(payload.error ?? 'The job status could not be changed.'); return; }
 setFlowMessage(payload.cancellationRequested ? 'Cancellation request sent to the other party.' : action === 'cancel' ? 'Job cancelled.' : 'Job published to the exchange.');
 await loadJobs();
 };


 /**
  * Post an eligible draft job to the marketplace.
  *
  * Reuses the same validateJobTransition guard as handleStatusChange.
  * The transition draft→posted must be in ALLOWED_STATUS_TRANSITIONS, so a
  * separate eligibility rule is not needed here.  The Supabase call also
  * guards with .eq('status', JOB_STATUS.RECEIVED) to prevent double-posts
  * in the event of a race condition.
  *
  * Preserves exchange_posted_at and updated_at on success.
  */
 const handlePostJob = async (id: string) => {
 if (!companyId) return;
 setDbError(null);
 setFlowMessage(null);
 const transitionRecords: JobTransitionRecord[] = jobs.map((j) => ({ id: j.id, status: j.status, companyId: j.companyId }));
 const validation = validateJobTransition({ jobs: transitionRecords, id, newStatus: JOB_STATUS.POSTED, activeCompanyId: companyId });
 if (!validation.ok) { setDbError(validation.message); return; }
 const { accessToken, error: tokenError } = await getAccessToken();
 if (tokenError || !accessToken) { setDbError(tokenError ?? 'Your session has expired.'); return; }
 const response = await fetch(`/api/admin/jobs/${encodeURIComponent(id)}/manage`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
  body: JSON.stringify({ action: 'publish', companyId }),
 });
 const payload = (await response.json().catch(() => ({}))) as { error?: string };
 if (!response.ok) { setDbError(payload.error ?? 'Failed to publish job.'); return; }
 setFlowMessage('Job published to the exchange.');
 await loadJobs();
 };


 const validateForm = () => {
 const errors: Record<string, string> = {};

 if (!formData.clientName.trim()) errors.clientName = 'Client name is required';
 if (!formData.clientEmail.trim()) errors.clientEmail = 'Client email is required';
 if (formData.clientEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.clientEmail)) {
 errors.clientEmail = 'Invalid email format';
 }
 if (!formData.clientPhone.trim()) errors.clientPhone = 'Client phone is required';
 if (!formData.pickupPostcode.trim()) errors.pickupPostcode = 'Pickup postcode is required';
 if (!formData.pickupAddress.trim()) errors.pickupAddress = 'Pickup address is required';
 if (formData.pickupTime !== 'ASAP' && !formData.pickupDate) errors.pickupDate = 'Pickup date is required';
 if (!formData.pickupTime) errors.pickupTime = 'Pickup time is required';
 if (!formData.deliveryPostcode.trim()) errors.deliveryPostcode = 'Delivery postcode is required';
 if (!formData.deliveryAddress.trim()) errors.deliveryAddress = 'Delivery address is required';
 if (formData.deliveryTime !== 'ASAP' && !formData.deliveryDate) errors.deliveryDate = 'Delivery date is required';
 if (!formData.deliveryTime) errors.deliveryTime = 'Delivery time is required';
 if (!formData.collectionContactName.trim()) errors.collectionContactName = 'Collection contact name is required';
 if (!formData.collectionContactPhone.trim()) errors.collectionContactPhone = 'Collection contact phone is required';
 if (!formData.deliveryContactName.trim()) errors.deliveryContactName = 'Delivery contact name is required';
 if (!formData.deliveryContactPhone.trim()) errors.deliveryContactPhone = 'Delivery contact phone is required';
 if (!formData.cargoQuantity || parseInt(formData.cargoQuantity) < 1) {
 errors.cargoQuantity = 'Quantity must be at least 1';
 }

 setFormErrors(errors);
 return Object.keys(errors).length === 0;
 };

 const handleCreateJob = async (status: string = JOB_STATUS.POSTED) => {
 if (!validateForm()) return;
 setIsSubmitting(true);
 setModalError(null);
 setDbError(null);

 if (hasSupabaseSession) {
 // Resolve companyId use state value or re-fetch if missing
 let resolvedCompanyId = companyId;
 if (!resolvedCompanyId && user?.id) {
 const fallbackCompanyId = await resolveActiveCompanyId({ userId: user.id, fallbackCompanyId: null });
 if (fallbackCompanyId) {
 resolvedCompanyId = fallbackCompanyId;
 setCompanyId(resolvedCompanyId);
 } else {
 setCompanyError('Company profile not loaded yet. Please wait a moment and try again.');
 setIsSubmitting(false);
 return;
 }
 }
 if (!resolvedCompanyId) {
 setCompanyError('Company profile not loaded yet. Please wait a moment and try again.');
 setIsSubmitting(false);
 return;
 }
 const { accessToken: createAccessToken, error: createTokenError } = await getAccessToken();
 if (createTokenError || !createAccessToken) {
 setModalError(createTokenError ?? 'Session expired before the job could be created.');
 setIsSubmitting(false);
 return;
 }

 const quantity = Number.parseInt(formData.cargoQuantity, 10);
 const publishToExchange = status !== 'draft' && formData.exchangeVisibility === 'exchange';
 const createResponse = await fetch('/api/jobs/create', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${createAccessToken}` },
 body: JSON.stringify({
 idempotencyKey: crypto.randomUUID(),
 companyId: resolvedCompanyId,
 mode: 'admin',
 jobStatus: status === 'draft' ? 'draft' : 'posted',
 visibility: formData.exchangeVisibility === 'exchange' ? 'exchange' : 'private',
 publish: publishToExchange,
 directInviteCompanyId: null,
 clientName: formData.clientName.trim(),
 clientEmail: formData.clientEmail.trim() || null,
 clientPhone: formData.clientPhone.trim() || null,
 pickupDateTime: buildDateTime(formData.pickupDate, formData.pickupTime) || '',
 pickupTimeSlot: formData.pickupTime,
 pickupAddress: formData.pickupAddress.trim(),
 pickupPostcode: formData.pickupPostcode.trim().toUpperCase(),
 collectionContact: formData.collectionContactName.trim() || null,
 collectionPhone: formData.collectionContactPhone.trim() || null,
 deliveryDateTime: buildDateTime(formData.deliveryDate, formData.deliveryTime),
 deliveryTimeSlot: formData.deliveryTime,
 deliveryAddress: formData.deliveryAddress.trim(),
 deliveryPostcode: formData.deliveryPostcode.trim().toUpperCase(),
 deliveryContact: formData.deliveryContactName.trim() || null,
 deliveryPhone: formData.deliveryContactPhone.trim() || null,
 additionalStops: [],
 vehicleLabel: vehicleLabelFor(formData.vehicleType),
 cargoLabel: cargoLabelFor(formData.cargoType),
 weightKg: toNumberOrNull(formData.totalWeightKg),
 pallets: formData.cargoType === 'pallets' ? quantity : null,
 itemCount: Number.isFinite(quantity) ? quantity : null,
 lengthCm: toNumberOrNull(formData.lengthCm),
 widthCm: toNumberOrNull(formData.widthCm),
 heightCm: toNumberOrNull(formData.heightCm),
 cargoValueGbp: toNumberOrNull(formData.cargoValueGbp),
 customerReference: formData.customerReference.trim() || null,
 purchaseOrder: formData.purchaseOrderNumber.trim() || null,
 bookingReference: formData.bookingReference.trim() || null,
 customerPrice: toNumberOrNull(formData.budgetAmount),
 targetCarrierCost: null,
 tailLift: formData.collectionTailLiftRequired,
 forklift: formData.collectionForkliftAvailable,
 handball: formData.collectionHandballRequired,
 adr: false,
 temperatureControlled: false,
 fragile: false,
 deliveryTailLift: formData.deliveryTailLiftRequired,
 deliveryForklift: formData.deliveryForkliftAvailable,
 deliveryHandball: formData.deliveryHandballRequired,
 palletType: formData.cargoType === 'pallets' ? formData.palletType : null,
 palletStackable: formData.cargoType === 'pallets' ? formData.palletStackable === 'yes' : null,
 documentChecklist: formData.documentChecklist,
 collectionAccessRestrictions: formData.collectionAccessRestrictions,
 deliveryAccessRestrictions: formData.deliveryAccessRestrictions,
 specialRequirementsList: formData.specialRequirements,
 isFixedPrice: formData.isFixedPrice,
 publicQuoteNotes: null,
 executionInstructions: formData.cargoNotes.trim() || null,
 notes: formData.cargoNotes.trim() || null,
 }),
 });
 const createPayload = (await createResponse.json().catch(() => ({}))) as { job?: { id?: string }; error?: string };
 if (!createResponse.ok || !createPayload.job?.id) {
 setModalError(createPayload.error ?? 'Job could not be created.');
 setIsSubmitting(false);
 return;
 }
 const insertedJob = createPayload.job;

 if (documentFiles.length > 0 && insertedJob.id) {
 const documentRows: Array<{ storagePath: string; fileName: string; fileSizeBytes: number; mimeType: string | null }> = [];
 for (const file of documentFiles) {
 const storagePath = `${resolvedCompanyId}/${insertedJob.id}/${Date.now()}-${cleanFileName(file.name)}`;
 const { error: uploadError } = await supabase.storage.from('load-documents').upload(storagePath, file, {
 cacheControl: '3600',
 upsert: false,
 contentType: file.type || undefined,
 });
 if (uploadError) {
 if (documentRows.length > 0) {
 await supabase.storage.from('load-documents').remove(documentRows.map((document) => document.storagePath));
 }
 setModalError(`Job was created, but document upload failed for ${file.name}: ${uploadError.message}`);
 setIsSubmitting(false);
 await loadJobs();
 return;
 }
 documentRows.push({
 storagePath,
 fileName: file.name,
 fileSizeBytes: file.size,
 mimeType: file.type || null,
 });
 }

 const { accessToken, error: accessTokenError } = await getAccessToken();
 if (accessTokenError || !accessToken) {
 await supabase.storage.from('load-documents').remove(documentRows.map((document) => document.storagePath));
 setModalError(accessTokenError ?? 'Session expired before document metadata could be saved.');
 setIsSubmitting(false);
 await loadJobs();
 return;
 }

 const documentResponse = await fetch(`/api/admin/jobs/${encodeURIComponent(insertedJob.id)}/documents`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
 body: JSON.stringify({ companyId: resolvedCompanyId, documents: documentRows }),
 });
 const documentPayload = (await documentResponse.json().catch(() => ({}))) as { error?: string };
 if (!documentResponse.ok) {
 setModalError(`Job was created, but document records could not be saved: ${documentPayload.error ?? 'Unknown document service error.'}`);
 setIsSubmitting(false);
 await loadJobs();
 return;
 }
 }
 setStatusFilter('All');
 await loadJobs();
 } else {
 setModalError('A live Supabase session is required to create jobs safely.');
 setIsSubmitting(false);
 return;
 }
 setIsSubmitting(false);
 closeModal();
 };

 const closeModal = () => {
 setShowModal(false);
 setJobFormStep(0);
 setModalError(null);
 setFormData({
 clientName: '',
 clientEmail: '',
 clientPhone: '',
 pickupPostcode: '',
 pickupAddress: '',
 pickupLocation: '',
 pickupDate: '',
 pickupTime: '',
 deliveryPostcode: '',
 deliveryAddress: '',
 deliveryLocation: '',
 deliveryDate: '',
 deliveryTime: '',
 collectionContactName: '',
 collectionContactPhone: '',
 deliveryContactName: '',
 deliveryContactPhone: '',
 customerReference: '',
 purchaseOrderNumber: '',
 bookingReference: '',
 vehicleType: 'lwb_van',
 cargoType: 'pallets',
 cargoQuantity: '1',
 totalWeightKg: '',
 lengthCm: '',
 widthCm: '',
 heightCm: '',
 cargoValueGbp: '',
 palletType: 'Standard Pallet',
 palletStackable: 'yes',
 collectionForkliftAvailable: false,
 collectionTailLiftRequired: false,
 collectionHandballRequired: false,
 deliveryForkliftAvailable: false,
 deliveryTailLiftRequired: false,
 deliveryHandballRequired: false,
 collectionAccessRestrictions: [],
 deliveryAccessRestrictions: [],
 specialRequirements: [],
 documentChecklist: [],
 exchangeVisibility: 'private',
 budgetAmount: '',
 isFixedPrice: false,
 cargoNotes: '',
 });
 setDocumentFiles([]);
 setFormErrors({});
 };

 const toggleFormArrayValue = (field: MultiSelectField, value: string) => {
 setFormData((current) => {
 const selected = current[field];
 return {
 ...current,
 [field]: selected.includes(value)
 ? selected.filter((item) => item !== value)
 : [...selected, value],
 };
 });
 };

 const canManageOwnedJobs = ['owner', 'admin', 'dispatcher'].includes((user?.membershipRole ?? '').trim().toLowerCase());
 const newJobDisabled = (hasSupabaseSession && companyLoading) || isSubmitting;
 const JobsRegister=companyAdmin?HerculesCompanyJobs:useHerculesJobs?HerculesJobs:JobsOperationalTable;
 const openDirectInvite = async (row: ReturnType<typeof jobToRow>) => {
   // Resolve the canonical Job from the source collection by ID to preserve
   // all fields (exchange_visibility, direct_invite_company_id, etc.).
   const canonical = jobs.find((j) => j.id === row.id) ?? null;
   if (!canonical) return;
   setDirectInviteJob(canonical);
   setDirectInviteCarrierId('');
   setDirectInviteError('');
   if (!isSupabaseConfigured) return;
   const { data } = await supabase
    .from('companies')
    .select('id, name')
    .neq('id', companyId ?? '')
    .eq('status', 'active')
    .order('name');
   setCarrierCompanies((data ?? []) as Array<{ id: string; name: string }>);
 };
 const companyRecordsReady=!!companyId&&companyId===user?.companyId&&loadedJobsCompany===companyId&&jobsLoaded&&!companyError&&!dbError;

 return (
 <ProtectedRoute>
 {!myLoadsView&&<PendingBookingOffers onChanged={() => { void loadJobs(); }} />}
 {myLoadsView?<HerculesMyLoads role="admin" adminError={companyError||dbError} adminMessage={flowMessage} adminActions={(id,close,refresh)=>{
   const job=jobs.find(j=>j.id===id&&j.companyId===companyId);
   if(!companyRecordsReady||!canManageOwnedJobs||!job)return null;
   const row=jobToRow(job);
   return <>{job.status==='draft'&&<OriginalButton size="sm" onClick={async()=>{close();await handlePostJob(id);await refresh();}}>Publish draft</OriginalButton>}
    {allowedStatusTransitions(job.status).includes(JOB_STATUS.CANCELLED)&&<OriginalButton size="sm" variant="secondary" onClick={async()=>{close();await handleStatusChange(id,JOB_STATUS.CANCELLED);await refresh();}}>Cancel load</OriginalButton>}
    {isDirectInviteEligible(row)&&<OriginalButton size="sm" variant="secondary" onClick={()=>{close();void openDirectInvite(row);}}>Invite carrier</OriginalButton>}</>;
 }}/> : <JobsRegister
  companyId={companyAdmin&&companyRecordsReady&&user?.financeAccess==='full'?companyId:null}
  allFilteredJobs={companyAdmin&&companyRecordsReady?(myLoadsView?ownedCompanyLoads(filteredJobs,companyId):filteredJobs).map(jobToRow):[]}
  allJobs={(!companyAdmin||companyRecordsReady)&&jobsLoaded&&!companyError&&!dbError&&jobs.length<1000?(myLoadsView?ownedCompanyLoads(jobs,companyId):jobs).map(jobToRow):null}
  myLoadsView={myLoadsView}
  group={jobGroup}
  onGroupChange={value=>{setJobGroup(value);setStatusFilter('All');setJobsPage(0);}}
  filteredJobs={filteredJobs.slice(jobsPage * JOBS_PER_PAGE, (jobsPage + 1) * JOBS_PER_PAGE).map(jobToRow)}
  page={jobsPage}
  perPage={JOBS_PER_PAGE}
  totalFiltered={filteredJobs.length}
  onPageChange={setJobsPage}
  searchTerm={searchTerm}
  statusFilter={statusFilter}
  pickupFilter={pickupFilter}
  deliveryFilter={deliveryFilter}
  dateFilter={dateFilter}
  customerFilter={customerFilter}
  driverFilter={driverFilter}
  onDriverFilterChange={setDriverFilter}
  drivers={drivers}
  onSearchTermChange={setSearchTerm}
  onStatusFilterChange={setStatusFilter}
  onPickupFilterChange={setPickupFilter}
  onDeliveryFilterChange={setDeliveryFilter}
  onDateFilterChange={setDateFilter}
  onCustomerFilterChange={setCustomerFilter}
  onNewJob={() => { setCompanyError(null); setModalError(null); setShowModal(true); }}
  canCreateJob={canManageOwnedJobs}
  onViewJob={(id) => router.push(`/admin/jobs/${id}`)}
  onEditJob={(id) => router.push(`/admin/jobs/${id}/edit`)}
  canEditJob={(row) => canManageOwnedJobs && jobs.some((job) => job.id === row.id && job.companyId === companyId)}
  canManageJob={(row) => canManageOwnedJobs && jobs.some((job) => job.id === row.id && job.companyId === companyId)}
  onDirectInvite={openDirectInvite}
  onStatusChange={(id, newStatus) => { void handleStatusChange(id, newStatus); }}
  onPostJob={(id) => { void handlePostJob(id); }}
  newJobDisabled={newJobDisabled}
  companyError={companyError}
  dbError={dbError}
  flowMessage={flowMessage}
  hasSupabaseSession={hasSupabaseSession}
  onRetryCompany={user?.id ? () => loadCompanyId(user.id) : undefined}
  onDismissDbError={() => setDbError(null)}
 />}


 {/* Full-screen Create Job Workspace */}
 {showModal && (
 <div
 className="carrier-job-create-modal"
 style={{
 position: 'fixed',
 inset: 0,
 backgroundColor: '#f1f5f9',
 zIndex: 1000,
 display: 'flex',
 flexDirection: 'column',
 }}
 >
 <div
 className="carrier-job-create-workspace"
 style={{
 backgroundColor: 'white',
 width: '100%',
 minHeight: '100vh',
 display: 'flex',
 flexDirection: 'column',
 }}
 >
 {/* Workspace Header */}
 <div className="carrier-job-create-header" style={{
 padding: '1rem 1.5rem',
 borderBottom: '1px solid #e5e7eb',
 backgroundColor: '#111827',
 display: 'flex',
 alignItems: 'center',
 justifyContent: 'space-between',
 gap: '1rem',
 }}>
 <div>
 <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: '700', color: 'white' }}>
 Create New Job
 </h2>
 <div style={{ marginTop: '0.2rem', color: '#cbd5e1', fontSize: '0.85rem' }}>
 Full operational load capture for planning, quoting and dispatch.
 </div>
 </div>
 <button
 onClick={closeModal}
 style={{ padding: '0.55rem 0.9rem', background: '#1f2937', color: '#f8fafc', border: '1px solid #334155', borderRadius: '8px', cursor: 'pointer', fontWeight: 700 }}
 >
 Close
 </button>
 </div>

 <nav className="admin-job-mobile-stepper" aria-label="Create job steps">
 {JOB_FORM_STEPS.map((step, index) => (
 <button
 key={step}
 type="button"
 className="admin-job-mobile-stepper__tab"
 data-active={index === jobFormStep}
 aria-current={index === jobFormStep ? 'step' : undefined}
 onClick={() => setJobFormStep(index)}
 >
 {index + 1}. {step}
 </button>
 ))}
 </nav>

 {/* Workspace Body */}
 <div className="carrier-job-create-body" style={{ flex: 1, overflow: 'auto', padding: '1.25rem 1.5rem 7rem', backgroundColor: '#f8fafc' }}>
 {/* Client Information */}
 <div className={jobFormStep === 0 ? 'admin-job-section active' : 'admin-job-section'} style={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '1rem', marginBottom: '1rem' }}>
 <h3 style={{ fontSize: '1.1rem', fontWeight: '600', color: '#1f2937', marginBottom: '1rem' }}>Client Information</h3>
 <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
 <div>
 <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: '500', color: '#374151', marginBottom: '0.5rem' }}>Client Name *</label>
 <input type="text" aria-invalid={Boolean(formErrors.clientName)} value={formData.clientName} onChange={(e) => setFormData({ ...formData, clientName: e.target.value })} style={{ width: '100%', padding: '0.75rem', border: `1px solid ${formErrors.clientName ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', fontSize: '0.95rem', boxSizing: 'border-box' }} placeholder="Enter client name" />
 {formErrors.clientName && <div style={{ color: '#ef4444', fontSize: '0.8rem', marginTop: '0.25rem' }}>{formErrors.clientName}</div>}
 </div>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
 <div>
 <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: '500', color: '#374151', marginBottom: '0.5rem' }}>Email *</label>
 <input type="email" aria-invalid={Boolean(formErrors.clientEmail)} value={formData.clientEmail} onChange={(e) => setFormData({ ...formData, clientEmail: e.target.value })} style={{ width: '100%', padding: '0.75rem', border: `1px solid ${formErrors.clientEmail ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', fontSize: '0.95rem', boxSizing: 'border-box' }} placeholder="client@email.com" />
 {formErrors.clientEmail && <div style={{ color: '#ef4444', fontSize: '0.8rem', marginTop: '0.25rem' }}>{formErrors.clientEmail}</div>}
 </div>
 <div>
 <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: '500', color: '#374151', marginBottom: '0.5rem' }}>Phone *</label>
 <input type="tel" aria-invalid={Boolean(formErrors.clientPhone)} value={formData.clientPhone} onChange={(e) => setFormData({ ...formData, clientPhone: e.target.value })} style={{ width: '100%', padding: '0.75rem', border: `1px solid ${formErrors.clientPhone ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', fontSize: '0.95rem', boxSizing: 'border-box' }} placeholder="07123456789" />
 {formErrors.clientPhone && <div style={{ color: '#ef4444', fontSize: '0.8rem', marginTop: '0.25rem' }}>{formErrors.clientPhone}</div>}
 </div>
 </div>
 </div>
 </div>

 {/* Pickup and Delivery */}
 <div className={jobFormStep === 1 ? 'admin-job-section active' : 'admin-job-section'} style={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '1rem', marginBottom: '1rem' }}>
 <h3 style={{ fontSize: '1.1rem', fontWeight: '600', color: '#1f2937', marginBottom: '1rem' }}>Pickup & Delivery</h3>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
 <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '1rem' }}>
 <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', color: '#111827' }}>Collection</h4>
 <div style={{ display: 'grid', gap: '0.8rem' }}>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Pickup Postcode *</label>
 <input aria-invalid={Boolean(formErrors.pickupPostcode)} value={formData.pickupPostcode} onChange={(e) => setFormData({ ...formData, pickupPostcode: e.target.value })} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.pickupPostcode ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box' }} placeholder="BB1 1AA" />
 {formErrors.pickupPostcode && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.pickupPostcode}</div>}
 </div>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Pickup Address *</label>
 <input aria-invalid={Boolean(formErrors.pickupAddress)} value={formData.pickupAddress} onChange={(e) => setFormData({ ...formData, pickupAddress: e.target.value })} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.pickupAddress ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box' }} placeholder="Site name, street, town" />
 {formErrors.pickupAddress && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.pickupAddress}</div>}
 </div>
 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Pickup Date *</label>
 <input type="date" aria-invalid={Boolean(formErrors.pickupDate)} value={formData.pickupDate} onChange={(e) => setFormData({ ...formData, pickupDate: e.target.value })} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.pickupDate ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box' }} />
 {formErrors.pickupDate && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.pickupDate}</div>}
 </div>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Pickup Time *</label>
 <select aria-invalid={Boolean(formErrors.pickupTime)} value={formData.pickupTime} onChange={(e) => { setFormData({ ...formData, pickupTime: e.target.value }); setFormErrors(({ pickupTime: _pickupTime, pickupDate: _pickupDate, ...rest }) => rest); }} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.pickupTime ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box', backgroundColor: 'white' }}>
 <option value="">Select time</option>
 <option value="ASAP">ASAP</option>
 {generateTimeOptions().map((time) => <option key={time} value={time}>{time}</option>)}
 </select>
 {formErrors.pickupTime && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.pickupTime}</div>}
 </div>
 </div>
 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Contact Name *</label>
 <input aria-invalid={Boolean(formErrors.collectionContactName)} value={formData.collectionContactName} onChange={(e) => setFormData({ ...formData, collectionContactName: e.target.value })} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.collectionContactName ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box' }} />
 {formErrors.collectionContactName && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.collectionContactName}</div>}
 </div>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Contact Phone *</label>
 <input aria-invalid={Boolean(formErrors.collectionContactPhone)} value={formData.collectionContactPhone} onChange={(e) => setFormData({ ...formData, collectionContactPhone: e.target.value })} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.collectionContactPhone ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box' }} />
 {formErrors.collectionContactPhone && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.collectionContactPhone}</div>}
 </div>
 </div>
 </div>
 </div>

 <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '1rem' }}>
 <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', color: '#111827' }}>Delivery</h4>
 <div style={{ display: 'grid', gap: '0.8rem' }}>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Delivery Postcode *</label>
 <input aria-invalid={Boolean(formErrors.deliveryPostcode)} value={formData.deliveryPostcode} onChange={(e) => setFormData({ ...formData, deliveryPostcode: e.target.value })} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.deliveryPostcode ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box' }} placeholder="BS5 7EW" />
 {formErrors.deliveryPostcode && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.deliveryPostcode}</div>}
 </div>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Delivery Address *</label>
 <input aria-invalid={Boolean(formErrors.deliveryAddress)} value={formData.deliveryAddress} onChange={(e) => setFormData({ ...formData, deliveryAddress: e.target.value })} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.deliveryAddress ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box' }} placeholder="Site name, street, town" />
 {formErrors.deliveryAddress && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.deliveryAddress}</div>}
 </div>
 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Delivery Date *</label>
 <input type="date" aria-invalid={Boolean(formErrors.deliveryDate)} value={formData.deliveryDate} onChange={(e) => setFormData({ ...formData, deliveryDate: e.target.value })} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.deliveryDate ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box' }} />
 {formErrors.deliveryDate && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.deliveryDate}</div>}
 </div>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Delivery Time *</label>
 <select aria-invalid={Boolean(formErrors.deliveryTime)} value={formData.deliveryTime} onChange={(e) => { setFormData({ ...formData, deliveryTime: e.target.value }); setFormErrors(({ deliveryTime: _deliveryTime, deliveryDate: _deliveryDate, ...rest }) => rest); }} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.deliveryTime ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box', backgroundColor: 'white' }}>
 <option value="">Select time</option>
 <option value="ASAP">ASAP</option>
 {generateTimeOptions().map((time) => <option key={time} value={time}>{time}</option>)}
 </select>
 {formErrors.deliveryTime && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.deliveryTime}</div>}
 </div>
 </div>
 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Contact Name *</label>
 <input aria-invalid={Boolean(formErrors.deliveryContactName)} value={formData.deliveryContactName} onChange={(e) => setFormData({ ...formData, deliveryContactName: e.target.value })} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.deliveryContactName ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box' }} />
 {formErrors.deliveryContactName && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.deliveryContactName}</div>}
 </div>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Contact Phone *</label>
 <input aria-invalid={Boolean(formErrors.deliveryContactPhone)} value={formData.deliveryContactPhone} onChange={(e) => setFormData({ ...formData, deliveryContactPhone: e.target.value })} style={{ width: '100%', padding: '0.7rem', border: `1px solid ${formErrors.deliveryContactPhone ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box' }} />
 {formErrors.deliveryContactPhone && <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.2rem' }}>{formErrors.deliveryContactPhone}</div>}
 </div>
 </div>
 </div>
 </div>
 </div>
 </div>

 {/* References */}
 <div className={jobFormStep === 2 ? 'admin-job-section active' : 'admin-job-section'} style={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '1rem', marginBottom: '1rem' }}>
 <h3 style={{ fontSize: '1.1rem', fontWeight: '600', color: '#1f2937', marginBottom: '1rem' }}>References</h3>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
 <input value={formData.customerReference} onChange={(e) => setFormData({ ...formData, customerReference: e.target.value })} style={{ padding: '0.7rem', border: '1px solid #d1d5db', borderRadius: '6px' }} placeholder="Customer reference" />
 <input value={formData.purchaseOrderNumber} onChange={(e) => setFormData({ ...formData, purchaseOrderNumber: e.target.value })} style={{ padding: '0.7rem', border: '1px solid #d1d5db', borderRadius: '6px' }} placeholder="Purchase order number" />
 <input value={formData.bookingReference} onChange={(e) => setFormData({ ...formData, bookingReference: e.target.value })} style={{ padding: '0.7rem', border: '1px solid #d1d5db', borderRadius: '6px' }} placeholder="Booking reference" />
 </div>
 </div>

 {/* Vehicle and Cargo */}
 <div className={jobFormStep === 3 ? 'admin-job-section active' : 'admin-job-section'} style={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '1rem', marginBottom: '1rem' }}>
 <h3 style={{ fontSize: '1.1rem', fontWeight: '600', color: '#1f2937', marginBottom: '1rem' }}>Vehicle & Cargo</h3>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Vehicle Type</label>
 <select value={formData.vehicleType} onChange={(e) => setFormData({ ...formData, vehicleType: e.target.value })} style={{ width: '100%', padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px', backgroundColor: 'white' }}>
 {VEHICLE_GROUPS.map(([group, options]) => <optgroup key={group} label={group}>{options.map(([label, value]) => <option key={value} value={value}>{label}</option>)}</optgroup>)}
 </select>
 </div>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Cargo Type *</label>
 <select value={formData.cargoType} onChange={(e) => setFormData({ ...formData, cargoType: e.target.value })} style={{ width: '100%', padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px', backgroundColor: 'white' }}>
 {CARGO_OPTIONS.map(([label, value]) => <option key={value} value={value}>{label}</option>)}
 </select>
 </div>
 <div>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.35rem' }}>Quantity *</label>
 <input type="number" min="1" aria-invalid={Boolean(formErrors.cargoQuantity)} value={formData.cargoQuantity} onChange={(e) => setFormData({ ...formData, cargoQuantity: e.target.value })} style={{ width: '100%', padding: '0.75rem', border: `1px solid ${formErrors.cargoQuantity ? '#ef4444' : '#d1d5db'}`, borderRadius: '6px', boxSizing: 'border-box' }} />
 {formErrors.cargoQuantity && <div style={{ color: '#ef4444', fontSize: '0.8rem', marginTop: '0.25rem' }}>{formErrors.cargoQuantity}</div>}
 </div>
 <input type="number" min="0" value={formData.totalWeightKg} onChange={(e) => setFormData({ ...formData, totalWeightKg: e.target.value })} style={{ padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px' }} placeholder="Total weight kg" />
 <input type="number" min="0" value={formData.cargoValueGbp} onChange={(e) => setFormData({ ...formData, cargoValueGbp: e.target.value })} style={{ padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px' }} placeholder="Cargo value GBP" />
 </div>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
 <input type="number" min="0" value={formData.lengthCm} onChange={(e) => setFormData({ ...formData, lengthCm: e.target.value })} style={{ padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px' }} placeholder="Length cm" />
 <input type="number" min="0" value={formData.widthCm} onChange={(e) => setFormData({ ...formData, widthCm: e.target.value })} style={{ padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px' }} placeholder="Width cm" />
 <input type="number" min="0" value={formData.heightCm} onChange={(e) => setFormData({ ...formData, heightCm: e.target.value })} style={{ padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px' }} placeholder="Height cm" />
 </div>
 {formData.cargoType === 'pallets' && (
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginTop: '1rem', padding: '1rem', border: '1px solid #e5e7eb', borderRadius: '8px', background: '#f8fafc' }}>
 <select value={formData.palletType} onChange={(e) => setFormData({ ...formData, palletType: e.target.value })} style={{ padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px', backgroundColor: 'white' }}>
 {PALLET_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
 </select>
 <select value={formData.palletStackable} onChange={(e) => setFormData({ ...formData, palletStackable: e.target.value })} style={{ padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px', backgroundColor: 'white' }}>
 <option value="yes">Stackable: Yes</option>
 <option value="no">Stackable: No</option>
 </select>
 </div>
 )}
 </div>

 {/* Loading and Requirements */}
 <div className={jobFormStep === 4 ? 'admin-job-section active' : 'admin-job-section'} style={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '1rem', marginBottom: '1rem' }}>
 <h3 style={{ fontSize: '1.1rem', fontWeight: '600', color: '#1f2937', marginBottom: '1rem' }}>Loading, Access, Documents & Requirements</h3>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
 <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '1rem' }}>
 <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.9rem' }}>Collection</h4>
 {[['Forklift Available', 'collectionForkliftAvailable'], ['Tail Lift Required', 'collectionTailLiftRequired'], ['Handball Required', 'collectionHandballRequired']].map(([label, key]) => (
 <label key={key} style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', color: '#374151' }}><input type="checkbox" checked={Boolean(formData[key as keyof typeof formData])} onChange={(e) => setFormData({ ...formData, [key]: e.target.checked })} /> {label}</label>
 ))}
 </div>
 <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '1rem' }}>
 <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.9rem' }}>Delivery</h4>
 {[['Forklift Available', 'deliveryForkliftAvailable'], ['Tail Lift Required', 'deliveryTailLiftRequired'], ['Handball Required', 'deliveryHandballRequired']].map(([label, key]) => (
 <label key={key} style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', color: '#374151' }}><input type="checkbox" checked={Boolean(formData[key as keyof typeof formData])} onChange={(e) => setFormData({ ...formData, [key]: e.target.checked })} /> {label}</label>
 ))}
 </div>
 </div>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
 <div>
 <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.85rem', color: '#111827' }}>Collection Access</h4>
 {ACCESS_OPTIONS.map((option) => <label key={option} style={{ display: 'block', marginBottom: '0.45rem', fontSize: '0.85rem' }}><input type="checkbox" checked={formData.collectionAccessRestrictions.includes(option)} onChange={() => toggleFormArrayValue('collectionAccessRestrictions', option)} /> {option}</label>)}
 </div>
 <div>
 <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.85rem', color: '#111827' }}>Delivery Access</h4>
 {ACCESS_OPTIONS.map((option) => <label key={option} style={{ display: 'block', marginBottom: '0.45rem', fontSize: '0.85rem' }}><input type="checkbox" checked={formData.deliveryAccessRestrictions.includes(option)} onChange={() => toggleFormArrayValue('deliveryAccessRestrictions', option)} /> {option}</label>)}
 </div>
 <div>{SPECIAL_OPTIONS.map((option) => <label key={option} style={{ display: 'block', marginBottom: '0.45rem', fontSize: '0.85rem' }}><input type="checkbox" checked={formData.specialRequirements.includes(option)} onChange={() => toggleFormArrayValue('specialRequirements', option)} /> {option}</label>)}</div>
 <div>
 {DOCUMENT_OPTIONS.map((option) => <label key={option} style={{ display: 'block', marginBottom: '0.45rem', fontSize: '0.85rem' }}><input type="checkbox" checked={formData.documentChecklist.includes(option)} onChange={() => toggleFormArrayValue('documentChecklist', option)} /> {option}</label>)}
 <input
 type="file"
 multiple
 onChange={(e) => setDocumentFiles(Array.from(e.target.files ?? []))}
 style={{ marginTop: '0.75rem', display: 'block', width: '100%', fontSize: '0.82rem' }}
 />
 {documentFiles.length > 0 && (
 <div style={{ marginTop: '0.45rem', fontSize: '0.78rem', color: '#64748b' }}>
 {documentFiles.length} file{documentFiles.length === 1 ? '' : 's'} selected
 </div>
 )}
 </div>
 </div>
 </div>

 {/* Marketplace and Notes */}
 <div className={jobFormStep === 5 ? 'admin-job-section active' : 'admin-job-section'} style={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '1rem', marginBottom: '1rem' }}>
 <h3 style={{ fontSize: '1.1rem', fontWeight: '600', color: '#1f2937', marginBottom: '1rem' }}>Pricing, Visibility & Notes</h3>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
 <select value={formData.exchangeVisibility} onChange={(e) => setFormData({ ...formData, exchangeVisibility: e.target.value })} style={{ padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px', backgroundColor: 'white' }}>
 <option value="private">Private / Internal</option>
 <option value="exchange">Post to Load Board</option>
 </select>
 <input type="number" min="0" value={formData.budgetAmount} onChange={(e) => setFormData({ ...formData, budgetAmount: e.target.value })} style={{ padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px' }} placeholder="Proposed price (GBP) — optional" />
 <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', color: '#374151' }}><input type="checkbox" checked={formData.isFixedPrice} onChange={(e) => setFormData({ ...formData, isFixedPrice: e.target.checked })} /> Propose a price to drivers</label>
 </div>
 <textarea value={formData.cargoNotes} onChange={(e) => setFormData({ ...formData, cargoNotes: e.target.value })} rows={3} style={{ width: '100%', padding: '0.75rem', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '0.95rem', resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }} placeholder="Operational notes, fragile items, booking details, access notes." />
 </div>
 </div>

 {/* Fixed Action Bar */}
 <div className="carrier-job-create-actions" style={{
 position: 'fixed',
 left: 0,
 right: 0,
 bottom: 0,
 padding: '0.85rem 1.5rem',
 borderTop: '1px solid #e5e7eb',
 display: 'flex',
 justifyContent: 'flex-end',
 alignItems: 'center',
 gap: '1rem',
 backgroundColor: 'rgba(255,255,255,0.96)',
 boxShadow: '0 -8px 20px rgba(15, 23, 42, 0.08)',
 zIndex: 1001,
 }}>
 {modalError && (
 <div style={{
 backgroundColor: '#fef2f2',
 border: '1px solid #fca5a5',
 borderRadius: '8px',
 padding: '0.75rem 1rem',
 color: '#991b1b',
 fontSize: '0.85rem',
 lineHeight: '1.4',
 marginRight: 'auto',
 maxWidth: '45vw',
 }}>
 {modalError}
 </div>
 )}
 <button
 onClick={closeModal}
 style={{
 padding: '0.75rem 1.5rem',
 backgroundColor: 'white',
 color: '#374151',
 border: '1px solid #d1d5db',
 borderRadius: '8px',
 fontSize: '0.95rem',
 fontWeight: '600',
 cursor: 'pointer',
 transition: 'background-color 0.2s'
 }}
 onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f3f4f6'}
 onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}
 >
 Cancel
 </button>
 <button
 onClick={() => void handleCreateJob('draft')}
 disabled={isSubmitting}
 style={{
 padding: '0.75rem 1.5rem',
 backgroundColor: isSubmitting ? '#9ca3af' : '#f59e0b',
 color: '#111827',
 border: 'none',
 borderRadius: '8px',
 fontSize: '0.95rem',
 fontWeight: '700',
 cursor: isSubmitting ? 'not-allowed' : 'pointer',
 transition: 'background-color 0.2s'
 }}
 >
 {isSubmitting ? 'Saving...' : 'Save Draft'}
 </button>
 <button
 onClick={() => void handleCreateJob(JOB_STATUS.POSTED)}
 disabled={isSubmitting}
 style={{
 padding: '0.75rem 1.5rem',
 backgroundColor: isSubmitting ? '#6b7280' : '#1F7A3D',
 color: 'white',
 border: 'none',
 borderRadius: '8px',
 fontSize: '0.95rem',
 fontWeight: '600',
 cursor: isSubmitting ? 'not-allowed' : 'pointer',
 transition: 'background-color 0.2s'
 }}
 onMouseEnter={(e) => { if (!isSubmitting) e.currentTarget.style.backgroundColor = '#166534'; }}
 onMouseLeave={(e) => { if (!isSubmitting) e.currentTarget.style.backgroundColor = '#1F7A3D'; }}
 >
 {isSubmitting ? 'Saving...' : 'Create Job'}
 </button>
 </div>
 </div>
 </div>
 )}

 {/* Direct Carrier Invitation Modal */}
 {directInviteJob && (
 <div className="carrier-job-invite-backdrop" style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
 <div className="carrier-job-invite-modal" style={{ backgroundColor: 'white', borderRadius: '12px', width: '90%', maxWidth: '460px', padding: '1.5rem' }}>
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
 <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#1f2937' }}>Invite Carrier Directly</h2>
 <button onClick={() => setDirectInviteJob(null)} style={{ background: 'none', border: 'none', fontSize: '1.4rem', cursor: 'pointer', color: '#6b7280' }}>x</button>
 </div>

 <div style={{ backgroundColor: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: '8px', padding: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', color: '#4c1d95' }}>
 <div style={{ fontWeight: 700 }}>
 {directInviteJob.pickup.location || '-'} to {directInviteJob.delivery.location || '-'}
 </div>
 <div style={{ marginTop: '0.2rem', fontSize: '0.78rem', color: '#6d28d9' }}>
 Job #{directInviteJob.jobRef} {directInviteJob.status}
 </div>
 </div>

 <div style={{ marginBottom: '1rem' }}>
 <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: '0.4rem' }}>
 Select Carrier Company *
 </label>
 <select
 value={directInviteCarrierId}
 onChange={(e) => setDirectInviteCarrierId(e.target.value)}
 style={{ width: '100%', padding: '0.65rem 0.75rem', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '0.9rem' }}
 >
 <option value="">Choose a carrier </option>
 {carrierCompanies.map((c) => (
 <option key={c.id} value={c.id}>{c.name}</option>
 ))}
 </select>
 {carrierCompanies.length === 0 && (
 <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '0.3rem' }}>
 No other active companies found.
 </div>
 )}
 </div>

 {directInviteError && (
 <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '6px', padding: '0.6rem', fontSize: '0.83rem', marginBottom: '0.75rem' }}>
 {directInviteError}
 </div>
 )}

 <div style={{ fontSize: '0.78rem', color: '#6b7280', marginBottom: '1rem' }}>
 The selected carrier will see this load marked as a direct invitation. The load will not appear on the open exchange.
 </div>

 <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end' }}>
 <button
 onClick={() => setDirectInviteJob(null)}
 style={{ padding: '0.55rem 1rem', border: '1px solid #d1d5db', borderRadius: '6px', background: '#fff', cursor: 'pointer', fontWeight: 600, color: '#374151', fontSize: '0.85rem' }}
 >
 Cancel
 </button>
 <button
 onClick={() => void sendDirectInvite()}
 disabled={!directInviteCarrierId || directInviteSending}
 style={{ padding: '0.55rem 1.25rem', border: 'none', borderRadius: '6px', background: !directInviteCarrierId || directInviteSending ? '#9ca3af' : '#7c3aed', color: '#fff', cursor: !directInviteCarrierId || directInviteSending ? 'not-allowed' : 'pointer', fontWeight: 700, fontSize: '0.85rem' }}
 >
 {directInviteSending ? 'Sending ' : 'Send Invitation'}
 </button>
 </div>
 </div>
 </div>
 )}
 </ProtectedRoute>
 );
}

export default function JobsPage() {
  return (
    <Suspense>
      <JobsPageInner />
    </Suspense>
  );
}
