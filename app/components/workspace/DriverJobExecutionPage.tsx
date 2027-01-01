'use client';

import { createDriverPodEvidence } from './hercules/original/adapters/driver-pod-evidence';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import type { DbJob } from '../../../lib/types/database';
import { getLoadDetailSections } from '../../../lib/loadPostingDetails';
import { canonicalExecutionStatus, nextDriverExecutionStatus } from '../../../lib/jobs/jobLifecyclePresentation';
import { hasCompletePodEvidence, hasStoredSignature } from '../../../lib/jobs/podCompletion';
import { isAreaOnlyStop, navigationDestination, navigationUrl } from '../../../lib/jobs/driverNavigationLinks';
import { driverBookingScreen } from '../../../lib/jobs/driverBookingScreens';
import { VEHICLE_TYPE_LABELS } from '../../../lib/vehicleTypes';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import OwnerDriverPodFiles from '../../driver/_components/OwnerDriverPodFiles';
import OwnerJobDocuments from '../../driver/_components/OwnerJobDocuments';
import type { WebStopFinalization } from '../../../lib/jobs/webStopFinalization';
import OwnerStopSignatureForm from '../../driver/_components/OwnerStopSignatureForm';
import FleetBookingStops, { FleetStopFacts, type BookingStopPresentation } from '../../driver/_components/FleetBookingStops';
import { ownerJobAddress, ownerJobArea } from '../../driver/_components/job-address';
import { Tabs, TabsList, TabsTrigger, TabsContent } from './hercules/original/components/ui/tabs';
import './hercules/original/hercules-source-scoped.css';
import OriginalPageContainer from './hercules/original/components/page-container';
import OriginalPageHeader from './hercules/original/components/page-header';
import OriginalPanel from './hercules/original/components/panel';
type OwnerJobTab = 'overview' | 'booking' | 'route' | 'pod' | 'documents' | 'finance' | 'history';
import JobLiveTrackingPanel from '../tracking/JobLiveTrackingPanel';
import { supabase } from '../../../lib/supabaseClient';
import { useAuth } from '../AuthContext';
import { useDriverLocationPublisher } from '../../hooks/useDriverLocationPublisher';
import { ActionButton, AlertBanner, DataTable, EmptyState, PageFrame, StatusBadge } from './WorkspaceUI';
import WorkspaceJobReplay from './WorkspaceJobReplay';
import BookingDetailsStep from '../../driver-pwa-fresh/bookings/[id]/workflow/BookingDetailsStep';
import OnMyWayToPickupStep from '../../driver-pwa-fresh/bookings/[id]/workflow/OnMyWayToPickupStep';
import OnSitePickupStep from '../../driver-pwa-fresh/bookings/[id]/workflow/OnSitePickupStep';
import LoadedCollectedStep from '../../driver-pwa-fresh/bookings/[id]/workflow/LoadedCollectedStep';
import InTransitDeliveryStep from '../../driver-pwa-fresh/bookings/[id]/workflow/InTransitDeliveryStep';
import OnSiteDeliveryStep from '../../driver-pwa-fresh/bookings/[id]/workflow/OnSiteDeliveryStep';
import ProofOfDeliveryStep from '../../driver-pwa-fresh/bookings/[id]/workflow/ProofOfDeliveryStep';
import PodRecordedStep from '../../driver-pwa-fresh/bookings/[id]/workflow/PodRecordedStep';
import InvoiceDraftStep from '../../driver-pwa-fresh/bookings/[id]/workflow/InvoiceDraftStep';
import InvoiceIssuedStep from '../../driver-pwa-fresh/bookings/[id]/workflow/InvoiceIssuedStep';
import InvoicePaymentTrackingStep from '../../driver-pwa-fresh/bookings/[id]/workflow/InvoicePaymentTrackingStep';
import { bookingAreaLabel } from '../../driver-pwa-fresh/bookings/[id]/workflow/workflowPresentation';

const BookingRouteMap = dynamic(() => import('../../driver-pwa-fresh/BookingRouteMap'), { ssr: false });

const statusLabel: Record<string, string> = {
  awarded: 'Awarded', allocated: 'Allocated', accepted: 'Accepted', on_my_way: 'On my way to pickup',
  on_site_pickup: 'On site (pickup)', loaded: 'Loaded', in_transit: 'On my way to delivery',
  on_site_delivery: 'On site (delivery)', delivered: 'Delivered', completed: 'Completed', cancelled: 'Cancelled',
};

const nextActionLabel: Record<string, string> = {
  accepted: 'Accept Job',
  on_my_way: 'On my Way to Pickup',
  on_site_pickup: 'On Site (Pickup)',
  loaded: 'Confirm Loaded',
  in_transit: 'On my Way to Delivery',
  on_site_delivery: 'On Site (Delivery)',
  delivered: 'Confirm Delivered',
  completed: 'Complete Job',
};

type DeliveryRouteMetrics = {
  distanceMiles: number;
  durationMinutes: number;
  recordedAt: string | null;
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  geometry?: Array<{lat:number;lng:number}> | null;
};

type JobSheet = {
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
    source: 'job' | 'none';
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
  pod: {
    generated: boolean | null;
    generatedAt: string | null;
    photoCount: number;
    photoPaths: string[];
    photoUrls: string[];
    signatureData: string | null;
    receiverName: string | null;
    signatureRecorded: boolean;
    deliveredOn: string | null;
    leftAt: string | null;
    itemCount: number | null;
    deliveryStatus: string | null;
    notes: string | null;
  };
  publicQuoteNotes: string | null;
  executionInstructions: string | null;
  driverNotes: string | null;
  documentChecklist: string[];
  timeline: Array<{ id: string | null; eventType: string; message: string | null; meta: unknown; createdAt: string | null }>;
  documents: Array<{ id: string | null; type: string; fileName: string | null; filePath: string | null; createdAt: string | null }>;
  invoices: Array<{
    id: string | null; number: string | null; status: string | null; paymentStatus: string | null;
    amount: number | null; netAmount: number | null; vatRate: number | null; vatAmount: number | null; currency: string;
    dueDate: string | null; invoiceDate: string | null; paymentTerms: string | null;
    clientName: string | null; clientEmail: string | null; clientAddress: string | null;
    serviceDescription: string | null; jobRef: string | null; issuerName: string | null; issuerXdId: string | null; customerXdId: string | null;
    submittedAt: string | null; approvedAt: string | null; paidAt: string | null;
    deliveryState: string | null; deliveryProvider: string | null; deliveryMessageId: string | null;
    deliveryRecipientEmail: string | null; deliveryAttemptedAt: string | null; deliveryError: string | null;
    createdAt: string | null; updatedAt: string | null;
  }>;
  partial: boolean;
  unavailable: {
    bodyType: string;
    extras: string;
    bookingFooter: string;
  };
};

const formatDateTime = (value: string | null | undefined) => {
  if (!value) return 'Not supplied';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not supplied' : date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
};

const money = (amount: number | null | undefined, currency = 'GBP') => amount == null
  ? 'Not supplied'
  : new Intl.NumberFormat('en-GB', { style: 'currency', currency, minimumFractionDigits: 2 }).format(amount);

const formatDateOnly = (value: string | null | undefined) => {
  if (!value) return null;
  const date=new Date(value.length===10?`${value}T00:00:00.000Z`:value);
  return Number.isNaN(date.getTime())?null:date.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'});
};

const mapsUrl = (address: string, postcode?: string | null) => navigationUrl(address,postcode,'navigate') ?? 'https://www.google.com/maps';

const wazeUrl = (address: string, postcode?: string | null) => 'https://www.waze.com/ul?q='+encodeURIComponent(navigationDestination(address,postcode))+'&navigate=yes';

const routeMapUrl = (job: DbJob) => {
  const params = new URLSearchParams({ api: '1' });
  if (job.pickup_postcode || job.pickup_location) params.set('origin', job.pickup_postcode || job.pickup_location || '');
  if (job.delivery_postcode || job.delivery_location) params.set('destination', job.delivery_postcode || job.delivery_location || '');
  return `https://www.google.com/maps/dir/?${params.toString()}`;
};

const vehicleName = (value: string | null | undefined) => value
  ? (VEHICLE_TYPE_LABELS[value] ?? value.replace(/_/g, ' '))
  : 'Not supplied';

const requiresHardCopyPod = (value: string | null | undefined) => {
  const normalized = value?.trim().toLowerCase() ?? '';
  if (!normalized) return false;
  if (['no', 'none', 'false', '0', 'n/a'].includes(normalized)) return false;
  if (normalized.includes('not required') || normalized.includes('not supplied') || normalized.includes('no additional') || normalized.includes('no hard-copy') || normalized.includes('no hard copy')) return false;
  return true;
};

export default function DriverJobExecutionPage({ jobId, mobilePwa = false, podOnly = false }: { jobId: string; mobilePwa?: boolean; podOnly?: boolean }) {
  const router = useRouter();
  const { user } = useAuth();
  const ownerWeb = !mobilePwa && resolveWorkspaceRole(user) === 'owner_driver';
  const [ownerTab, setOwnerTab] = useState<OwnerJobTab>('overview');
  const driverId = user?.driverId?.trim() ?? '';
  const companyId = user?.companyId ?? '';
  const canGenerateInvoices = user?.membershipRole === 'owner' || user?.membershipRole === 'admin';
  const [job, setJob] = useState<DbJob | null>(null);
  const [sheet, setSheet] = useState<JobSheet | null>(null);
  const [multiStops, setMultiStops] = useState<BookingStopPresentation[]>([]);
  const [multiStopsReady, setMultiStopsReady] = useState(false);
  const [webStopFinalization, setWebStopFinalization] = useState<WebStopFinalization | null>(null);
  const [stopPhotoPaths, setStopPhotoPaths] = useState<Record<string, string[]>>({});
  const [stopEvidenceError,setStopEvidenceError]=useState('');
  const [stopEvidenceVerified,setStopEvidenceVerified]=useState<string|null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [deliveryRoute, setDeliveryRoute] = useState<DeliveryRouteMetrics | null>(null);
  const [deliveryRouteLoading, setDeliveryRouteLoading] = useState(false);
  const [notes, setNotes] = useState('');
  const [collectionPhotos, setCollectionPhotos] = useState<string[]>([]);
  const [collectionDocuments, setCollectionDocuments] = useState<string[]>([]);
  const [collectionDocumentsLoaded, setCollectionDocumentsLoaded] = useState(false);
  const [collectionDocumentsRecoveryFailed, setCollectionDocumentsRecoveryFailed] = useState(false);
  const [collectedItemCount, setCollectedItemCount] = useState('');
  const [collectionCondition, setCollectionCondition] = useState('Good');
  const [collectionDiscrepancy, setCollectionDiscrepancy] = useState('');
  const [deliveryPhotos, setDeliveryPhotos] = useState<string[]>([]);
  const [deliveryPhotoUrls, setDeliveryPhotoUrls] = useState<string[]>([]);
  const [pendingPodPhotos, setPendingPodPhotos] = useState<string[]>([]);
  const [pendingPodDocuments, setPendingPodDocuments] = useState<string[]>([]);
  const [recipientName, setRecipientName] = useState('');
  const [hardCopyAcknowledged, setHardCopyAcknowledged] = useState(false);
  const [podDeliveryStatus, setPodDeliveryStatus] = useState('Completed Delivery');
  const [podLeftAt, setPodLeftAt] = useState('');
  const [podItemCount, setPodItemCount] = useState('1');
  const [podWeight, setPodWeight] = useState('');
  const mobilePodOpen = podOnly;
  const [podDeliveredOn, setPodDeliveredOn] = useState('');
  const [podDraftLoaded, setPodDraftLoaded] = useState(false);
  const [podDraftSaving, setPodDraftSaving] = useState(false);
  const [podDraftError, setPodDraftError] = useState('');
  const [savedSignatureData, setSavedSignatureData] = useState('');
  const podDraftSaveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const podDraftSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ownerHydratedSnapshot = useRef<string | null>(null);
  const [showPodDetails, setShowPodDetails] = useState(false);
  const [podPhotoUrls, setPodPhotoUrls] = useState<string[]>([]);
  const [signing, setSigning] = useState(false);
  const signatureRef = useRef<HTMLCanvasElement>(null);
  const collectionCameraInput = useRef<HTMLInputElement>(null);
  const collectionGalleryInput = useRef<HTMLInputElement>(null);
  const deliveryInput = useRef<HTMLInputElement>(null);
   const deliveryGalleryInput = useRef<HTMLInputElement>(null);

  useDriverLocationPublisher(job?.current_status ?? job?.status, mobilePwa && !podOnly, job?.id ?? jobId);
  const liveExecutionStatus=job ? canonicalExecutionStatus(job.current_status ?? job.status) : null;

  const authHeader = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ? `Bearer ${data.session.access_token}` : null;
  }, []);

  const loadJob = useCallback(async () => {
    if (!jobId || !driverId) {
      setError(!jobId ? 'Booking reference is missing.' : 'Driver account is not ready. Refresh your session or sign in again.');
      setJob(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setMultiStopsReady(false);
    setPodDraftLoaded(false);
    if (ownerWeb) { setWebStopFinalization(null); setMultiStops([]); setSheet(null); setShowPodDetails(false); ownerHydratedSnapshot.current=null; }
    setError('');
    const jobRequest = supabase.from('jobs').select('*').eq('id', jobId).eq('assigned_driver_id', driverId);
    const { data, error: loadError } = await (ownerWeb ? jobRequest.abortSignal(AbortSignal.timeout(15000)) : jobRequest).maybeSingle();
    if (loadError || !data) {
      setError(loadError?.message ?? 'This job is not assigned to your driver account.');
      setJob(null);
      setSheet(null);
      setLoading(false);
      return;
    }

    const row = data as DbJob & { no_of_items?: number | null };
    setJob(row);
    setNotes(row.driver_notes ?? '');
    const pickupPhotos = Array.isArray(row.pickup_photos)
      ? row.pickup_photos.filter((value): value is string => typeof value === 'string' && value.length > 0)
      : row.collection_photo_url
        ? [row.collection_photo_url]
        : [];
    setCollectionPhotos([...new Set(pickupPhotos)].slice(0, 10));
    if (row.no_of_items != null) setCollectedItemCount(String(row.no_of_items));
    if (row.collection_handover?.itemCount != null) setPodItemCount(String(row.collection_handover.itemCount));
    if (row.collection_handover?.weightKg != null) setPodWeight(String(row.collection_handover.weightKg));
    setDeliveryPhotos(Array.isArray(row.delivery_photos) ? row.delivery_photos : []);
    setPendingPodPhotos(Array.isArray(row.delivery_photos) ? row.delivery_photos.filter((v): v is string => typeof v === 'string') : []);
    setPendingPodDocuments(Array.isArray(row.pod_photos) ? row.pod_photos.filter((v): v is string => typeof v === 'string') : []);
    setRecipientName(row.client_signature_name ?? '');
    // Preserve the current hard-copy acknowledgement during evidence refresh.

    const auth = await authHeader();
    if (auth) {
      try {
        const response = await fetch(`/api/driver/jobs/${encodeURIComponent(jobId)}/sheet`, { headers: { Authorization: auth }, cache: 'no-store', ...(ownerWeb ? {signal:AbortSignal.timeout(12000)} : {}) });
        const payload = await response.json().catch(() => ({})) as { sheet?: JobSheet; error?: string };
        if (response.ok) {
          const nextSheet = payload.sheet ?? null;
          setSheet(nextSheet);
          if (nextSheet?.pod) {
            setPodDeliveryStatus(nextSheet.pod.deliveryStatus ?? 'Completed Delivery');
            setPodLeftAt(nextSheet.pod.leftAt ?? '');
            if (nextSheet.pod.itemCount != null) setPodItemCount(String(nextSheet.pod.itemCount));
            if (nextSheet.pod.deliveredOn) {
              setPodDeliveredOn(nextSheet.pod.deliveredOn);
            } else {
              const deliveredEvent=nextSheet.timeline.find(entry=>entry.eventType==='delivered'&&entry.createdAt);
              if(deliveredEvent?.createdAt){
                const deliveredDate=new Date(deliveredEvent.createdAt);
                if(!Number.isNaN(deliveredDate.getTime()))setPodDeliveredOn(deliveredDate.toISOString().slice(0,10));
              }
            }
          }
        }
      } catch {
        // Execution remains usable if enrichment is temporarily unavailable.
      }
    }
    if (auth) {
      try {
        const stopResponse = await fetch('/api/driver/web/jobs/' + encodeURIComponent(jobId), { headers: { Authorization: auth }, cache: 'no-store', ...(ownerWeb ? {signal:AbortSignal.timeout(12000)} : {}) });
        const stopPayload = await stopResponse.json().catch(() => ({})) as { job?: { stops?: Array<Partial<BookingStopPresentation>> }; multiDropPartial?:boolean; stopFinalization?:WebStopFinalization };
        if (!stopResponse.ok || stopPayload.multiDropPartial) throw new Error('Stops unavailable');
        setMultiStops((stopPayload.job?.stops ?? []).filter((stop): stop is BookingStopPresentation => Boolean(stop.id && typeof stop.sequence === 'number' && stop.type && stop.address && stop.status)).sort((a,b)=>a.sequence-b.sequence));
        if (ownerWeb) setWebStopFinalization(stopPayload.stopFinalization??null);
        setMultiStopsReady(true);
      } catch { setMultiStopsReady(false); }
    }
    setLoading(false);
  }, [authHeader, driverId, jobId, ownerWeb]);

  useEffect(() => { void loadJob(); }, [loadJob]);
  useEffect(() => {
    if(!mobilePwa || podOnly || liveExecutionStatus!=='in_transit'){
      setDeliveryRoute(null);
      setDeliveryRouteLoading(false);
      return;
    }
    let cancelled=false;
    let timer:ReturnType<typeof setInterval>|null=null;
    const refresh=async()=>{
      setDeliveryRouteLoading(true);
      try{
        const auth=await authHeader();
        if(!auth)throw new Error('Session unavailable.');
        const response=await fetch('/api/driver/web/jobs/'+encodeURIComponent(jobId)+'/delivery-route',{
          headers:{Authorization:auth},
          cache:'no-store',
        });
        const payload=await response.json().catch(()=>({})) as {route?:DeliveryRouteMetrics|null};
        if(cancelled)return;
        setDeliveryRoute(response.ok ? (payload.route??null) : null);
      }catch{
        if(!cancelled)setDeliveryRoute(null);
      }finally{
        if(!cancelled)setDeliveryRouteLoading(false);
      }
    };
    void refresh();
    timer=setInterval(()=>{void refresh();},60_000);
    return ()=>{cancelled=true;if(timer)clearInterval(timer);};
  }, [authHeader, jobId, liveExecutionStatus, mobilePwa, podOnly]);
  useEffect(() => {
    if(!mobilePwa || !job?.id || deliveryPhotos.length===0){
      setDeliveryPhotoUrls([]);
      return;
    }
    let cancelled=false;
    void (async()=>{
      const auth=await authHeader();
      if(!auth){if(!cancelled)setDeliveryPhotoUrls([]);return;}
      const urls=await Promise.all(deliveryPhotos.slice(0,10).map(async path=>{
        try{
          const response=await fetch('/api/pod/signed-url?jobId='+encodeURIComponent(job.id)+'&path='+encodeURIComponent(path),{
            headers:{Authorization:auth},cache:'no-store',
          });
          const payload=await response.json().catch(()=>({})) as {signedUrl?:string};
          return response.ok&&payload.signedUrl?payload.signedUrl:'';
        }catch{return '';}
      }));
      if(!cancelled)setDeliveryPhotoUrls(urls);
    })();
    return()=>{cancelled=true;};
  },[authHeader,deliveryPhotos,job?.id,mobilePwa]);

  useEffect(() => {
    if (!jobId || !driverId) return;
    let cancelled = false;
    setCollectionDocumentsLoaded(false);
    setCollectionDocumentsRecoveryFailed(false);
    void (async () => {
      try {
        const auth = await authHeader();
        if (!auth) throw new Error('Driver session unavailable.');
        const response = await fetch(`/api/driver/web/jobs/${encodeURIComponent(jobId)}/evidence`, {
          headers: { Authorization: auth }, cache: 'no-store',
        });
        if (!response.ok) throw new Error('Collection documents could not be recovered.');
        const payload = await response.json() as { paths?: string[] };
        if (!cancelled) setCollectionDocuments((current) => [...new Set([...(Array.isArray(payload.paths) ? payload.paths : []), ...current])].slice(0, 10));
      } catch {
        // A temporary recovery failure must not erase documents already uploaded in this session.
        if (!cancelled) {
          setCollectionDocumentsRecoveryFailed(true);
          setError('Collection documents could not be recovered. Check your connection before confirming collection.');
        }
      } finally {
        if (!cancelled) setCollectionDocumentsLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [authHeader, driverId, jobId]);
  const podJobId = job?.id ?? '';
  const podAlreadyComplete = job ? hasCompletePodEvidence(job) : false;
  const podDraftStatus = job ? canonicalExecutionStatus(job.current_status ?? job.status) : null;
  const podDraftActive = podOnly || Boolean(podDraftStatus && ['on_site_delivery','delivered','completed'].includes(podDraftStatus));

  // Restore the server-owned POD draft only after the job and its sheet are loaded.
  useEffect(() => {
    if (!podDraftActive || loading || !podJobId || podAlreadyComplete) return;
    let cancelled = false;
    void (async () => {
      try {
        await podDraftSaveQueue.current.catch(() => undefined);
        if (cancelled) return;
        const auth = await authHeader();
        if (!auth) throw new Error('Your session is not available.');
        const response = await fetch('/api/driver/web/jobs/' + encodeURIComponent(podJobId) + '/pod-draft', {
          headers: { Authorization: auth }, cache: 'no-store',
        });
        const payload = await response.json() as { draft?: Record<string, unknown>; error?: string };
        if (!response.ok) throw new Error(payload.error || 'POD draft could not be loaded.');
        if (cancelled) return;
        const draft = payload.draft;
        setPodDraftError("");
        if (draft) {
          const field = (key: string) => typeof draft[key] === 'string' ? draft[key] as string : null;
          setRecipientName(field('recipientName') ?? '');
          setPodLeftAt(field('leftAt') ?? '');
          setPodDeliveryStatus(field('deliveryStatus') ?? 'Completed Delivery');
          setPodItemCount(field('itemCount') ?? '1');
          setPodWeight(field('weight') ?? '');
          setPodDeliveredOn(field('deliveredOn') ?? '');
          setNotes(field('notes') ?? '');
          setHardCopyAcknowledged(draft.hardCopyAcknowledged === true);
          const signature = field('signatureData') ?? '';
          setSavedSignatureData(signature);
          if (signature) {
            const img = new Image();
            img.onload = () => {
              if (cancelled) return;
              const canvas = signatureRef.current;
              const ctx = canvas?.getContext('2d');
              if (canvas && ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            };
            img.src = signature;
          }
        }
        setPodDraftLoaded(true);
      } catch (reason) {
        if (!cancelled) setPodDraftError(reason instanceof Error ? reason.message : 'POD draft unavailable.');
      }
    })();
    return () => { cancelled = true; };
  }, [podDraftActive, loading, podJobId, podAlreadyComplete, authHeader]);

  // Serialize debounced writes: an older draft must never overwrite a newer one.
  useEffect(() => {
    if (!podDraftActive || !podDraftLoaded || !podJobId || podAlreadyComplete || loading) return;
    const id = podJobId;
    const data = {
      recipientName, leftAt: podLeftAt, deliveryStatus: podDeliveryStatus,
      itemCount: podItemCount, weight: podWeight, deliveredOn: podDeliveredOn,
      notes, signatureData: savedSignatureData, hardCopyAcknowledged,
      photoUris: pendingPodPhotos, documentUris: pendingPodDocuments,
    };
    const serialized = JSON.stringify(data);
    if (ownerWeb) {
      if (ownerHydratedSnapshot.current === null) { ownerHydratedSnapshot.current = serialized; return; }
      if (ownerHydratedSnapshot.current === serialized) return;
    }
    const timer = setTimeout(() => {
      podDraftSaveTimer.current = null;
      podDraftSaveQueue.current = podDraftSaveQueue.current.catch(() => undefined).then(async () => {
        setPodDraftSaving(true);
        const auth = await authHeader();
        if (!auth) throw new Error('Sign in again to save the POD draft.');
        const response = await fetch('/api/driver/web/jobs/' + encodeURIComponent(id) + '/pod-draft', {
          method: 'PUT', headers: { Authorization: auth, 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        const body = await response.json().catch(() => ({})) as { error?: string; ok?: boolean };
        if (!response.ok || body.ok !== true) throw new Error(body.error || 'POD draft was not saved.');
        if (ownerWeb) ownerHydratedSnapshot.current=serialized;
        setPodDraftError('');
      }).catch(reason => {
        setPodDraftError(reason instanceof Error ? reason.message : 'POD draft was not saved.');
      }).finally(() => setPodDraftSaving(false));
    }, 700);
    podDraftSaveTimer.current = timer;
    return () => {
      clearTimeout(timer);
      if (podDraftSaveTimer.current === timer) podDraftSaveTimer.current = null;
    };
  }, [podDraftActive, podDraftLoaded, podJobId, podAlreadyComplete, authHeader, recipientName, podLeftAt,
      podDeliveryStatus, podItemCount, podWeight, podDeliveredOn, notes,
      savedSignatureData, hardCopyAcknowledged, pendingPodPhotos, pendingPodDocuments, ownerWeb, loading]);

  const savePodDraftNow = async () => {
    if (!podJobId || !podDraftLoaded || podAlreadyComplete) { setPodDraftError('POD draft is not ready. Retry after it loads.'); return false; }
    if (podDraftSaveTimer.current !== null) {
      clearTimeout(podDraftSaveTimer.current);
      podDraftSaveTimer.current = null;
    }
    setPodDraftSaving(true);
    setPodDraftError('');
    try {
      const snapshot = {
        recipientName, leftAt: podLeftAt, deliveryStatus: podDeliveryStatus,
        itemCount: podItemCount, weight: podWeight, deliveredOn: podDeliveredOn,
        notes, signatureData: signatureData() || savedSignatureData,
        hardCopyAcknowledged, photoUris: pendingPodPhotos, documentUris: pendingPodDocuments,
      };
      const save = podDraftSaveQueue.current.catch(() => undefined).then(async () => {
      const auth = await authHeader();
      if (!auth) throw new Error('Sign in again to save the POD draft.');
      const response = await fetch('/api/driver/web/jobs/' + encodeURIComponent(podJobId) + '/pod-draft', {
        method: 'PUT', headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string; ok?: boolean };
      if (!response.ok || payload.ok !== true) throw new Error(payload.error || 'POD draft could not be saved.');
      });
      podDraftSaveQueue.current = save;
      await save;
      if (ownerWeb) ownerHydratedSnapshot.current = JSON.stringify(snapshot);
      setMessage('POD draft saved to XDrive.');
      return true;
    } catch (reason) {
      setPodDraftError(reason instanceof Error ? reason.message : 'POD draft could not be saved.');
      return false;
    } finally {
      setPodDraftSaving(false);
    }
  };
  const returnFromPod = async () => {
    if (working || podDraftSaving) return;
    if (!podAlreadyComplete && !(await savePodDraftNow())) return;
    router.push('/driver/official-pwa-live?booking=' + encodeURIComponent(jobId));
  };
  const uploadCollectionEvidence = async (file: File) => {
    if (!['image/jpeg', 'image/png'].includes(file.type)) throw new Error('Collection photos must be JPEG or PNG images.');
    if (file.size > 10 * 1024 * 1024) throw new Error('Each collection photo must be 10 MB or smaller.');
    const auth = await authHeader();
    if (!auth) throw new Error('Your XDrive session is not available. Please sign in again.');
    const extension = file.type === 'image/png' ? 'png' : 'jpg';
    const objectName = `collection-${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const response = await fetch(`/api/driver/web/jobs/${encodeURIComponent(jobId)}/evidence`, {
      method: 'POST',
      headers: {
        Authorization: auth,
        'Content-Type': file.type,
        'x-xdrive-evidence-kind': 'collection',
        'x-xdrive-evidence-category': 'photos',
        'x-xdrive-evidence-name': objectName,
      },
      body: file,
    });
    const payload = await response.json().catch(() => ({})) as { storagePath?: string; error?: string };
    if (!response.ok || !payload.storagePath) throw new Error(payload.error || 'Collection photo upload failed.');
    return payload.storagePath;
  };
  const uploadCollectionDocument = async (file: File) => {
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) throw new Error('Collection documents must be PDF, JPEG or PNG files.');
    if (file.size > 10 * 1024 * 1024) throw new Error('Each collection document must be 10 MB or smaller.');
    const auth = await authHeader();
    if (!auth) throw new Error('Your XDrive session is not available. Please sign in again.');
    const extension = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg';
    const objectName = `collection-document-${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const response = await fetch(`/api/driver/web/jobs/${encodeURIComponent(jobId)}/evidence`, {
      method: 'POST',
      headers: {
        Authorization: auth,
        'Content-Type': file.type,
        'x-xdrive-evidence-kind': 'collection',
        'x-xdrive-evidence-category': 'documents',
        'x-xdrive-evidence-name': objectName,
      },
      body: file,
    });
    const payload = await response.json().catch(() => ({})) as { storagePath?: string; error?: string };
    if (!response.ok || !payload.storagePath) throw new Error(payload.error || 'Collection document upload failed.');
    return payload.storagePath;
  };

  const uploadPodEvidence = async (file: Blob, category: 'photos' | 'documents') => {
    const allowed = category === 'photos' ? ['image/jpeg', 'image/png'] : ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowed.includes(file.type)) throw new Error('Use JPEG or PNG photos, or PDF documents.');
    if (file.size > 10 * 1024 * 1024) throw new Error('Maximum file size is 10 MB.');
    const auth = await authHeader();
    if (!auth) throw new Error('Session expired. Sign in again.');
    const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg';
    const response = await fetch('/api/driver/web/jobs/' + encodeURIComponent(jobId) + '/evidence', {
      method: 'POST',
      headers: {Authorization: auth, 'Content-Type': file.type, 'x-xdrive-evidence-kind': 'delivery',
        'x-xdrive-evidence-category': category, 'x-xdrive-evidence-name': 'pod-' + Date.now() + '-' + crypto.randomUUID() + '.' + ext},
      body: file,
    });
    const payload = await response.json().catch(() => ({})) as {storagePath?: string; error?: string};
    if (!response.ok || !payload.storagePath) throw new Error(payload.error || 'Upload failed.');
    return payload.storagePath;
  };

  const verifySavedEvidence = async (paths: string[], column: 'delivery_photos' | 'pod_photos') => {
    const {data, error} = await supabase.from('jobs').select(column).eq('id', jobId).eq('assigned_driver_id', driverId).single();
    if (error || !data) throw new Error('Upload finished, but saving to the booking could not be verified. Refresh and retry.');
    const saved = (data as unknown as Record<string, unknown>)[column];
    if (!Array.isArray(saved) || paths.some(path => !saved.includes(path))) {
      throw new Error('Files were uploaded but not linked to this booking. Please retry.');
    }
  };
  const selectPodDocuments = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    if (files.length + pendingPodDocuments.length > 10) {setError('A maximum of 10 POD documents can be attached.'); return;}
    setWorking(true); setError(''); setMessage('');
    try {
      const savedPaths: string[] = [];
      for (const file of files) savedPaths.push(await uploadPodEvidence(file, 'documents'));
      await verifySavedEvidence(savedPaths, 'pod_photos');
      setPendingPodDocuments(current => [...new Set([...current, ...savedPaths])].slice(0, 10));
      await loadJob();
      setMessage(files.length + ' POD document(s) verified and saved.');
    } catch (reason) {setError(reason instanceof Error ? reason.message : 'Document upload failed.');}
    finally {setWorking(false);}
  };
  const selectCollectionPhotos = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    const remaining = Math.max(0, 10 - collectionPhotos.length);
    if (remaining === 0) { setError('A maximum of 10 collection photos can be attached.'); return; }
    if (files.length > remaining) { setError(`You can add up to ${remaining} more collection photo${remaining === 1 ? '' : 's'}.`); return; }
    setWorking(true); setError(''); setMessage('');
    try {
      const uploaded: string[] = [];
      for (const file of files) uploaded.push(await uploadCollectionEvidence(file));
      setCollectionPhotos((current) => [...new Set([...current, ...uploaded])].slice(0, 10));
      setMessage(`${uploaded.length} collection photo${uploaded.length === 1 ? '' : 's'} added.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Collection photo upload failed.');
      await loadJob();
    } finally { setWorking(false); }
  };
  const selectCollectionDocuments = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    const remaining = Math.max(0, 10 - collectionDocuments.length);
    if (remaining === 0) { setError('A maximum of 10 collection documents can be attached.'); return; }
    if (files.length > remaining) { setError(`You can add up to ${remaining} more collection document${remaining === 1 ? '' : 's'}.`); return; }
    setWorking(true); setError(''); setMessage('');
    try {
      const uploaded: string[] = [];
      for (const file of files) uploaded.push(await uploadCollectionDocument(file));
      setCollectionDocuments((current) => [...new Set([...current, ...uploaded])].slice(0, 10));
      setMessage(`${uploaded.length} collection document${uploaded.length === 1 ? '' : 's'} added.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Collection document upload failed.');
    } finally { setWorking(false); }
  };
  const selectDeliveryPhotos = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    const remaining = Math.max(0, 10 - deliveryPhotos.length);
    if (remaining === 0) { setError('A maximum of 10 delivery photos can be attached to POD.'); return; }
    if (files.length > remaining) { setError(`You can add up to ${remaining} more POD photo${remaining === 1 ? '' : 's'}.`); return; }
    setWorking(true); setError(''); setMessage('');
    try {
      const paths: string[] = [];
      const photoStore = mobilePwa ? null : createDriverPodEvidence((file) => uploadPodEvidence(file, 'photos'));
      for (const file of files) {
        if (!photoStore) {
          paths.push(await uploadPodEvidence(file, 'photos'));
          continue;
        }
        const item = await photoStore.put('photo', file, new Date().toISOString());
        if (!item.persisted || !item.ref) throw new Error('Upload could not be verified.');
        paths.push(item.ref);
      }
      setDeliveryPhotos((current) => [...new Set([...current, ...paths])].slice(0, 10));
      setPendingPodPhotos((current) => [...new Set([...current, ...paths])].slice(0, 10));
      await verifySavedEvidence(paths, 'delivery_photos');
      await loadJob();
      setMessage(`${paths.length} POD photo${paths.length === 1 ? '' : 's'} verified and saved.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Delivery photo upload failed.'); }
    finally { setWorking(false); }
  };

  const pointer = (event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = signatureRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const source = 'touches' in event ? event.touches[0] : event;
    return { x: (source.clientX - rect.left) * (canvas.width / rect.width), y: (source.clientY - rect.top) * (canvas.height / rect.height) };
  };

  const startSignature = (event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const point = pointer(event);
    const context = signatureRef.current?.getContext('2d');
    if (!point || !context) return;
    setSigning(true); context.beginPath(); context.moveTo(point.x, point.y);
  };

  const drawSignature = (event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!signing) return;
    event.preventDefault();
    const point = pointer(event);
    const context = signatureRef.current?.getContext('2d');
    if (!point || !context) return;
    context.lineWidth = 2; context.lineCap = 'round'; context.strokeStyle = '#0b2f6b'; context.lineTo(point.x, point.y); context.stroke();
  };

  const clearSignature = () => {
    const canvas = signatureRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    if (ownerWeb) setSavedSignatureData('');
  };

  const signatureData = () => {
    const canvas = signatureRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return null;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    return pixels.some((value, index) => index % 4 !== 3 && value !== 0) ? canvas.toDataURL('image/png') : null;
  };

  const finishWebSignature = () => {
    setSigning(false);
    if (ownerWeb) setSavedSignatureData(signatureData() ?? '');
  };

  const completePod = async () => {
    if (!job || !driverId) return;
    const status = canonicalExecutionStatus(job.current_status ?? job.status);
    if (!['delivered', 'completed', 'invoiced'].includes(status)) {
      setError('Mark the job Delivered before completing POD.');
      return;
    }
    if (hasCompletePodEvidence(job)) {
      setMessage('POD is already complete. Invoice creation is now available.');
      return;
    }
    if (!deliveryPhotos.length) {
      setError('At least one delivery photo is required to complete POD.');
      return;
    }
    if (mobilePwa && !pendingPodDocuments.length) {
      setError('At least one delivery document or scanned image is required to complete POD.');
      return;
    }
    if (!recipientName.trim()) {
      setError('Recipient name is required to complete POD.');
      return;
    }
    if (mobilePwa && (!Number.isInteger(Number(podItemCount)) || Number(podItemCount) < 1)) { setError('Number of items must be at least 1.'); return; }
    const newSignature = signatureData();
    const storedSignature = job.delivery_signature_data;
    const existingDrawnSignature = hasStoredSignature(storedSignature);
    if (!newSignature && !savedSignatureData && !existingDrawnSignature) {
      setError('Recipient signature is required to complete POD.');
      return;
    }

    if (mobilePwa && !podLeftAt.trim()) { setError('Left At is required.'); return; }
    if (mobilePwa && podDeliveryStatus !== 'Completed Delivery') { setError('Resolve delivery exception before completed POD.'); return; }
    const hardCopyRequired = requiresHardCopyPod(sheet?.hardCopyPod ?? job.hard_copy_pod);
    if (hardCopyRequired && !hardCopyAcknowledged) {
      setError('Confirm the hard-copy POD requirement before completing POD.');
      return;
    }

    setWorking(true); setError(''); setMessage('');
    try {
      const auth = await authHeader();
      if (!auth) throw new Error('Your XDrive session is not available. Please sign in again.');
      const response = await fetch(`/api/driver/web/jobs/${encodeURIComponent(job.id)}/pod`, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientName: recipientName.trim(),
          signatureExceptionReason: '',
          signatureData: newSignature ?? savedSignatureData ?? '',
          photoUris: pendingPodPhotos,
          damagePhotoUris: [],
          documentUris: pendingPodDocuments,
          deliveryStatus: podDeliveryStatus,
          leftAt: podLeftAt.trim() || undefined,
          itemCount: podItemCount.trim() ? Number(podItemCount) : undefined,
          deliveredOn: podDeliveredOn || undefined,
          hardCopyAcknowledged: hardCopyRequired ? hardCopyAcknowledged : false,
          notes: [notes.trim(), podWeight.trim() ? 'Weight: '+podWeight.trim()+' kg' : ''].filter(Boolean).join(' | ') || undefined,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string; ok?: boolean; alreadySubmitted?: boolean };
      if (!response.ok || payload.ok !== true) throw new Error(payload.error || `POD submission was not confirmed by the server (HTTP ${response.status}).`);
      await loadJob();
      setMessage(payload.alreadySubmitted ? 'POD was already recorded. No duplicate was created.' : 'POD submitted and recorded. Invoice creation is now available.');
      clearSignature();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'POD could not be completed.');
    } finally {
      setWorking(false);
    }
  };

  const viewPodPdf = async () => {
    if (!job || !hasCompletePodEvidence(job)) return;
    const viewer=window.open('about:blank','_blank');
    if(viewer) viewer.opener=null;
    setWorking(true); setError('');
    try {
      const auth = await authHeader();
      if (!auth) throw new Error('Please sign in again.');
      const response = await fetch(`/api/workspace/jobs/${encodeURIComponent(job.id)}/pod/pdf`, {
        headers: { Authorization: auth }, cache: 'no-store',
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(payload.error || 'POD PDF could not be generated.');
      }
      const blob=await response.blob();
      const url=URL.createObjectURL(blob);
      if(viewer){
        viewer.location.href=url;
        window.setTimeout(()=>URL.revokeObjectURL(url),120000);
      }else{
        const link=document.createElement('a');
        link.href=url;
        link.download='Proof-of-Delivery.pdf';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(()=>URL.revokeObjectURL(url),30000);
      }
      setMessage('Proof of Delivery PDF opened.');
    } catch (reason) {
      viewer?.close();
      setError(reason instanceof Error ? reason.message : 'POD PDF could not be opened.');
    } finally { setWorking(false); }
  };

  const downloadPodPdf = async () => {
    if (!job || !hasCompletePodEvidence(job)) return;
    setWorking(true); setError('');
    try {
      const auth = await authHeader();
      if (!auth) throw new Error('Please sign in again.');
      const response = await fetch(`/api/workspace/jobs/${encodeURIComponent(job.id)}/pod/pdf`, {
        headers: { Authorization: auth }, cache: 'no-store',
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(payload.error || 'POD PDF could not be generated.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Proof-of-Delivery-${(sheet?.bookingReference??sheet?.reference??'booking').replace(/[^a-zA-Z0-9-]/g,'')}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setMessage('Your carrier-branded Proof of Delivery PDF is ready to open or share.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'POD PDF could not be downloaded.');
    } finally { setWorking(false); }
  };

  const openInvoicePreview = async (invoiceId:string) => {
    const viewer=window.open('about:blank','_blank');
    if(viewer)viewer.opener=null;
    setWorking(true);setError('');
    try{
      const auth=await authHeader();
      if(!auth)throw new Error('Please sign in again.');
      const response=await fetch(`/api/driver/finance/invoices/${encodeURIComponent(invoiceId)}/preview`,{headers:{Authorization:auth},cache:'no-store'});
      if(!response.ok){const payload=await response.json().catch(()=>({})) as {error?:string};throw new Error(payload.error||'Invoice preview could not be generated.');}
      const blob=await response.blob();
      const url=URL.createObjectURL(blob);
      if(viewer){viewer.location.href=url;window.setTimeout(()=>URL.revokeObjectURL(url),120000);}else{const link=document.createElement('a');link.href=url;link.download='invoice-preview.pdf';document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);}
      setMessage('Invoice preview opened.');
    }catch(reason){viewer?.close();setError(reason instanceof Error?reason.message:'Invoice preview could not be opened.');}
    finally{setWorking(false);}
  };

  const createInvoice = async (stayInWorkflow=false) => {
    if (!job || !canGenerateInvoices) return;
    if (!hasCompletePodEvidence(job)) {
      setError('Complete POD before creating an invoice. POD must be submitted and recorded.');
      return;
    }

    setWorking(true); setError(''); setMessage('');
    try {
      const auth = await authHeader();
      if (!auth) throw new Error('Your XDrive session is not available. Please sign in again.');
      const response = await fetch(`/api/driver/finance/jobs/${encodeURIComponent(job.id)}/generate-invoice`, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotency_key: crypto.randomUUID() }),
      });
      const payload = await response.json().catch(() => ({})) as { invoice?: { id?: string }; error?: string };
      if (!response.ok || !payload.invoice?.id) throw new Error(payload.error || 'Invoice could not be created.');
      setMessage('Draft invoice created. Review it before sending to the buyer.');
      if(stayInWorkflow) await loadJob(); else router.push(`/driver/finance/invoices/${payload.invoice.id}/edit`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Invoice could not be created.');
    } finally {
      setWorking(false);
    }
  };

  const moveStatus = async (nextStatus: string) => {
    if (!job || !driverId) return;
    setWorking(true); setError(''); setMessage('');
    if (nextStatus === 'completed' && !hasCompletePodEvidence(job)) {
      setError('Complete POD before completing this job.');
      setWorking(false);
      return;
    }
    const fields: Record<string, unknown> = {};
    if (nextStatus === 'loaded') {
      if (mobilePwa && (!collectionDocumentsLoaded || collectionDocumentsRecoveryFailed)) {
        setError('Collection documents have not been verified. Reopen this booking with a working connection before confirming Loaded.');
        setWorking(false);
        return;
      }
      if (mobilePwa && (!collectedItemCount.trim() || !Number.isInteger(Number(collectedItemCount)) || Number(collectedItemCount) < 0)) { setError('Enter the actual number of items collected before confirming Loaded.'); setWorking(false); return; }
      if (mobilePwa && collectionCondition !== 'Good' && !collectionDiscrepancy.trim()) { setError('Describe the collection issue before confirming Loaded.'); setWorking(false); return; }
      const auth = await authHeader();
      if (!auth) { setError('Your XDrive session is not available. Please sign in again.'); setWorking(false); return; }
      const handoverResponse = await fetch(`/api/driver/web/jobs/${encodeURIComponent(job.id)}/handover`, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoPaths: collectionPhotos, documentPaths: collectionDocuments, itemCount: collectedItemCount.trim() ? Number(collectedItemCount) : null, packaging: sheet?.cargo.palletType ?? undefined, weightKg: sheet?.cargo.weightKg ?? undefined, notes: [`Cargo condition: ${collectionCondition}`, collectionDiscrepancy.trim(), notes.trim()].filter(Boolean).join(' | ') }),
      });
      const handoverPayload = await handoverResponse.json().catch(() => ({})) as { error?: string };
      if (!handoverResponse.ok) { setError(handoverPayload.error || 'Collection handover could not be saved.'); setWorking(false); return; }

      const loadedResponse = await fetch(`/api/driver/web/jobs/${encodeURIComponent(job.id)}/loaded`, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverNotes: notes.trim() || null }),
      });
      const loadedPayload = await loadedResponse.json().catch(() => ({})) as { error?: string };
      if (!loadedResponse.ok) { setError(loadedPayload.error || 'Job could not be marked loaded.'); setWorking(false); return; }
      setMessage('Job updated: Loaded.');
      // Persisted collection documents remain available from private Storage for later verification.
      setCollectionDocumentsLoaded(true);
      await loadJob();
      setWorking(false);
      return;
    }
    // Delivery arrival and POD submission are separate operations.
    if (nextStatus === 'delivered') {
      fields.p_delivery_photos = deliveryPhotos;
      if (recipientName.trim()) fields.p_client_signature_name = recipientName.trim();
    }
    const { error: transitionError } = await supabase.rpc('driver_update_job_status_atomic', {
      p_driver_id: driverId, p_job_id: job.id, p_next_status: nextStatus, p_driver_notes: notes.trim() || null, ...fields,
    });
    if (transitionError) setError(transitionError.message);
    else { setMessage(`Job updated: ${statusLabel[nextStatus] ?? nextStatus}.`); await loadJob(); }
    setWorking(false);
  };

  const updateMultiStop = async (stopId: string, status: 'arrived' | 'completed', photoPaths: string[] = [], signature?:{recipientName:string;signatureData:string}) => {
    const auth = await authHeader();
    if (!auth) { setError('Please sign in again.'); return; }
    setWorking(true); setError('');
    try {
      const response = await fetch('/api/driver/web/jobs/' + encodeURIComponent(jobId) + (ownerWeb?'/owner-stop-status':'/stop-status'), {
        method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ stop_id: stopId, status, ...(status === 'completed' && photoPaths.length ? { handover: { photoPaths, documentPaths: [],...(ownerWeb&&signature?signature:{}) } } : {}) }),
      });
      const payload = await response.json().catch(() => ({})) as {error?:string};
      if (!response.ok) { setError(payload.error || 'Stop could not be updated.'); return; }
      await loadJob();
      setMessage(status === 'arrived' ? 'Arrived at stop.' : 'Stop completed. Continue to the next stop.');
    } catch { setError('Connection failed. Stop was not changed. Please retry.'); }
    finally { setWorking(false); }
  };

  const recoverOwnerStopPhotos = async (stopId:string) => {
    setWorking(true);setStopEvidenceError('');setStopEvidenceVerified(null);
    try {const auth=await authHeader();if(!auth)throw new Error('Please sign in again.');
      const response=await fetch('/api/driver/web/jobs/'+encodeURIComponent(jobId)+'/evidence?stopId='+encodeURIComponent(stopId),{headers:{Authorization:auth},cache:'no-store',signal:AbortSignal.timeout(12000)});
      const payload=await response.json().catch(()=>({})) as {paths?:string[];error?:string};
      if(!response.ok||!Array.isArray(payload.paths))throw new Error(payload.error||'Stop photographs could not be verified.');
      setStopPhotoPaths(previous=>({...previous,[stopId]:payload.paths!}));setStopEvidenceVerified(stopId);
    }catch(reason){setStopEvidenceError(reason instanceof Error?reason.message:'Stop evidence unavailable.');}finally{setWorking(false);}
  };
  const uploadStopCollectionPhoto = async (stopId: string, file: File, kind:'collection'|'delivery'='collection') => {
    if(ownerWeb&&(stopPhotoPaths[stopId]?.length??0)>=10){setError('A maximum of 10 photos may be attached to a stop.');return;}
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError('Select a JPEG or PNG photo no larger than 10 MB.'); return;
    }
    const auth = await authHeader();
    if (!auth) { setError('Please sign in again.'); return; }
    setWorking(true); setError('');
    try {
      const ext = file.type === 'image/png' ? 'png' : 'jpg';
      const response = await fetch(`/api/driver/web/jobs/${encodeURIComponent(jobId)}/evidence`, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': file.type,
          'x-xdrive-evidence-kind': kind, 'x-xdrive-evidence-category': 'photos',
          'x-xdrive-stop-id': stopId, 'x-xdrive-evidence-name': `stop-${crypto.randomUUID()}.${ext}` },
        body: file,
      });
      const payload = await response.json().catch(() => ({})) as { storagePath?: string; error?: string };
      if (!response.ok || !payload.storagePath) throw new Error(payload.error || 'Photo upload failed.');
      setStopPhotoPaths(previous => ({ ...previous, [stopId]: [...(previous[stopId] ?? []), payload.storagePath!] }));
      setMessage(kind==='collection'?'Collection photo saved. You can now complete this stop.':'Delivery stop photo saved.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Photo upload failed.'); }
    finally { setWorking(false); }
  };
  const confirmDeliveredFromPage6 = async () => {
    if (!Number.isInteger(Number(podItemCount)) || Number(podItemCount) < 1) {
      setError('Number of items must be at least 1 before confirming delivery.');
      return;
    }
    if (podWeight.trim() && (!Number.isFinite(Number(podWeight)) || Number(podWeight) < 0)) {
      setError('Enter a valid delivery weight.');
      return;
    }
    if (deliveryPhotos.length === 0) {
      setError('Take at least one delivery photo before confirming delivery.');
      return;
    }
    const saved=await savePodDraftNow();
    if(!saved)return;
    await moveStatus('delivered');
  };

  if (loading) return <PageFrame><EmptyState title="Loading assigned job…" /></PageFrame>;
  if (!job) return <PageFrame><AlertBanner tone="danger">{error || 'Job not found.'}</AlertBanner></PageFrame>;

  const currentStatus = canonicalExecutionStatus(job.current_status ?? job.status);
  const nextStatus = nextDriverExecutionStatus(currentStatus);
  const nextLabel = nextStatus ? nextActionLabel[nextStatus] ?? statusLabel[nextStatus] ?? nextStatus : null;
  const podComplete = hasCompletePodEvidence(job);
  const deliveredStage = ['delivered','completed','invoiced'].includes(currentStatus);
  const invoiceRecorded = Boolean(sheet?.invoices[0]?.id);
  const closeoutLabel = !podComplete ? 'POD required' : !invoiceRecorded ? 'POD complete - invoice pending' : 'POD and invoice recorded';
  const hardCopyRequired = requiresHardCopyPod(sheet?.hardCopyPod ?? job.hard_copy_pod);
  const canShowLifecycleAction = !(nextStatus === 'completed' && !podComplete);
  const navigationStage = currentStatus === 'on_my_way' ? 'pickup' : currentStatus === 'in_transit' ? 'delivery' : null;
  const navigationAddress = navigationStage === 'pickup'
    ? (sheet?.pickup.address ?? job.pickup_location ?? '')
    : navigationStage === 'delivery'
      ? (sheet?.delivery.address ?? job.delivery_location ?? '')
      : '';
  const openPodDetails = () => {
    setShowPodDetails(true);
    if (ownerWeb) { setOwnerTab('pod'); return; }
    setPodPhotoUrls(sheet?.pod.photoUrls ?? []);
  };

  const navigationPostcode = navigationStage === 'pickup'
    ? (sheet?.pickup.postcode ?? job.pickup_postcode)
    : navigationStage === 'delivery'
      ? (sheet?.delivery.postcode ?? job.delivery_postcode)
      : null;
  const loadSections = getLoadDetailSections(job);
  const history = Array.isArray(job.status_history) ? job.status_history : [];
  const timelineRows = sheet?.timeline.length
    ? sheet.timeline.map((entry) => [statusLabel[entry.eventType] ?? entry.eventType.replace(/_/g, ' '), formatDateTime(entry.createdAt), entry.message ?? '—'])
    : history.map((entry) => [statusLabel[String(entry.status)] ?? String(entry.status ?? 'Update'), formatDateTime(entry.timestamp), entry.note ?? '—']);

  const requestedVehicle = vehicleName(sheet?.requestedVehicle ?? job.requested_vehicle_label ?? job.vehicle_type);
  const allocatedVehicleType = vehicleName(sheet?.allocatedVehicle.type);
  const allocatedVehicleName = [sheet?.allocatedVehicle.make, sheet?.allocatedVehicle.model].filter(Boolean).join(' ');
  const allocatedVehicleSummary = sheet?.allocatedVehicle.source === 'job'
    ? [allocatedVehicleName, allocatedVehicleType, sheet.allocatedVehicle.ref].filter(Boolean).join(' · ') || 'Allocated vehicle recorded'
    : 'Not supplied';
  const allocatedVehicleDetail = sheet?.allocatedVehicle.source === 'job'
    ? 'Job-specific allocated vehicle source.'
    : undefined;
  const cargoDimensions = sheet && [sheet.cargo.lengthCm, sheet.cargo.widthCm, sheet.cargo.heightCm].some((value) => value != null)
    ? `${[sheet.cargo.lengthCm, sheet.cargo.widthCm, sheet.cargo.heightCm].map((value) => value ?? '—').join(' × ')} cm`
    : 'Not supplied';
  const carrierIdentity = sheet?.executingCompanyId
    ? sheet.executingCompanyId === companyId
      ? `Your carrier company · ${sheet.executingCompanyId.slice(0, 8).toUpperCase()}`
      : `Carrier company · ${sheet.executingCompanyId.slice(0, 8).toUpperCase()}`
    : 'Not supplied';
  const bookingNotes: Array<readonly [string, string]> = [];
  if (sheet?.executionInstructions) bookingNotes.push(['Private execution instructions', sheet.executionInstructions]);
  if (sheet?.publicQuoteNotes) bookingNotes.push(['Public quote notes retained on booking', sheet.publicQuoteNotes]);
  const stopInstructions = [sheet?.pickup.notes, sheet?.delivery.notes].filter((value): value is string => Boolean(value?.trim()));
  const paperworkInstructions = sheet?.documentChecklist ?? [];


  if (mobilePwa) {
    const stops = [
      {name:'Collection',place:sheet?.pickup.address??job.pickup_location,postcode:sheet?.pickup.postcode??job.pickup_postcode,at:sheet?.pickup.dateTime??job.pickup_datetime,phone:sheet?.pickup.contactPhone,contactName:sheet?.pickup.contactName,notes:sheet?.pickup.notes},
      {name:'Delivery',place:sheet?.delivery.address??job.delivery_location,postcode:sheet?.delivery.postcode??job.delivery_postcode,at:sheet?.delivery.dateTime??job.delivery_datetime,phone:sheet?.delivery.contactPhone,contactName:sheet?.delivery.contactName,notes:sheet?.delivery.notes}
    ];
    const executionSteps = [
      ['accepted', 'Accepted'], ['on_my_way', 'On my way to pickup'],
      ['on_site_pickup', 'On site at collection'], ['loaded', 'Loaded'],
      ['in_transit', 'On my way to delivery'], ['on_site_delivery', 'On site at delivery'],
      ['delivered', 'Delivered'], ['completed', 'Completed'],
    ] as const;
    const activeStep = executionSteps.findIndex(([key]) => key === currentStatus);
    const approvedScreen=driverBookingScreen(currentStatus,podComplete,invoiceRecorded?sheet?.invoices[0]?.status:null,invoiceRecorded?sheet?.invoices[0]?.paymentStatus:null);
    if (podOnly && (!multiStopsReady || multiStops.some(stop => !['completed','skipped'].includes(stop.status)))) {
      return <PageFrame><section className="fresh-mobile-booking-card"><h1>Complete delivery stops first</h1><p>{multiStopsReady ? 'Finish the remaining stops in your booking before final POD.' : 'Stop status could not be verified. Please retry.'}</p><button type="button" onClick={() => router.push('/driver/official-pwa-live?booking=' + encodeURIComponent(jobId))}>Return to booking stops</button><button type="button" onClick={() => void loadJob()}>Retry</button></section></PageFrame>;
    }
    const paymentRecordedState=(sheet?.invoices[0]?.paymentStatus??"").toLowerCase();
    const paymentFlowCurrent=(["paid","partially_paid","overdue"].includes(paymentRecordedState)?paymentRecordedState:sheet?.invoices[0]?.status??"").toLowerCase().replace(/_/g," ");
    if (!podOnly && approvedScreen.number===1 && currentStatus==='accepted') {
      const pickupAddress=bookingAreaLabel(stops[0].place,stops[0].postcode);
      const deliveryAddress=bookingAreaLabel(stops[1].place,stops[1].postcode);
      return <BookingDetailsStep
        bookingReference={sheet?.bookingReference??null}
        routeLabel={`${pickupAddress} → ${deliveryAddress}`}
        statusLabel={statusLabel[currentStatus]??currentStatus}
        agreedRate={sheet?.agreedRate!=null?money(sheet.agreedRate,sheet.currency??job.currency):null}
        paymentTerms={sheet?.paymentTerms??null}
        customerName={sheet?.bookedBy??null}
        memberCode={sheet?.memberCode??null}
        memberPhone={sheet?.memberPhone??null}
        stops={stops.map((stop)=>({
          key:stop.name==='Collection'?'collection' as const:'delivery' as const,
          label:stop.name,
          address:navigationDestination(stop.place,stop.postcode) || 'Address unavailable',
          schedule:stop.at?formatDateTime(stop.at):'Time not supplied',
          contactName:stop.contactName,
          phone:stop.phone,
          navigateHref:navigationUrl(stop.place,stop.postcode,'navigate'),
        }))}
        working={working}
        error={error}
        message={message}
        onBack={()=>router.push('/driver/official-pwa-live')}
        onMessage={()=>router.push('/driver/messages?jobId='+encodeURIComponent(job.id))}
        onNext={()=>void moveStatus('on_my_way')}
      />;
    }
    if (!podOnly && approvedScreen.number===2 && currentStatus==='on_my_way') {
      const pickupArea=bookingAreaLabel(stops[0].place,stops[0].postcode);
      const deliveryArea=bookingAreaLabel(stops[1].place,stops[1].postcode);
      return <OnMyWayToPickupStep
        bookingReference={sheet?.bookingReference??null}
        routeLabel={`${pickupArea} → ${deliveryArea}`}
        agreedRate={sheet?.agreedRate!=null?money(sheet.agreedRate,sheet.currency??job.currency):null}
        paymentTerms={sheet?.paymentTerms??null}
        map={<BookingRouteMap pickup={stops[0].postcode} delivery={stops[1].postcode} focus="pickup"/>}
        address={navigationDestination(stops[0].place,stops[0].postcode) || 'Collection address unavailable'}
        schedule={stops[0].at?formatDateTime(stops[0].at):'Collection time not supplied'}
        contactName={stops[0].contactName}
        phone={stops[0].phone}
        instructions={stops[0].notes??sheet?.executionInstructions??null}
        navigateHref={navigationUrl(stops[0].place,stops[0].postcode,'navigate')}
        working={working}
        error={error}
        message={message}
        onBack={()=>router.push('/driver/official-pwa-live')}
        onNext={()=>void moveStatus('on_site_pickup')}
      />;
    }
    if (!podOnly && approvedScreen.number===3 && currentStatus==='on_site_pickup') {
      const pickupArea=bookingAreaLabel(stops[0].place,stops[0].postcode);
      const deliveryArea=bookingAreaLabel(stops[1].place,stops[1].postcode);
      const persistedItemCount=(job as DbJob & { no_of_items?: number | null }).no_of_items;
      const cargoRows=[
        ...(persistedItemCount!=null?[{label:'Items',value:String(persistedItemCount)}]:[]),
        ...(sheet?.cargo.pallets!=null?[{label:'Pallets',value:String(sheet.cargo.pallets)}]:[]),
        ...(sheet?.cargo.weightKg!=null?[{label:'Weight',value:`${sheet.cargo.weightKg} kg`}]:[]),
        ...(cargoDimensions!=='Not supplied'?[{label:'Dimensions',value:cargoDimensions}]:[]),
        ...(sheet?.cargo.type?[{label:'Cargo type',value:sheet.cargo.type}]:[]),
        ...(sheet?.cargo.cargoValueGbp!=null?[{label:'Value',value:money(sheet.cargo.cargoValueGbp,sheet.currency??job.currency)}]:[]),
        ...(sheet?.cargo.palletType?[{label:'Packaging',value:sheet.cargo.palletType}]:[]),
        ...(sheet?.requirements?.length?[{label:'Handling / Requirements',value:sheet.requirements.join(', ')}]:[]),
      ];
      return <OnSitePickupStep
        bookingReference={sheet?.bookingReference??null}
        routeLabel={`${pickupArea} → ${deliveryArea}`}
        agreedRate={sheet?.agreedRate!=null?money(sheet.agreedRate,sheet.currency??job.currency):null}
        paymentTerms={sheet?.paymentTerms??null}
        cargoRows={cargoRows}
        collectionPhotoCount={collectionPhotos.length}
        collectionDocumentCount={collectionDocuments.length}
        actualItems={collectedItemCount}
        condition={collectionCondition}
        discrepancy={collectionDiscrepancy}
        notes={notes}
        working={working}
        error={error}
        message={message}
        onBack={()=>router.push('/driver/official-pwa-live')}
        onActualItems={setCollectedItemCount}
        onCondition={setCollectionCondition}
        onDiscrepancy={setCollectionDiscrepancy}
        onNotes={setNotes}
        onPhotos={e=>void selectCollectionPhotos(e)}
        onDocuments={e=>void selectCollectionDocuments(e)}
        onConfirmLoaded={()=>void moveStatus('loaded')}
      />;
    }
    if (!podOnly && approvedScreen.number===4 && currentStatus==='loaded') {
      const pickupArea=bookingAreaLabel(stops[0].place,stops[0].postcode);
      const deliveryArea=bookingAreaLabel(stops[1].place,stops[1].postcode);
      const handover=job.collection_handover;
      const collectionEvent=sheet?.timeline.find(entry=>entry.eventType==='collection_handover')
        ?? sheet?.timeline.find(entry=>entry.eventType.toLowerCase().includes('loaded'));
      const collectedRows=[
        ...(handover?.itemCount!=null?[{label:'Items',value:String(handover.itemCount)}]:[]),
        ...(handover?.packaging?[{label:'Packaging',value:handover.packaging}]:[]),
        ...(handover?.weightKg!=null?[{label:'Weight',value:handover.weightKg+' kg'}]:[]),
      ];
      const photoCount=handover?.photoPaths?.length ?? (Array.isArray(job.pickup_photos)?job.pickup_photos.length:0);
      const documentCount=handover?.documentPaths?.length ?? 0;
      const rawCollectionNotes=handover?.notes?.trim() ?? '';
      const cleanCollectionNotes=rawCollectionNotes
        .replace(/^Cargo condition:\s*Good\s*\|\s*/i,'')
        .replace(/^Cargo condition:\s*Good\s*$/i,'')
        .trim();
      return <LoadedCollectedStep
        bookingReference={sheet?.bookingReference??null}
        routeLabel={`${pickupArea} → ${deliveryArea}`}
        agreedRate={sheet?.agreedRate!=null?money(sheet.agreedRate,sheet.currency??job.currency):null}
        paymentTerms={sheet?.paymentTerms??null}
        confirmedAt={(handover?.capturedAt??collectionEvent?.createdAt)?formatDateTime(handover?.capturedAt??collectionEvent?.createdAt):null}
        driverName={sheet?.driverName??null}
        collectedRows={collectedRows}
        photoCount={photoCount}
        documentCount={documentCount}
        notes={cleanCollectionNotes||null}
        working={working}
        error={error}
        message={message}
        onBack={()=>router.push('/driver/official-pwa-live')}
        onNext={()=>void moveStatus('in_transit')}
      />;
    }
    if (!podOnly && approvedScreen.number===5 && currentStatus==='in_transit' && multiStopsReady && multiStops.length === 0) {
      const pickupArea=bookingAreaLabel(stops[0].place,stops[0].postcode);
      const deliveryArea=bookingAreaLabel(stops[1].place,stops[1].postcode);
      return <InTransitDeliveryStep
        bookingReference={sheet?.bookingReference??null}
        routeLabel={`${pickupArea} → ${deliveryArea}`}
        agreedRate={sheet?.agreedRate!=null?money(sheet.agreedRate,sheet.currency??job.currency):null}
        paymentTerms={sheet?.paymentTerms??null}
        map={<BookingRouteMap pickup={stops[0].postcode} delivery={stops[1].postcode} focus="delivery"/>}
        routeMetrics={deliveryRoute}
        routeLoading={deliveryRouteLoading}
        address={navigationDestination(stops[1].place,stops[1].postcode) || 'Delivery address unavailable'}
        schedule={stops[1].at?formatDateTime(stops[1].at):(sheet?.delivery.slot??'Delivery time not supplied')}
        contactName={stops[1].contactName}
        phone={stops[1].phone}
        instructions={stops[1].notes??sheet?.executionInstructions??null}
        navigateHref={navigationUrl(stops[1].place,stops[1].postcode,'navigate')}
        working={working}
        error={error}
        message={message}
        onBack={()=>router.push('/driver/official-pwa-live')}
        onNext={()=>void moveStatus('on_site_delivery')}
      />;
    }
    if (!podOnly && ['in_transit','on_site_delivery'].includes(currentStatus) && !multiStopsReady) {
      return <PageFrame><section className="fresh-mobile-booking-card"><h1>Checking delivery stops</h1><p>Stop details are unavailable. Do not confirm final delivery until all stops are verified.</p><button type="button" onClick={() => void loadJob()}>Retry loading stops</button></section></PageFrame>;
    }
    if (!podOnly && ['in_transit','on_site_delivery'].includes(currentStatus) && multiStops.length > 0 && multiStops.some(stop => !['completed','skipped'].includes(stop.status))) {
      const nextStop = multiStops.find(stop => !['completed','skipped'].includes(stop.status))!;
      const finished = multiStops.filter(stop => ['completed','skipped'].includes(stop.status)).length;
      return <PageFrame><section className="fresh-mobile-booking-card" aria-label="Multi-stop delivery progress">
        <h1>Stops - {finished} of {multiStops.length} completed</h1>
        <p>Complete each stop in sequence. Final POD is available only after all stops are completed.</p>
        {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
        <ol>{multiStops.map(stop => <li key={stop.id}><strong>{stop.type === 'collection' ? 'Collection' : 'Delivery'} {stop.sequence}</strong> - {stop.address} - {stop.status}</li>)}</ol>
        <h2>Next stop: {nextStop.address}</h2>
        <p>{nextStop.type === 'collection' ? 'Collection' : 'Delivery'} stop {nextStop.sequence}</p>
        <a href={navigationUrl(nextStop.address,'','navigate') ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(nextStop.address)}`} target="_blank" rel="noopener noreferrer">Navigate to next stop</a>
        {nextStop.status === 'pending' && <button type="button" className="fresh-mobile-booking-primary" disabled={working} onClick={() => void updateMultiStop(nextStop.id,'arrived')}>On Site at Stop</button>}
        {nextStop.status === 'arrived' && nextStop.type === 'delivery' && <button type="button" className="fresh-mobile-booking-primary" disabled={working} onClick={() => void updateMultiStop(nextStop.id,'completed')}>Complete Delivery Stop</button>}
        {nextStop.status === 'arrived' && nextStop.type === 'collection' && <div>
          <label>Collection photo (camera or gallery)<input type="file" accept="image/jpeg,image/png" disabled={working} onChange={event => { const file = event.currentTarget.files?.[0]; if (file) void uploadStopCollectionPhoto(nextStop.id, file); event.currentTarget.value = ''; }} /></label>
          <p>{(stopPhotoPaths[nextStop.id] ?? []).length} photo(s) saved for this stop.</p>
          <button type="button" className="fresh-mobile-booking-primary" disabled={working || !(stopPhotoPaths[nextStop.id]?.length)} onClick={() => void updateMultiStop(nextStop.id, 'completed', stopPhotoPaths[nextStop.id])}>Complete Collection Stop</button>
        </div>}
        <button type="button" onClick={() => void loadJob()} disabled={working}>Refresh stops</button>
      </section></PageFrame>;
    }
    if (!podOnly && approvedScreen.number===6 && currentStatus==='on_site_delivery') {
      const pickupArea=bookingAreaLabel(stops[0].place,stops[0].postcode);
      const deliveryArea=bookingAreaLabel(stops[1].place,stops[1].postcode);
      return <OnSiteDeliveryStep
        bookingReference={sheet?.bookingReference??null}
        routeLabel={`${pickupArea} → ${deliveryArea}`}
        agreedRate={sheet?.agreedRate!=null?money(sheet.agreedRate,sheet.currency??job.currency):null}
        paymentTerms={sheet?.paymentTerms??null}
        address={navigationDestination(stops[1].place,stops[1].postcode) || 'Delivery address unavailable'}
        schedule={stops[1].at?formatDateTime(stops[1].at):(sheet?.delivery.slot??'Delivery time not supplied')}
        contactName={stops[1].contactName}
        phone={stops[1].phone}
        itemCount={podItemCount}
        weight={podWeight}
        photoPaths={deliveryPhotos}
        photoUrls={deliveryPhotoUrls}
        notes={notes}
        draftLoaded={podDraftLoaded}
        draftSaving={podDraftSaving}
        draftError={podDraftError}
        working={working}
        error={error}
        message={message}
        onBack={()=>router.push('/driver/official-pwa-live')}
        onItemCount={setPodItemCount}
        onWeight={setPodWeight}
        onNotes={setNotes}
        onPhotos={e=>void selectDeliveryPhotos(e)}
        onConfirm={()=>void confirmDeliveredFromPage6()}
      />;
    }
    if (!podComplete && (podOnly || (approvedScreen.number===7 && ['delivered','completed'].includes(currentStatus)))) {
      const pickupArea=bookingAreaLabel(stops[0].place,stops[0].postcode);
      const deliveryArea=bookingAreaLabel(stops[1].place,stops[1].postcode);
      const storedSignature=job.delivery_signature_data;
      const signatureReady=Boolean(savedSignatureData || hasStoredSignature(storedSignature));
      return <ProofOfDeliveryStep
        bookingReference={sheet?.bookingReference??null}
        routeLabel={`${pickupArea} → ${deliveryArea}`}
        agreedRate={sheet?.agreedRate!=null?money(sheet.agreedRate,sheet.currency??job.currency):null}
        paymentTerms={sheet?.paymentTerms??null}
        deliveryConfirmed={['delivered','completed','invoiced'].includes(currentStatus)}
        deliveryStatus={podDeliveryStatus}
        itemCount={podItemCount}
        weight={podWeight}
        photoPaths={deliveryPhotos}
        photoUrls={deliveryPhotoUrls}
        documentPaths={pendingPodDocuments}
        recipientName={recipientName}
        leftAt={podLeftAt}
        deliveredOn={podDeliveredOn}
        notes={notes}
        signatureRef={signatureRef}
        signatureReady={signatureReady}
        hardCopyRequired={hardCopyRequired}
        hardCopyAcknowledged={hardCopyAcknowledged}
        draftLoaded={podDraftLoaded}
        draftSaving={podDraftSaving}
        draftError={podDraftError}
        working={working}
        error={error}
        message={message}
        onBack={()=>void returnFromPod()}
        onDeliveryStatus={setPodDeliveryStatus}
        onItemCount={setPodItemCount}
        onWeight={setPodWeight}
        onRecipientName={setRecipientName}
        onLeftAt={setPodLeftAt}
        onDeliveredOn={setPodDeliveredOn}
        onNotes={setNotes}
        onPhotos={e=>void selectDeliveryPhotos(e)}
        onDocuments={e=>void selectPodDocuments(e)}
        onSignatureStart={startSignature}
        onSignatureMove={drawSignature}
        onSignatureEnd={()=>setSigning(false)}
        onSaveSignature={()=>{const next=signatureData();if(next){setSavedSignatureData(next);setPodDraftError('');setMessage('Signature captured. Saving to XDrive draft...');}else setPodDraftError('Please draw the recipient signature before saving.');}}
        onClearSignature={()=>{clearSignature();setSavedSignatureData('');setMessage('Signature cleared.');}}
        onHardCopyAcknowledged={setHardCopyAcknowledged}
        onSaveDraft={()=>void savePodDraftNow()}
        onSubmit={()=>void completePod()}
      />;
    }
    if (!podOnly && approvedScreen.number===8 && podComplete && sheet?.pod) {
      const pickupArea=bookingAreaLabel(stops[0].place,stops[0].postcode);
      const deliveryArea=bookingAreaLabel(stops[1].place,stops[1].postcode);
      const rawPodNotes=sheet.pod.notes?.trim()??'';
      const podNoteSegments=rawPodNotes?rawPodNotes.split(/\s*\|\s*/).map(value=>value.trim()).filter(Boolean):[];
      const weightSegment=podNoteSegments.find(value=>/^Weight:\s*[0-9.]+\s*kg$/i.test(value));
      const recordedWeight=weightSegment?.replace(/^Weight:\s*/i,'')??null;
      const cleanedPodNotes=podNoteSegments
        .filter(value=>!/^Weight:\s*[0-9.]+\s*kg$/i.test(value))
        .filter(value=>!/^Hard-copy POD requirement acknowledged/i.test(value))
        .join(' | ');
      return <PodRecordedStep
        bookingReference={sheet?.bookingReference??null}
        routeLabel={`${pickupArea} → ${deliveryArea}`}
        agreedRate={sheet?.agreedRate!=null?money(sheet.agreedRate,sheet.currency??job.currency):null}
        paymentTerms={sheet?.paymentTerms??null}
        generatedAt={sheet.pod.generatedAt?formatDateTime(sheet.pod.generatedAt):null}
        receiverName={sheet.pod.receiverName}
        leftAt={sheet.pod.leftAt}
        itemCount={sheet.pod.itemCount}
        weight={recordedWeight}
        photoCount={sheet.pod.photoCount}
        signatureRecorded={sheet.pod.signatureRecorded}
        notes={cleanedPodNotes||null}
        canCreateInvoice={canGenerateInvoices}
        working={working}
        error={error}
        message={message}
        onBack={()=>router.push('/driver/official-pwa-live')}
        onViewPdf={()=>void viewPodPdf()}
        onCreateInvoice={()=>void createInvoice(true)}
      />;
    }
    if (!podOnly && approvedScreen.number===9 && sheet?.invoices[0]?.id) {
      const invoice=sheet.invoices[0];
      const pickupArea=bookingAreaLabel(stops[0].place,stops[0].postcode);
      const deliveryArea=bookingAreaLabel(stops[1].place,stops[1].postcode);
      return <InvoiceDraftStep
        bookingReference={sheet?.bookingReference??null}
        routeLabel={`${pickupArea} → ${deliveryArea}`}
        invoiceNumber={invoice.number}
        clientName={invoice.clientName}
        customerXdId={invoice.customerXdId}
        issuerName={invoice.issuerName}
        issuerXdId={invoice.issuerXdId}
        jobRef={invoice.jobRef}
        netAmount={invoice.netAmount!=null?money(invoice.netAmount,invoice.currency):null}
        vatRate={invoice.vatRate}
        vatAmount={invoice.vatAmount!=null?money(invoice.vatAmount,invoice.currency):null}
        totalAmount={invoice.amount!=null?money(invoice.amount,invoice.currency):null}
        paymentTerms={invoice.paymentTerms}
        invoiceDate={formatDateOnly(invoice.invoiceDate)}
        dueDate={formatDateOnly(invoice.dueDate)}
        serviceDescription={invoice.serviceDescription}
        working={working}
        error={error}
        message={message}
        onBack={()=>router.push('/driver/official-pwa-live')}
        onPreview={()=>void openInvoicePreview(invoice.id!)}
        onEdit={()=>router.push('/driver/finance/invoices/'+encodeURIComponent(invoice.id!)+'/edit')}
        onReview={()=>router.push('/driver/finance/invoices/'+encodeURIComponent(invoice.id!))}
      />;
    }
    if (!podOnly && approvedScreen.number===10 && sheet?.invoices[0]?.id) {
      const invoice=sheet.invoices[0];
      return <InvoiceIssuedStep
        bookingReference={sheet.bookingReference??null}
        routeLabel={`${bookingAreaLabel(stops[0].place,stops[0].postcode)} → ${bookingAreaLabel(stops[1].place,stops[1].postcode)}`}
        invoiceNumber={invoice.number}
        clientName={invoice.clientName}
        issuerName={invoice.issuerName}
        totalAmount={invoice.amount!=null?money(invoice.amount,invoice.currency):null}
        invoiceDate={formatDateOnly(invoice.invoiceDate)}
        dueDate={formatDateOnly(invoice.dueDate)}
        paymentTerms={invoice.paymentTerms}
        invoiceStatus={invoice.status??'Issued'}
        paymentStatus={invoice.paymentStatus}
        working={working} error={error} message={message}
        onBack={()=>router.push('/driver/official-pwa-live')}
        onPreview={()=>void openInvoicePreview(invoice.id!)}
        onReviewAndSend={()=>router.push('/driver/finance/invoices/'+encodeURIComponent(invoice.id!))}
      />;
    }
    if (!podOnly && approvedScreen.number===11 && sheet?.invoices[0]?.id) {
      const invoice=sheet.invoices[0];
      return <InvoicePaymentTrackingStep
        bookingReference={sheet.bookingReference??null}
        routeLabel={`${bookingAreaLabel(stops[0].place,stops[0].postcode)} → ${bookingAreaLabel(stops[1].place,stops[1].postcode)}`}
        invoiceNumber={invoice.number}
        clientName={invoice.clientName}
        totalAmount={invoice.amount!=null?money(invoice.amount,invoice.currency):null}
        dueDate={formatDateOnly(invoice.dueDate)}
        paymentTerms={invoice.paymentTerms}
        invoiceStatus={invoice.status??'Recorded'}
        paymentStatus={invoice.paymentStatus}
        working={working} error={error} message={message}
        onBack={()=>router.push('/driver/official-pwa-live')}
        onPreview={()=>void openInvoicePreview(invoice.id!)}
        onViewInvoice={()=>router.push('/driver/finance/invoices/'+encodeURIComponent(invoice.id!))}
      />;
    }
    return <div className="fresh-mobile-booking" data-testid={podOnly ? 'mobile-pod-form' : 'mobile-booking-details'}>
      {!podOnly && <>
      <header className="fresh-booking-detail-header" aria-label="Approved booking workflow screen"><button type="button" onClick={()=>router.push("/driver/official-pwa-live")} aria-label="Back to Bookings">‹</button><strong>{approvedScreen.number===1?"Booking Details":approvedScreen.number===4?"Loaded":approvedScreen.number===5?"On My Way to Delivery":approvedScreen.number===7?"Proof of Delivery":approvedScreen.number===11?"Invoice Sent":approvedScreen.title}</strong></header>
      <section className="fresh-mobile-booking-card fresh-booking-hero">
        <div className="fresh-booking-hero-top"><small>BOOKING {sheet?.bookingReference??sheet?.reference??'Reference pending'}</small><span className="fresh-booking-status">{approvedScreen.number>=9?(sheet?.invoices[0]?.status??statusLabel[currentStatus]??currentStatus):approvedScreen.number===8?'POD Completed':statusLabel[currentStatus]??currentStatus}</span></div>
        <h1>{[navigationDestination(job.pickup_location||sheet?.pickup.postcode||job.pickup_postcode,job.pickup_postcode),navigationDestination(job.delivery_location||sheet?.delivery.postcode||job.delivery_postcode,job.delivery_postcode)].filter(Boolean).join(' → ') || 'Booking details'}</h1>
        <div className="fresh-booking-financials">{sheet?.agreedRate!=null&&<div><small>Agreed Rate</small><strong>{money(sheet.agreedRate,sheet.currency??job.currency)}</strong></div>}{sheet?.paymentTerms&&<div><small>Payment Terms</small><strong>{sheet.paymentTerms}</strong></div>}</div>
        {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
      </section>
      {[2,5].includes(approvedScreen.number)&&<section className="fresh-mobile-booking-card fresh-booking-map-card"><BookingRouteMap pickup={stops[0].postcode} delivery={stops[1].postcode} focus={approvedScreen.number===2?"pickup":"delivery"}/><small>Postcode location only. No calculated route or ETA.</small>{navigationUrl(stops[approvedScreen.number===2?0:1].place,stops[approvedScreen.number===2?0:1].postcode,"navigate")&&<a className="fresh-booking-map-navigate" target="_blank" rel="noopener noreferrer" href={navigationUrl(stops[approvedScreen.number===2?0:1].place,stops[approvedScreen.number===2?0:1].postcode,"navigate")!}>Navigate</a>}</section>}
      {approvedScreen.number===1&&(sheet?.bookedBy||sheet?.memberCode||sheet?.memberPhone)&&<section className="fresh-mobile-booking-card fresh-booking-customer"><h2>Customer</h2><strong>{sheet?.bookedBy??'Company name not supplied'}</strong>{sheet?.memberCode&&<small>{sheet.memberCode}</small>}{sheet?.memberPhone&&<a href={'tel:'+sheet.memberPhone}>Call</a>}<button type="button" className="fresh-booking-message" onClick={()=>router.push('/driver/messages?jobId='+encodeURIComponent(job.id))}>Message</button></section>}
      {approvedScreen.number===4&&<section className="fresh-mobile-booking-card fresh-booking-success"><h2>Collection confirmed</h2><strong>Loaded / Collected</strong>{sheet?.driverName&&<p>By: {sheet.driverName}</p>}{timelineRows.find(([event])=>String(event).toLowerCase().includes("loaded"))?.[1]&&<p>{timelineRows.find(([event])=>String(event).toLowerCase().includes("loaded"))?.[1]}</p>}</section>}
      {[1,2,5,6].includes(approvedScreen.number)&&<section className="fresh-mobile-booking-card fresh-booking-stops"><h2>{approvedScreen.number===2?'Collection Details':approvedScreen.number===5||approvedScreen.number===6?'Delivery Details':'Stops'}</h2><div className="fresh-booking-stops-list">{stops.filter(stop=>approvedScreen.number===2?stop.name==='Collection':[5,6].includes(approvedScreen.number)?stop.name==='Delivery':true).map(stop=><div className="fresh-booking-stop" key={stop.name}>
        <span className={'fresh-booking-stop-pin '+(stop.name==='Collection'?'collection':'delivery')} aria-hidden="true"/>
        <div className="fresh-booking-stop-body"><h3>{stop.name}</h3>{stop.contactName&&<p><strong>{stop.contactName}</strong></p>}{(stop.place||stop.postcode)&&<strong>{navigationDestination(stop.place,stop.postcode)}</strong>}{isAreaOnlyStop(stop.place,stop.postcode)&&<small className="fresh-booking-area-warning">Approximate postcode area only. Exact street address unavailable.</small>}{stop.at&&<p>{formatDateTime(stop.at)}</p>}{stop.notes&&<p>{stop.notes}</p>}
        <div className="fresh-mobile-booking-actions">{navigationUrl(stop.place,stop.postcode,'navigate')?<a target="_blank" rel="noopener noreferrer" href={mapsUrl(stop.place??'',stop.postcode)}>Navigate</a>:<span className="fresh-booking-no-address">Address unavailable</span>}{stop.phone&&<a href={'tel:'+stop.phone}>Call</a>}{navigationUrl(stop.place,stop.postcode,'view')&&<a target="_blank" rel="noopener noreferrer" href={navigationUrl(stop.place,stop.postcode,'view')!}>View Map</a>}</div>
        </div></div>)}</div></section>}
      {[1,3,4].includes(approvedScreen.number)&&(sheet?.cargo.pallets!=null||sheet?.cargo.weightKg!=null||sheet?.cargo.type||cargoDimensions!=='Not supplied'||sheet?.cargo.palletType||Boolean(sheet?.requirements?.length))&&<section className="fresh-mobile-booking-card fresh-booking-cargo"><h2>Cargo Summary</h2><div className="fresh-booking-cargo-grid">
        {sheet?.cargo.pallets!=null&&<div><small>Pallets</small><strong>{sheet.cargo.pallets}</strong></div>}
        {sheet?.cargo.cargoValueGbp!=null&&<div><small>Value</small><strong>{money(sheet.cargo.cargoValueGbp)}</strong></div>}
        {sheet?.cargo.type&&<div><small>Cargo type</small><strong>{sheet.cargo.type}</strong></div>}
        {sheet?.cargo.weightKg!=null&&<div><small>Weight</small><strong>{sheet.cargo.weightKg} kg</strong></div>}
        {cargoDimensions!=='Not supplied'&&<div><small>Dimensions</small><strong>{cargoDimensions}</strong></div>}
        {sheet?.cargo.palletType&&<div><small>Packaging</small><strong>{sheet.cargo.palletType}</strong></div>}
        {Boolean(sheet?.requirements?.length)&&<div><small>Handling / Requirements</small><strong>{sheet?.requirements?.join(', ')}</strong></div>}
      </div></section>}
      {currentStatus==='on_site_pickup'&&<section className="fresh-mobile-booking-card" aria-label="Collection verification"><h2>Collection confirmation</h2><p>Verify actual items and condition before confirming Loaded. Differences must be recorded, not assumed.</p><label>Items actually collected<input type="number" min="0" step="1" value={collectedItemCount} onChange={e=>setCollectedItemCount(e.target.value)} placeholder={sheet?.cargo.pallets!=null?String(sheet.cargo.pallets):'Enter actual count'}/></label><label>Cargo condition<select value={collectionCondition} onChange={e=>setCollectionCondition(e.target.value)}><option>Good</option><option>Damaged</option><option>Incomplete</option><option>Not ready</option></select></label><label>Collection discrepancies / notes<textarea value={collectionDiscrepancy} onChange={e=>setCollectionDiscrepancy(e.target.value)} placeholder="Record shortages, damage or loading problems"/></label><label>Collection photographs<input type="file" accept="image/jpeg,image/png" capture="environment" multiple disabled={working} onChange={e=>void selectCollectionPhotos(e)}/></label><small>{collectionPhotos.length} collection photograph(s) saved</small></section>}
      {approvedScreen.number===6&&<section className="fresh-mobile-booking-card fresh-booking-delivery-count"><h2>Items to Deliver</h2><label>Number of items<div className="fresh-pod-stepper"><button type="button" onClick={()=>setPodItemCount(String(Math.max(1,(Number(podItemCount)||1)-1)))}>−</button><input type="number" min="1" value={podItemCount} onChange={e=>setPodItemCount(e.target.value)}/><button type="button" onClick={()=>setPodItemCount(String((Number(podItemCount)||0)+1))}>+</button></div></label><label>Weight (kg)<input type="number" min="0" value={podWeight} onChange={e=>setPodWeight(e.target.value)}/></label><p>Delivery quantities are confirmed when you submit the POD.</p>{podDraftError&&<p role="alert">Draft not saved: {podDraftError}</p>}{podDraftSaving&&<p role="status">Saving delivery details to XDrive...</p>}</section>}
      {!podOnly && <section className="fresh-mobile-booking-card fresh-booking-event-history" aria-label="Recorded booking status history">
        <h2>Booking Status History</h2>
        {timelineRows.length ? <ol className="fresh-booking-event-list">{timelineRows.map(([event,time,details],index)=><li key={index}><strong>{event}</strong><time>{time}</time>{details && details !== '—' ? <small>{details}</small> : null}</li>)}</ol> : <p>No status events recorded yet.</p>}
      </section>}
      {approvedScreen.number<=7&&<section className="fresh-mobile-booking-card fresh-booking-next-action"><h2>Status &amp; Next Action</h2><strong>{statusLabel[currentStatus]??currentStatus}</strong><div className="fresh-booking-progress"><h3>Booking progress</h3><ol aria-label="Booking journey stages">{executionSteps.map(([key,label],index)=><li key={key} aria-current={index===activeStep?'step':undefined}><span aria-hidden="true">{activeStep>=0&&index<activeStep?'✓':index===activeStep?'●':'○'}</span> {label}</li>)}</ol></div>{currentStatus==='on_site_delivery'&&<div><label>Delivery evidence required before confirming delivery<input type="file" accept="image/jpeg,image/png" capture="environment" multiple disabled={working} onChange={e=>void selectDeliveryPhotos(e)}/></label><small>{deliveryPhotos.length} delivery photograph(s) saved</small>{deliveryPhotos.length===0&&<p>Please take a delivery photograph before confirming the handover.</p>}</div>}{nextStatus&&canShowLifecycleAction&&<button className="fresh-mobile-booking-primary" disabled={working} onClick={async()=>{if(currentStatus==='on_site_delivery'&&!(await savePodDraftNow()))return;await moveStatus(nextStatus);}}>{nextLabel}</button>}</section>}
      <section className="fresh-mobile-booking-card fresh-booking-secondary"><details><summary>More booking information</summary><h2>Booking information</h2><dl>{(sheet?.bookingReference??sheet?.reference)&&<><dt>Booking ID</dt><dd>{sheet?.bookingReference??sheet?.reference}</dd></>}{sheet?.bookedAt&&<><dt>Awarded at</dt><dd>{formatDateTime(sheet.bookedAt)}</dd></>}{sheet?.bookedBy&&<><dt>Company</dt><dd>{sheet?.bookedBy}</dd></>}{sheet?.memberCode&&<><dt>XD Member ID</dt><dd>{sheet?.memberCode}</dd></>}{sheet?.memberPhone&&<><dt>Company phone</dt><dd>{sheet?.memberPhone}</dd></>}{sheet?.allocatedVehicle?.source==='job'&&<><dt>Vehicle</dt><dd>{allocatedVehicleSummary}</dd></>}{sheet?.agreedRate!=null&&<><dt>Agreed rate</dt><dd>{money(sheet.agreedRate,sheet.currency??job.currency)}</dd></>}{sheet?.vatAmount!=null&&<><dt>VAT</dt><dd>{money(sheet.vatAmount,sheet.currency??job.currency)}</dd></>}{sheet?.paymentTerms&&<><dt>Payment terms</dt><dd>{sheet?.paymentTerms}</dd></>}{sheet?.distanceMiles!=null&&<><dt>Route distance</dt><dd>{sheet.distanceMiles+' miles'}</dd></>}{sheet?.cargo.type&&<><dt>Cargo</dt><dd>{sheet?.cargo.type}</dd></>}{sheet?.cargo.pallets!=null&&<><dt>Pallets</dt><dd>{sheet.cargo.pallets}</dd></>}{sheet?.cargo.weightKg!=null&&<><dt>Weight</dt><dd>{sheet.cargo.weightKg+' kg'}</dd></>}{cargoDimensions!=='Not supplied'&&<><dt>Dimensions</dt><dd>{cargoDimensions}</dd></>}{sheet?.cargo.cargoValueGbp!=null&&<><dt>Goods value</dt><dd>{money(sheet.cargo.cargoValueGbp)}</dd></>}{sheet?.cargo.palletType&&<><dt>Packaging</dt><dd>{sheet?.cargo.palletType}</dd></>}{Boolean(sheet?.requirements?.length)&&<><dt>Requirements</dt><dd>{sheet?.requirements?.join(', ')}</dd></>}{sheet?.pickup.contactName&&<><dt>Collection contact</dt><dd>{sheet?.pickup.contactName}</dd></>}{sheet?.pickup.contactPhone&&<><dt>Collection phone</dt><dd>{sheet?.pickup.contactPhone}</dd></>}{sheet?.delivery.contactName&&<><dt>Delivery contact</dt><dd>{sheet?.delivery.contactName}</dd></>}{sheet?.delivery.contactPhone&&<><dt>Delivery phone</dt><dd>{sheet?.delivery.contactPhone}</dd></>}{sheet?.pickup.dateTime&&<><dt>Collection date</dt><dd>{formatDateTime(sheet.pickup.dateTime)}</dd></>}{sheet?.delivery.dateTime&&<><dt>Delivery date</dt><dd>{formatDateTime(sheet.delivery.dateTime)}</dd></>}{sheet?.customerReference&&<><dt>Customer reference</dt><dd>{sheet?.customerReference}</dd></>}{sheet?.purchaseOrderNumber&&<><dt>PO number</dt><dd>{sheet?.purchaseOrderNumber}</dd></>}</dl>{bookingNotes.map(([k,v])=><p key={k}><strong>{k}</strong> {v}</p>)}</details></section>

{approvedScreen.number>=7&&<section className="fresh-mobile-booking-card"><h2>{approvedScreen.number===7?"Proof of Delivery":approvedScreen.number===8?"POD Recorded":approvedScreen.number===9?"Invoice Draft":approvedScreen.number===10?"Invoice Issued":"Invoice Sent / Payment Tracking"}</h2><strong>{statusLabel[currentStatus]??currentStatus}</strong>{deliveredStage&&!podComplete&&<button type="button" className="fresh-mobile-booking-primary" onClick={()=>router.push('/driver/official-pwa-live?booking='+encodeURIComponent(job.id)+'&step=pod')}>Complete required POD</button>}{deliveredStage&&podComplete&&<p role="status">POD complete and recorded.</p>}{podComplete&&!invoiceRecorded&&canGenerateInvoices&&<button type="button" className="fresh-mobile-booking-primary" disabled={working} onClick={()=>void createInvoice()}>Create Invoice</button>}{sheet?.invoices[0]?.id&&<><p>Invoice recorded: {sheet.invoices[0].number??'Draft invoice'} · {sheet.invoices[0].paymentStatus??sheet.invoices[0].status??'Draft'}</p><button type="button" className="fresh-mobile-booking-primary" onClick={()=>router.push(`/driver/finance/invoices/${sheet.invoices[0].id}`)}>{approvedScreen.number===9?"Review & Issue Invoice":approvedScreen.number===10?"Review & Send Invoice":"View Payment Status"}</button></>}{podComplete&&<button type="button" disabled={working} onClick={()=>void downloadPodPdf()}>Download POD PDF</button>}{podComplete&&!invoiceRecorded&&<p>Delivery evidence is recorded. A new invoice must be reviewed by an authorised user before it is issued or sent.</p>}</section>}
      {approvedScreen.number===8&&sheet?.pod&&<section className="fresh-mobile-booking-card fresh-booking-pod-receipt"><h2>POD saved successfully</h2>{sheet.pod.generatedAt&&<p>{formatDateTime(sheet.pod.generatedAt)}</p>}<dl>{sheet.pod.receiverName&&<><dt>Received by</dt><dd>{sheet.pod.receiverName}</dd></>}{sheet.pod.leftAt&&<><dt>Left at</dt><dd>{sheet.pod.leftAt}</dd></>}{sheet.pod.itemCount!=null&&<><dt>Items</dt><dd>{sheet.pod.itemCount}</dd></>}{sheet.pod.photoCount>0&&<><dt>Photos</dt><dd>{sheet.pod.photoCount}</dd></>}{sheet.pod.signatureRecorded&&<><dt>Signature</dt><dd>Recorded</dd></>}{sheet.pod.notes&&<><dt>Driver notes</dt><dd>{sheet.pod.notes}</dd></>}</dl></section>}
      {[9,10].includes(approvedScreen.number)&&sheet?.invoices[0]?.id&&<section className="fresh-mobile-booking-card fresh-booking-invoice-review"><h2>{approvedScreen.number===9?"Invoice Details":"Invoice Summary"}</h2><dl>{sheet.bookedBy&&<><dt>Invoice to</dt><dd>{sheet.bookedBy}</dd></>}{sheet.invoices[0].number&&<><dt>Invoice No.</dt><dd>{sheet.invoices[0].number}</dd></>}{sheet.agreedRate!=null&&<><dt>Agreed rate</dt><dd>{money(sheet.agreedRate,sheet.currency)}</dd></>}{sheet.vatAmount!=null&&<><dt>VAT</dt><dd>{money(sheet.vatAmount,sheet.currency)}</dd></>}{sheet.invoices[0].amount!=null&&<><dt>Total</dt><dd>{money(sheet.invoices[0].amount,sheet.invoices[0].currency)}</dd></>}{sheet.paymentTerms&&<><dt>Payment terms</dt><dd>{sheet.paymentTerms}</dd></>}{sheet.invoices[0].dueDate&&<><dt>Due date</dt><dd>{formatDateTime(sheet.invoices[0].dueDate)}</dd></>}</dl></section>}
      {sheet?.invoices[0]?.id&&podComplete&&approvedScreen.number===11&&<section className="fresh-mobile-booking-card fresh-booking-payment-tracking" aria-label="Payment Tracking"><h2>Invoice Sent / Payment Tracking</h2><ol className="fresh-booking-payment-steps">{(["Draft","Issued","Sent","Partially Paid","Paid","Overdue"] as const).map(stage=><li key={stage}><span className={paymentFlowCurrent===stage.toLowerCase()?"current":""} aria-hidden="true"/><strong>{stage}</strong><small>{paymentFlowCurrent===stage.toLowerCase()?"Recorded":"—"}</small></li>)}</ol><dl><dt>Invoice</dt><dd>{sheet.invoices[0].number??'Invoice recorded'}</dd><dt>Invoice status</dt><dd>{sheet.invoices[0].status??'Not provided'}</dd>{sheet.invoices[0].paymentStatus&&<><dt>Payment status</dt><dd>{sheet.invoices[0].paymentStatus}</dd></>}{sheet.invoices[0].amount!=null&&<><dt>Invoice amount</dt><dd>{money(sheet.invoices[0].amount,sheet.invoices[0].currency)}</dd></>}{sheet.invoices[0].dueDate&&<><dt>Due date</dt><dd>{formatDateTime(sheet.invoices[0].dueDate)}</dd></>}</dl><p>Amounts and status come from the recorded invoice; no payment is simulated.</p></section>}
      </>}
      {podOnly && <section className="fresh-mobile-booking-card"><h1>Proof of Delivery</h1><p>{stops[0].place} → {stops[1].place}</p><p>{formatDateTime(stops[0].at)} / {formatDateTime(stops[1].at)}</p>{error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}</section>}
{(mobilePodOpen||podOnly)&&<section className="fresh-mobile-booking-card fresh-mobile-pod">
<h2>POD</h2>
{podOnly&&<p role="status">{podDraftError ? 'Draft not saved: '+podDraftError : podDraftSaving ? 'Saving draft to XDrive...' : podDraftLoaded ? 'Draft connected to XDrive' : 'Loading saved draft...'}</p>}
<label>Delivery status<select value={podDeliveryStatus} onChange={e=>setPodDeliveryStatus(e.target.value)}><option>Completed Delivery</option><option>Partial Delivery</option><option>Failed Delivery</option><option>Refused</option><option>Left Safe</option></select></label>
<label>Number of Items *<div className="fresh-pod-stepper"><button type="button" onClick={()=>setPodItemCount(String(Math.max(1,(Number(podItemCount)||1)-1)))}>−</button><input type="number" min="1" required value={podItemCount} onChange={e=>setPodItemCount(e.target.value)}/><button type="button" onClick={()=>setPodItemCount(String((Number(podItemCount)||0)+1))}>+</button></div></label>
<label>Weight (kg)<div className="fresh-pod-stepper"><button type="button" onClick={()=>setPodWeight(String(Math.max(0,(Number(podWeight)||0)-1)))}>−</button><input type="number" min="0" step="0.1" value={podWeight} onChange={e=>setPodWeight(e.target.value)}/><button type="button" onClick={()=>setPodWeight(String((Number(podWeight)||0)+1))}>+</button></div></label>
<div><strong>Job Details</strong><p>{requestedVehicle}</p></div>
<label>Driver's Notes<textarea rows={4} maxLength={500} value={notes} onChange={e=>setNotes(e.target.value)}/><small>{notes.length}/500</small></label>
<label>Photo * (required) — {deliveryPhotos.length}/10<input type="file" accept="image/jpeg,image/png" multiple disabled={working||podComplete} onChange={e=>void selectDeliveryPhotos(e)}/></label>
{deliveryPhotos.length>0&&<ul aria-label="Saved POD photos">{deliveryPhotos.map(path=><li key={path}>{decodeURIComponent(path.split("/").pop()??"Photo")} — saved</li>)}</ul>}
<label>Add Document (optional)<input type="file" accept="application/pdf,image/jpeg,image/png" multiple disabled={working||podComplete} onChange={e=>void selectPodDocuments(e)}/></label>
{pendingPodDocuments.length>0&&<ul aria-label="Saved POD documents">{pendingPodDocuments.map(path=><li key={path}>{decodeURIComponent(path.split("/").pop()??"Document")} — saved</li>)}</ul>}
<label>Signature * (required)<canvas ref={signatureRef} width={300} height={120} onMouseDown={startSignature} onMouseMove={drawSignature} onMouseUp={()=>setSigning(false)} onTouchStart={startSignature} onTouchMove={drawSignature} onTouchEnd={()=>setSigning(false)} style={{touchAction:'none',width:'100%',maxWidth:300,border:'1px solid #94a3b8'}}/></label>
<div className="fresh-mobile-booking-actions"><button type="button" onClick={()=>{const next=signatureData();if(next){setSavedSignatureData(next);setPodDraftError('');setMessage('Signature captured. Saving to XDrive draft...');}else setPodDraftError('Please draw your signature before saving.');}}>Save Signature</button><button type="button" onClick={()=>{clearSignature();setSavedSignatureData('');setMessage('Signature cleared.');}}>Clear Signature</button></div>{savedSignatureData&&<p role="status">Signature captured — {podDraftSaving?'saving draft...':podDraftError?'draft save failed':'included in saved POD draft'}.</p>}
<div className="fresh-pod-left-at">
  <label htmlFor="pod-left-at">Left At *</label>
  <p>Tap the location where the goods were actually handed over:</p>
  <div className="fresh-pod-left-at-options" role="group" aria-label="Delivery handover location">
    {['Goods Inwards', 'Reception', 'Recipient', 'Warehouse', 'Loading Bay', 'Delivery Office', 'Authorised Safe Place'].map(option => (
      <button key={option} type="button" aria-pressed={podLeftAt === option}
        className={podLeftAt === option ? 'fresh-pod-left-at-selected' : ''}
        onClick={() => setPodLeftAt(option)}>{option}</button>
    ))}
  </div>
  <label htmlFor="pod-left-at">Other location / exact details</label>
  <input id="pod-left-at" required value={podLeftAt} onChange={e => setPodLeftAt(e.target.value)}
    placeholder="Select above or enter exact location" autoComplete="off" />
  <small>Only select an authorised safe place when delivery instructions permit it. The selected value is saved in the POD draft.</small>
</div>
<label>Delivered On<input type="date" value={podDeliveredOn} onChange={e=>setPodDeliveredOn(e.target.value)}/></label>
<label>Received By (Full Name) *<input required value={recipientName} onChange={e=>setRecipientName(e.target.value)}/></label>
{hardCopyRequired&&<label><input type="checkbox" checked={hardCopyAcknowledged} onChange={e=>setHardCopyAcknowledged(e.target.checked)}/> Hard-copy POD acknowledged</label>}
{!podComplete&&currentStatus==='on_site_delivery'&&<div role="status"><p>Delivery arrival is recorded, but the job has not yet been marked Delivered. Confirm the handover before sending POD.</p>{deliveryPhotos.length===0&&<p>Take at least one delivery photo before confirming the handover.</p>}<button type="button" className="fresh-mobile-booking-primary" disabled={working||deliveryPhotos.length===0} onClick={()=>void moveStatus('delivered')}>{working?'Saving...':'Confirm Delivered'}</button></div>}{!podComplete&&<div role="status" aria-label="POD submission checklist"><strong>Before sending POD</strong><ul><li>{deliveryPhotos.length>0?'✓':'○'} At least one saved delivery photo</li><li>{recipientName.trim()?'✓':'○'} Recipient full name</li><li>{savedSignatureData||job.delivery_signature_data?'✓':'○'} Saved recipient signature</li><li>{podLeftAt.trim()?'✓':'○'} Left At location</li>{hardCopyRequired&&<li>{hardCopyAcknowledged?'✓':'○'} Hard-copy POD acknowledged</li>}</ul>{error&&<p role="alert">POD not sent: {error}</p>}</div>}{!podComplete?<button type="button" className="fresh-mobile-booking-primary fresh-pod-send" disabled={working||!['delivered','completed','invoiced'].includes(currentStatus)} onClick={()=>void completePod()}>{working?'Saving...':'Send POD'}</button>:<p>POD recorded</p>}
{podOnly && (!podComplete ? <button type="button" className="fresh-mobile-booking-primary" disabled={working||podDraftSaving||!podDraftLoaded} onClick={()=>void savePodDraftNow()}>{podDraftSaving?"Saving POD...":"Save POD Draft"}</button> : <p role="status">POD saved and recorded. This completed POD cannot be overwritten.</p>)}
{podComplete&&<button type="button" disabled={working} onClick={()=>void downloadPodPdf()}>Download POD PDF</button>}
</section>}
{!podOnly&&<section className="fresh-mobile-booking-card" aria-label="Delivery closeout and documents"><h2>Delivery closeout &amp; documents</h2><p role="status">{closeoutLabel}</p><dl><dt>Delivery</dt><dd>{['delivered','completed','invoiced'].includes(currentStatus)?'Delivered':'In progress'}</dd><dt>Proof of Delivery</dt><dd>{podComplete?'Recorded and available':'Awaiting completed recipient evidence'}</dd><dt>Invoice</dt><dd>{sheet?.invoices[0]?.id?`${sheet.invoices[0].number??'Recorded invoice'} — ${sheet.invoices[0].status??'Draft'}`:podComplete?'Ready for authorised carrier owner/admin':'Available after POD'}</dd></dl>{podComplete&&!sheet?.invoices[0]?.id&&!canGenerateInvoices&&<p>Invoice generation is managed by the carrier company owner or administrator.</p>}</section>}
    </div>;
  }
  if (ownerWeb) {
  const orderGrid = (<>
<div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Booking / job reference</span><strong>{sheet?.bookingReference ?? job.booking_reference ?? sheet?.reference ?? `XDL-${job.id.slice(0, 8).toUpperCase()}`}</strong><small>Load ID {job.id.slice(0, 8).toUpperCase()}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Booked / awarded</span><strong>{formatDateTime(sheet?.bookedAt)}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Requested vehicle</span><strong>{requestedVehicle}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Allocated vehicle</span><strong>{allocatedVehicleSummary}</strong>{allocatedVehicleDetail && <small>{allocatedVehicleDetail}</small>}</div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Body type</span><strong>Unavailable</strong><small>{sheet?.unavailable.bodyType ?? 'No verified body-type field is available.'}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Subcontracted by</span><strong>{sheet?.bookedBy ?? 'Not supplied'}</strong><small>{[sheet?.memberCode ? `Member ${sheet.memberCode}` : null, sheet?.memberPhone].filter(Boolean).join(' · ')}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Subcontracted to</span><strong>{carrierIdentity}</strong><small>Company name is not separately returned by the current driver-authorised sheet.</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Assigned driver</span><strong>{sheet?.driverName ?? 'Driver name not supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Agreed rate</span><strong>{money(sheet?.agreedRate, sheet?.currency ?? job.currency)}</strong><small>{sheet?.commercialSnapshotAvailable ? 'Commercial agreement snapshot available' : 'Accepted bid / job source; no commercial agreement snapshot'}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Extras</span><strong>Unavailable</strong><small>{sheet?.unavailable.extras ?? 'No immutable extras snapshot is available.'}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Payment terms</span><strong>{sheet?.paymentTerms ?? 'Historical terms unavailable'}</strong><small>{sheet?.paymentDueDays != null ? `${sheet.paymentDueDays} day(s)` : sheet?.commercialSnapshotAvailable ? 'Agreement snapshot' : 'No payment-term snapshot metadata supplied'}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Hard-copy POD</span><strong>{sheet?.hardCopyPod ?? 'No separate hard-copy requirement supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Customer reference</span><strong>{sheet?.customerReference ?? job.customer_reference ?? 'Not supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>PO number</span><strong>{sheet?.purchaseOrderNumber ?? job.purchase_order_number ?? 'Not supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Customer / load</span><strong>{sheet?.customerName ?? job.client_name ?? 'Not supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Distance</span><strong>{sheet?.distanceMiles != null ? `${sheet.distanceMiles} miles` : job.job_distance_miles != null ? `${job.job_distance_miles} miles` : 'Not supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Freight</span><strong>{vehicleName(sheet?.cargo.type ?? job.cargo_type)}</strong><small>{[sheet?.cargo.weightKg != null ? `${sheet.cargo.weightKg} kg` : null, sheet?.cargo.pallets != null ? `${sheet.cargo.pallets} pallet(s)` : null].filter(Boolean).join(' · ') || 'Weight / pallet count not supplied'}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Dimensions</span><strong>{cargoDimensions}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Cargo value</span><strong>{money(sheet?.cargo.cargoValueGbp, sheet?.currency ?? job.currency)}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Pallet / stackable</span><strong>{sheet?.cargo.palletType ?? 'Not supplied'}</strong><small>{sheet?.cargo.stackable == null ? 'Stackability not supplied' : sheet.cargo.stackable ? 'Stackable' : 'Not stackable'}</small></div>
        </div>
</>);
  const bookingNoteBlock = (<>
{bookingNotes.length > 0 && (
          <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
            <strong>Notes &amp; Details</strong>
            {bookingNotes.map(([label, value]) => <span key={label}><b>{label}:</b> {value}</span>)}
          </div>
        )}
</>);
  const stopBlock = multiStopsReady && multiStops.length > 0 ? <FleetBookingStops stops={multiStops}/> : (<>
<div className="grid gap-3 md:grid-cols-2">
          <section className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"><strong>Pickup</strong><span>{formatDateTime(sheet?.pickup.dateTime ?? job.pickup_datetime)}{sheet?.pickup.slot ? ` · ${sheet.pickup.slot}` : ''}</span></div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Address</span><strong>{ownerWeb ? ownerJobAddress(sheet?.pickup.address ?? job.pickup_location, sheet?.pickup.postcode ?? job.pickup_postcode) : ([sheet?.pickup.address ?? job.pickup_location, sheet?.pickup.postcode ?? job.pickup_postcode].filter(Boolean).join(', ') || 'Not supplied')}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Company</span><strong>Not separately supplied</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Contact</span><strong>{sheet?.pickup.contactName ?? job.collection_contact_name ?? 'Not supplied'}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Phone</span><strong>{sheet?.pickup.contactPhone ?? job.collection_contact_phone ?? 'Not supplied'}</strong></div>
              {sheet?.pickup.notes && <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Pickup notes</span><strong>{sheet.pickup.notes}</strong></div>}
            </div>
          </section>
          <section className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"><strong>Delivery</strong><span>{formatDateTime(sheet?.delivery.dateTime ?? job.delivery_datetime)}{sheet?.delivery.slot ? ` · ${sheet.delivery.slot}` : ''}</span></div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Address</span><strong>{ownerWeb ? ownerJobAddress(sheet?.delivery.address ?? job.delivery_location, sheet?.delivery.postcode ?? job.delivery_postcode) : ([sheet?.delivery.address ?? job.delivery_location, sheet?.delivery.postcode ?? job.delivery_postcode].filter(Boolean).join(', ') || 'Not supplied')}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Company</span><strong>Not separately supplied</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Contact</span><strong>{sheet?.delivery.contactName ?? job.delivery_contact_name ?? 'Not supplied'}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Phone</span><strong>{sheet?.delivery.contactPhone ?? job.delivery_contact_phone ?? 'Not supplied'}</strong></div>
              {sheet?.delivery.notes && <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivery notes</span><strong>{sheet.delivery.notes}</strong></div>}
            </div>
          </section>
        </div>
</>);
  const instructionsBlock = (<>
{(sheet?.requirements.length || stopInstructions.length || paperworkInstructions.length || sheet?.hardCopyPod) ? (
          <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
            <strong>Working &amp; paperwork instructions</strong>
            {sheet?.requirements.map((instruction) => <span key={`req-${instruction}`}>{instruction}</span>)}
            {stopInstructions.map((instruction) => <span key={`stop-${instruction}`}>{instruction}</span>)}
            {paperworkInstructions.map((instruction) => <span key={`paper-${instruction}`}>Paperwork: {instruction}</span>)}
            {sheet?.hardCopyPod && <span>POD: {sheet.hardCopyPod}</span>}
          </div>
        ) : null}

        <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
          <strong>Booking footer / working instructions</strong>
          <span>{sheet?.unavailable.bookingFooter ?? 'No historical booking-footer snapshot is available.'}</span>
        </div>
</>);
  const collectionForm = (<>
{(currentStatus === 'on_site_pickup' || currentStatus === 'loaded') && (
            <OriginalPanel title="Collection evidence" description="Attach 1–10 verified loading photos. Take a photo or select several saved images in one action.">
              <input ref={collectionCameraInput} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={selectCollectionPhotos} />
              <input ref={collectionGalleryInput} type="file" accept="image/jpeg,image/png" multiple hidden onChange={selectCollectionPhotos} />
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <StatusBadge value={collectionPhotos.length ? `${collectionPhotos.length} photo${collectionPhotos.length === 1 ? '' : 's'} ready` : 'Photo optional'} tone={collectionPhotos.length ? 'green' : 'orange'} />
                <ActionButton tone="secondary" disabled={working || collectionPhotos.length >= 10} onClick={() => collectionCameraInput.current?.click()}>Take photo</ActionButton>
                <ActionButton tone="secondary" disabled={working || collectionPhotos.length >= 10} onClick={() => collectionGalleryInput.current?.click()}>Add photos</ActionButton>
              </div>
              {collectionPhotos.length > 0 && <div style={{ marginTop: 6, color: '#64748b', fontSize: 11 }}>Verified collection evidence: {collectionPhotos.length}/10 photos.</div>}
            </OriginalPanel>
          )}
</>);
  const deliveryForm = (<>
{(currentStatus === 'on_site_delivery' || (currentStatus === 'delivered' && !podComplete)) && (
            <OriginalPanel
              title={currentStatus === 'delivered' ? 'Complete Proof of Delivery (POD)' : 'Delivery evidence'}
              description={currentStatus === 'delivered'
                ? 'POD is mandatory for every job. Confirm the recipient, evidence and signature before invoice creation.'
                : 'Photo, recipient name and signature are all required before marking the job Delivered.'}
            >
              <input ref={deliveryInput} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={selectDeliveryPhotos} />
               <input ref={deliveryGalleryInput} type="file" accept="image/jpeg,image/png" multiple hidden onChange={selectDeliveryPhotos} />
              <div style={{ display: 'grid', gap: 7 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <StatusBadge value="POD required" tone="orange" />
                  <StatusBadge value={deliveryPhotos.length ? `${deliveryPhotos.length} delivery photo${deliveryPhotos.length === 1 ? '' : 's'}` : 'Delivery photo missing'} tone={deliveryPhotos.length ? 'green' : 'orange'} />
                  {hasStoredSignature(job.delivery_signature_data) ? <StatusBadge value="Drawn signature recorded" tone="green" /> : null}
                </div>
                <ActionButton tone="secondary" disabled={working || deliveryPhotos.length >= 10} onClick={() => deliveryInput.current?.click()}>Take photo ({deliveryPhotos.length}/10)</ActionButton>
                 <ActionButton tone="secondary" disabled={working || deliveryPhotos.length >= 10} onClick={() => deliveryGalleryInput.current?.click()}>Attach saved photos</ActionButton>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                  <label className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivered on</span><input type="date" value={podDeliveredOn} onChange={(event) => setPodDeliveredOn(event.target.value)} style={inputStyle} /></label>
                  <label className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivery status</span><select value={podDeliveryStatus} onChange={(event) => setPodDeliveryStatus(event.target.value)} style={inputStyle}><option>Completed Delivery</option><option>Partial Delivery</option><option>Failed Delivery</option><option>Refused</option><option>Left Safe</option></select></label>
                  <label className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>No. of items</span><input type="number" min="0" value={podItemCount} onChange={(event) => setPodItemCount(event.target.value)} style={inputStyle} /></label>
                  <label className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Left at</span><input value={podLeftAt} onChange={(event) => setPodLeftAt(event.target.value)} placeholder="Goods inwards / reception / safe place" style={inputStyle} /></label>
                </div>
                <label className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Recipient full name (required)</span><input value={recipientName} onChange={(event) => setRecipientName(event.target.value)} placeholder="Recipient full name" style={inputStyle} /></label>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm">
                  <label htmlFor="driver-pod-recipient-signature">Recipient signature (required)</label>
                  <small>Ask the recipient to sign inside the white box using a finger, stylus or mouse.</small>
                  <canvas id="driver-pod-recipient-signature" ref={signatureRef} role="img" aria-label="Recipient signature drawing area" width={500} height={150} onMouseDown={startSignature} onMouseMove={drawSignature} onMouseUp={finishWebSignature} onMouseLeave={() => {if (signing) finishWebSignature();}} onTouchStart={startSignature} onTouchMove={drawSignature} onTouchEnd={finishWebSignature} style={{ width: '100%', height: 150, border: '1px solid #94a3b8', borderRadius: 4, background: '#fff', touchAction: 'none' }} />
                  <ActionButton tone="secondary" onClick={clearSignature}>Clear new signature</ActionButton>
                </div>
                {hardCopyRequired && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700 }}>
                    <input type="checkbox" checked={hardCopyAcknowledged} onChange={(event) => setHardCopyAcknowledged(event.target.checked)} />
                    Hard-copy POD requirement completed
                  </label>
                )}
                {ownerWeb && error && <AlertBanner tone="danger">{error}</AlertBanner>}
                {ownerWeb && <p role="status" className="text-xs text-muted-foreground">{savedSignatureData ? (podDraftSaving ? 'Signature captured · saving draft…' : podDraftError ? 'Signature captured · draft save failed' : 'Signature captured · changes sync automatically') : 'Draw the signature or use verified existing evidence.'}</p>}
                {currentStatus === 'delivered' && (
                  <ActionButton tone="success" disabled={working} onClick={() => void completePod()}>
                    {working ? 'Saving POD…' : 'Complete POD'}
                  </ActionButton>
                )}
              </div>
            </OriginalPanel>
          )}
</>);
  const replayPanel = (<>
<div id="journey-replay"><OriginalPanel title="Journey Replay" description="GPS route, tracked distance, speed evidence and lifecycle events for this assigned job."><WorkspaceJobReplay jobId={jobId} /></OriginalPanel></div>
</>);
  const notesPanel = (<>
<OriginalPanel title={podDraftActive&&!podComplete?"Delivery / POD notes":"Recorded operational notes"} description={podDraftActive&&!podComplete?"These notes are part of the delivery evidence, not private company notes.":"Recorded notes are shown without changing the awarded Order confirmation."}>{(podDraftActive&&!podComplete||['on_site_pickup','loaded'].includes(currentStatus))?<textarea aria-label="Operational evidence notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={5} placeholder="Loading condition, waiting time, access issue or delivery note" style={{ ...inputStyle, resize: 'vertical' }} />:<p style={{whiteSpace:"pre-wrap"}}>{sheet?.driverNotes??job.driver_notes??"No recorded driver notes."}</p>}</OriginalPanel>
</>);
  const financePanel = (<>
<OriginalPanel title="POD and invoice" description="POD is mandatory for every job. Invoice creation is available only after POD is complete.">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>POD required</span><strong>Yes</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>POD status</span><strong>{podComplete ? 'Complete' : 'Pending'}</strong><small>{job.pod_generated_at ? formatDateTime(job.pod_generated_at) : 'Complete POD after delivery'}</small></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivery photos</span><strong>{deliveryPhotos.length}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>{podComplete?'Recipient':'Recipient (draft)'}</span><strong>{(podComplete?job.client_signature_name:recipientName)||'Not captured'}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Hard-copy POD</span><strong>{hardCopyRequired ? 'Required' : 'No additional hard-copy requirement'}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Invoice</span><strong>{sheet?.invoices[0]?.number ?? (podComplete ? 'Ready to create' : 'Locked until POD')}</strong><small>{sheet?.invoices[0]?.paymentStatus ?? sheet?.invoices[0]?.status ?? (podComplete ? 'POD complete' : 'POD pending')}</small></div>
            </div>
            {podComplete && <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 8 }}>
              <ActionButton tone="secondary" onClick={() => void openPodDetails()}>View POD</ActionButton>
              {sheet?.invoices[0]?.id ? <ActionButton tone="primary" onClick={() => router.push(`/driver/finance/invoices/${sheet.invoices[0].id}`)}>View Invoice</ActionButton> : canGenerateInvoices ? <ActionButton tone="primary" disabled={working} onClick={() => void createInvoice()}>{working ? 'Creating...' : 'Create Invoice'}</ActionButton> : null}
            </div>}
          </OriginalPanel>
</>);
  const podDetailsPanel = (<>
{podComplete && showPodDetails && (
            <OriginalPanel title="Proof of Delivery" description="Recorded delivery confirmation and POD evidence for this job.">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Received by</span><strong>{sheet?.pod.receiverName ?? job.client_signature_name ?? 'Not captured'}</strong></div>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivered on</span><strong>{sheet?.pod.deliveredOn ?? formatDateTime(job.pod_generated_at)}</strong></div>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivery status</span><strong>{sheet?.pod.deliveryStatus ?? 'Not recorded'}</strong></div>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Left at</span><strong>{sheet?.pod.leftAt ?? 'Not recorded'}</strong></div>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>No. of items</span><strong>{sheet?.pod.itemCount ?? 'Not recorded'}</strong></div>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>POD completed</span><strong>{formatDateTime(sheet?.pod.generatedAt ?? job.pod_generated_at)}</strong></div>
              </div>
              {sheet?.pod.notes && <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm"><strong>Delivery notes</strong><span>{sheet.pod.notes}</span></div>}
              {((sheet?.pod.signatureData ?? (typeof job.delivery_signature_data === 'string' ? job.delivery_signature_data : null))?.startsWith('data:image/')) && <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm"><strong>Recipient signature</strong><img src={sheet?.pod.signatureData ?? String(job.delivery_signature_data)} alt="Recipient signature" style={{ maxWidth: 320, maxHeight: 120, border: '1px solid #cbd5e1', background: '#fff' }} /></div>}
              {ownerWeb ? <OwnerDriverPodFiles key={job.id} jobId={job.id} photoPaths={deliveryPhotos} authHeader={authHeader}/> : <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm"><strong>POD files</strong>{podPhotoUrls.length ? podPhotoUrls.map((url, index) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">Delivery photo {index + 1}</a>) : <span>{sheet?.pod.photoCount ? `${sheet.pod.photoCount} delivery photo(s) recorded` : 'No delivery photo links available'}</span>}</div>}
              <div className="flex flex-wrap items-center gap-2"><ActionButton tone="secondary" onClick={() => setShowPodDetails(false)}>Close POD</ActionButton></div>
            </OriginalPanel>
          )}
</>);
    const pickupAddress = ownerJobAddress(sheet?.pickup.address ?? job.pickup_location, sheet?.pickup.postcode ?? job.pickup_postcode);
    const deliveryAddress = ownerJobAddress(sheet?.delivery.address ?? job.delivery_location, sheet?.delivery.postcode ?? job.delivery_postcode);
    const recordedRecipient = job.client_signature_name?.trim();
    const draftRecipient = recipientName.trim();
    const recipientConflict = !podComplete && Boolean(recordedRecipient && draftRecipient && recordedRecipient.toLowerCase()!==draftRecipient.toLowerCase());
    const pendingStops = deliveredStage && multiStopsReady && webStopFinalization?.kind!=='direct' && multiStops.some(stop=>stop.status==='pending');
    const currentDraftSnapshot = JSON.stringify({recipientName,leftAt:podLeftAt,deliveryStatus:podDeliveryStatus,itemCount:podItemCount,weight:podWeight,deliveredOn:podDeliveredOn,notes,signatureData:savedSignatureData,hardCopyAcknowledged,photoUris:pendingPodPhotos,documentUris:pendingPodDocuments});
    const draftRefreshBlocked=podDraftActive&&!podAlreadyComplete&&(!podDraftLoaded||podDraftSaving||Boolean(ownerHydratedSnapshot.current&&ownerHydratedSnapshot.current!==currentDraftSnapshot));
    const jump = (tab: OwnerJobTab) => {
      setOwnerTab(tab);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('.hercules-original-surface [data-job-panel="'+tab+'"]')?.focus());
    };
    const viewPod = () => {openPodDetails();jump('pod');};
    const nextWebStop=multiStopsReady&&webStopFinalization?.kind==='multi_stop'?multiStops.find(stop=>!['completed','skipped'].includes(stop.status)):undefined;
    const stopExecutionAvailable=Boolean(nextWebStop&&['on_my_way','on_site_pickup','loaded','in_transit','on_site_delivery'].includes(currentStatus));
    const focusDelivery = currentStatus === 'on_site_delivery' && nextStatus === 'delivered';
    const focusCollection = currentStatus === 'on_site_pickup' && nextStatus === 'loaded';
    const lifecycleAction = canShowLifecycleAction && nextStatus && nextLabel
      ? <ActionButton tone="success" disabled={working} onClick={() => {
          if (focusDelivery && nextWebStop) jump('route');
          else if (focusCollection || focusDelivery) jump('pod');
          else void moveStatus(nextStatus);
        }}>{working ? 'Saving…' : focusCollection ? 'Collection evidence' : focusDelivery ? (nextWebStop?'Complete route stops':'Delivery evidence') : nextLabel}</ActionButton> : null;
    const footerLifecycle = (focusDelivery || focusCollection) && !(focusDelivery&&nextWebStop) && nextStatus && nextLabel && canShowLifecycleAction
      ? <ActionButton tone="success" disabled={working} onClick={() => void moveStatus(nextStatus)}>{working ? 'Saving…' : nextLabel}</ActionButton> : null;
    const primary = currentStatus === 'delivered' && !podComplete
      ? <ActionButton tone="primary" onClick={() => jump('pod')}>Complete POD</ActionButton>
      : lifecycleAction || (podComplete && !invoiceRecorded && canGenerateInvoices
        ? <ActionButton tone="primary" disabled={working} onClick={() => void createInvoice()}>{working ? 'Creating…' : 'Create Invoice'}</ActionButton>
        : podComplete ? <ActionButton tone="primary" onClick={viewPod}>View POD</ActionButton> : null);
    const stopExecution=webStopFinalization?.kind==='multi_stop'?<OriginalPanel title="Sequential stop execution" description="Each contractual stop must be completed in sequence. Complete each stop with verified photographs and a recipient signature. Final booking POD remains separate."><div className="flex flex-wrap gap-2"><strong>{multiStops.filter(stop=>['completed','skipped'].includes(stop.status)).length} / {multiStops.length} terminal stops</strong><ActionButton tone="secondary" disabled={working||draftRefreshBlocked} onClick={()=>void loadJob()}>Refresh stops</ActionButton></div>{nextWebStop&&stopExecutionAvailable?<div className="rounded-lg border p-3"><h3>{nextWebStop.type==='collection'?'Collection':'Delivery'} stop {nextWebStop.sequence}</h3><FleetStopFacts stop={nextWebStop}/><a href={mapsUrl(nextWebStop.address,null)} target="_blank" rel="noopener noreferrer">Navigate to stop</a>{nextWebStop.status==='pending'?<ActionButton tone="primary" disabled={working} onClick={()=>void updateMultiStop(nextWebStop.id,'arrived')}>On Site at Stop</ActionButton>:nextWebStop.status==='arrived'?<><ActionButton tone="secondary" disabled={working} onClick={()=>void recoverOwnerStopPhotos(nextWebStop.id)}>Recover saved stop photographs</ActionButton>{stopEvidenceError&&<AlertBanner tone="warning">{stopEvidenceError}</AlertBanner>}<label>Stop photograph (JPEG / PNG, max 10 MB)<input type="file" accept="image/jpeg,image/png" disabled={working||stopEvidenceVerified!==nextWebStop.id||(stopPhotoPaths[nextWebStop.id]?.length??0)>=10} onChange={event=>{const file=event.currentTarget.files?.[0];if(file)void uploadStopCollectionPhoto(nextWebStop.id,file,nextWebStop.type==='collection'?'collection':'delivery');event.currentTarget.value='';}}/></label><p>{stopPhotoPaths[nextWebStop.id]?.length??0} verified photo(s). Recover saved photographs before adding or completing evidence.</p><OwnerStopSignatureForm key={nextWebStop.id} disabled={working||stopEvidenceVerified!==nextWebStop.id||!stopPhotoPaths[nextWebStop.id]?.length} onComplete={signature=>void updateMultiStop(nextWebStop.id,'completed',stopPhotoPaths[nextWebStop.id],signature)}/></>:<p>Stop status requires verification.</p>}</div>:nextWebStop?<p>Stop actions are not available at the current job stage.</p>:<p>All contractual stops are terminal. Final job delivery and POD still follow existing validation.</p>}</OriginalPanel>:null;
    const stopCards = <div className="grid gap-3 md:grid-cols-2">
      {[{label:'Collection',address:pickupAddress,time:formatDateTime(sheet?.pickup.dateTime??job.pickup_datetime),slot:sheet?.pickup.slot,contact:sheet?.pickup.contactName??job.collection_contact_name,phone:sheet?.pickup.contactPhone??job.collection_contact_phone,notes:sheet?.pickup.notes,raw:sheet?.pickup.address??job.pickup_location,postcode:sheet?.pickup.postcode??job.pickup_postcode},
        {label:'Delivery',address:deliveryAddress,time:formatDateTime(sheet?.delivery.dateTime??job.delivery_datetime),slot:sheet?.delivery.slot,contact:sheet?.delivery.contactName??job.delivery_contact_name,phone:sheet?.delivery.contactPhone??job.delivery_contact_phone,notes:sheet?.delivery.notes,raw:sheet?.delivery.address??job.delivery_location,postcode:sheet?.delivery.postcode??job.delivery_postcode}].map(stop=>
        <article className="rounded-lg border p-3" key={stop.label}><h3>{stop.label}</h3><p>{stop.address}</p><p className="text-xs text-muted-foreground"><strong>Scheduled:</strong> {stop.time}</p>{stop.slot&&<p className="text-xs text-muted-foreground"><strong>Booked slot (as supplied):</strong> {stop.slot}</p>}
        <p>Contact: {stop.contact||'Not supplied'}</p><p>Phone: {stop.phone||'Not supplied'}</p>{stop.notes && <p><strong>Instructions:</strong> {stop.notes}</p>}
        {stop.raw && <a href={mapsUrl(stop.raw,stop.postcode)} target="_blank" rel="noopener noreferrer">Open map</a>}</article>)}
    </div>;
    const historyList = <OriginalPanel title="Operational timeline" description="Complete recorded job history, including status reversals.">
      {timelineRows.length ? <ol className="space-y-4 border-l pl-5">{timelineRows.map(([event,time,detail],i)=><li key={i}><span className="size-2.5 shrink-0 rounded-full bg-primary" aria-hidden="true"/><div><strong>{event}</strong><p>{detail}</p></div><time>{time}</time></li>)}</ol> : <EmptyState title="No recorded history"/>}
    </OriginalPanel>;
    const header = <>
      <OriginalPageHeader eyebrow="My Jobs / Job Details" title={ownerJobArea(pickupAddress,sheet?.pickup.postcode??job.pickup_postcode)+' to '+ownerJobArea(deliveryAddress,sheet?.delivery.postcode??job.delivery_postcode)}
        description={'Load '+(sheet?.reference??('XDL-'+job.id.slice(0,8).toUpperCase()))+' · '+(sheet?.driverName??'Driver name not supplied')}
        meta={<StatusBadge value={statusLabel[currentStatus]??currentStatus} tone={currentStatus==='cancelled'?'red':deliveredStage?'green':'blue'}/>}
        actions={<><ActionButton tone="secondary" onClick={()=>router.push('/driver/jobs')}>Back to My Jobs</ActionButton><ActionButton tone="secondary" disabled={working||draftRefreshBlocked} onClick={()=>void loadJob()}>Refresh</ActionButton></>}
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[
        ['Agreed rate',money(sheet?.agreedRate,sheet?.currency??job.currency)],
        ['Payment terms',sheet?.paymentTerms??'Historical terms unavailable'],
        ['Requested vehicle',requestedVehicle],['Closeout',closeoutLabel]
      ].map(([label,value])=><div key={label} className="flex min-w-0 flex-col gap-1 rounded-lg border bg-muted/30 p-3"><small className="text-xs text-muted-foreground">{label}</small><strong className="break-words text-sm font-medium">{value}</strong></div>)}</div>
      <div className="flex flex-wrap items-center gap-2">{primary}
        {podComplete && !invoiceRecorded && !canGenerateInvoices && <StatusBadge value="POD complete · invoice ready for owner/admin" tone="green"/>}
        <ActionButton tone="secondary" onClick={()=>jump('route')}>Route & tracking</ActionButton>
        <a href={routeMapUrl(job)} target="_blank" rel="noopener noreferrer">Open route map</a>
        <ActionButton tone="secondary" onClick={()=>{setOwnerTab('route');requestAnimationFrame(()=>document.getElementById('journey-replay')?.scrollIntoView({behavior:'smooth',block:'start'}));}}>Journey Replay</ActionButton>
        {navigationStage && navigationAddress && <><a href={mapsUrl(navigationAddress,navigationPostcode)} target="_blank" rel="noopener noreferrer">Google Maps</a><a href={wazeUrl(navigationAddress,navigationPostcode)} target="_blank" rel="noopener noreferrer">Waze</a></>}
        {sheet?.memberPhone && <a href={'tel:'+sheet.memberPhone.replace(/\s+/g,'')}>Call Member</a>}
        {sheet?.invoices[0]?.id && <ActionButton tone="secondary" onClick={()=>router.push('/driver/finance/invoices/'+sheet.invoices[0].id)}>View Invoice</ActionButton>}
      </div>
    </>;
    return <div className="hercules-original-surface" data-hercules-owner-driver-job key={job.id}><OriginalPageContainer>{header}
      {<div aria-live="polite">{error&&<AlertBanner tone="danger">{error}</AlertBanner>}{message&&<AlertBanner tone="success">{message}</AlertBanner>}{sheet?.partial&&<AlertBanner tone="warning">Part of the awarded booking could not be enriched. Verified values are shown; missing values remain unavailable.</AlertBanner>}{recipientConflict&&<AlertBanner tone="warning">POD draft recipient differs from the recorded delivery recipient. Verify the original evidence before completing POD.</AlertBanner>}</div>}
      {(() => { const panels: Record<OwnerJobTab, React.ReactNode> = {
        overview:<><OriginalPanel title="Collection & delivery" description="Verified addresses, schedule and operational contacts." bodyClassName="space-y-3 p-4">{multiStopsReady&&multiStops.length>0?<FleetBookingStops stops={multiStops}/>:stopCards}</OriginalPanel>
          <div className="grid gap-4 md:grid-cols-2"><OriginalPanel title="Freight & vehicle"><div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{[
            ['Cargo',vehicleName(sheet?.cargo.type??job.cargo_type)],['Weight',sheet?.cargo.weightKg!=null?sheet.cargo.weightKg+' kg':'Not supplied'],
            ['Pallets',sheet?.cargo.pallets??'Not supplied'],['Dimensions',cargoDimensions],['Allocated vehicle',allocatedVehicleSummary],['Distance',sheet?.distanceMiles!=null?sheet.distanceMiles+' miles':job.job_distance_miles!=null?job.job_distance_miles+' miles':'Not supplied']
          ].map(([label,value])=><div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
          <ActionButton tone="secondary" onClick={()=>jump('booking')}>Full booking details</ActionButton></OriginalPanel>
          <OriginalPanel title="Proof of Delivery & finance"><div className="grid grid-cols-2 gap-3 lg:grid-cols-3"><div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>POD</span><strong>{podComplete?'Complete':'Outstanding'}</strong></div><div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivery photographs</span><strong>{deliveryPhotos.length}</strong></div><div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>{podComplete?'Recipient':'Recipient (draft)'}</span><strong>{(podComplete?job.client_signature_name:recipientName)||'Not captured'}</strong></div><div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivery date</span><strong>{formatDateOnly(podComplete?sheet?.pod.deliveredOn:podDeliveredOn)??'Not recorded'}</strong></div><div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Signature</span><strong>{hasStoredSignature(job.delivery_signature_data)?'Recorded':savedSignatureData?'Captured in draft':'Not recorded'}</strong></div><div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Invoice</span><strong>{sheet?.invoices[0]?.number??(podComplete?'Ready to create':'Locked until POD')}</strong></div></div>
          <div className="flex flex-wrap gap-2"><ActionButton tone="secondary" onClick={podComplete?viewPod:()=>jump('pod')}>Open POD</ActionButton><ActionButton tone="secondary" onClick={()=>jump('finance')}>Finance</ActionButton></div></OriginalPanel></div>
          <OriginalPanel title="Operational instructions">{bookingNoteBlock}{instructionsBlock}</OriginalPanel></>,
        booking:<><OriginalPanel title="Booking confirmation" description="Awarded booking terms and job-specific information.">{orderGrid}</OriginalPanel><OriginalPanel title="Collection & delivery details" bodyClassName="space-y-3 p-4">{stopBlock}</OriginalPanel>
          {loadSections.filter(s=>s.title!=='Documents').map(s=><OriginalPanel key={s.title} title={s.title}><div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{s.items.map(item=><div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm" key={s.title+'-'+item.label}><span>{item.label}</span><strong>{item.value}</strong></div>)}</div></OriginalPanel>)}
          <OriginalPanel title="Working instructions">{bookingNoteBlock}{instructionsBlock}</OriginalPanel>{(!podDraftActive||podComplete)&&!['on_site_pickup','loaded'].includes(currentStatus)&&notesPanel}</>,
        route:<><OriginalPanel title="Route and navigation" bodyClassName="space-y-3 p-4">{!multiStopsReady&&<AlertBanner tone="warning">Stop records could not be verified. Refresh before completing the POD.</AlertBanner>}{webStopFinalization?.kind==='direct'&&<p className="text-xs text-muted-foreground">Direct booking · Collection and delivery follow the job lifecycle. Individual stop completion is not required.</p>}{pendingStops&&<AlertBanner tone="warning">Job is delivered, but individual stop records are still pending. Historical stop data has not been amended.</AlertBanner>}{multiStopsReady&&multiStops.length>0?<FleetBookingStops stops={multiStops}/>:stopCards}{multiStops.length>0&&<ol className="space-y-4 border-l pl-5">{multiStops.map(stop=><li key={stop.id} className="flex min-w-0 items-start gap-3"><span className="mt-1 size-2.5 shrink-0 rounded-full bg-primary"/><div className="min-w-0 flex-1 break-words text-sm"><strong>{stop.sequence} · {stop.type}</strong><p>{stop.address}</p></div><span className="shrink-0 text-xs text-muted-foreground">{webStopFinalization?.kind==='direct'&&stop.status==='pending'?'Not tracked separately':stop.status}</span></li>)}</ol>}</OriginalPanel>
          {stopExecution}{ownerTab==='route'&&<>{replayPanel}<JobLiveTrackingPanel jobId={job.id}/></>}</>,
        pod:<>{collectionForm}{deliveryForm}{footerLifecycle}
          {['on_site_pickup','loaded'].includes(currentStatus)&&notesPanel}{podDraftActive&&!podComplete&&<><OriginalPanel title="POD draft">{podDraftError?<AlertBanner tone="danger">{podDraftError}</AlertBanner>:<p role="status">{podDraftSaving?'Saving draft…':podDraftLoaded?'Draft storage connected':'Checking saved draft…'}</p>}</OriginalPanel>{notesPanel}</>}
          {podComplete?<>{podDetailsPanel}{!showPodDetails&&<OriginalPanel title="Recorded Proof of Delivery"><ActionButton tone="secondary" onClick={viewPod}>View POD evidence</ActionButton></OriginalPanel>}</>:!['on_site_pickup','loaded','on_site_delivery','delivered'].includes(currentStatus)?<OriginalPanel title="Proof of Delivery"><EmptyState title="Delivery evidence is not yet available. Complete the required job stages first."/></OriginalPanel>:null}</>,
        documents:<>{ownerTab==='documents'&&<OriginalPanel title="Documents" description="Verified booking document register and secure file access."><OwnerJobDocuments key={job.id} jobId={job.id}/></OriginalPanel>}{loadSections.filter(s=>s.title==='Documents').map(s=><OriginalPanel key={s.title} title="Requested documents"><div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{s.items.map(item=><div key={item.label} className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>{item.label}</span><strong>{item.value}</strong></div>)}</div></OriginalPanel>)}</>,
        finance:<><OriginalPanel title="Commercial terms"><div className="grid grid-cols-2 gap-3 lg:grid-cols-3"><div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Agreed rate</span><strong>{money(sheet?.agreedRate,sheet?.currency??job.currency)}</strong></div><div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Payment terms</span><strong>{sheet?.paymentTerms??'Historical terms unavailable'}</strong></div><div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Extras</span><strong>Unavailable</strong><small>{sheet?.unavailable.extras??'No immutable extras snapshot is available.'}</small></div></div></OriginalPanel>{financePanel}</>,
        history:historyList,
      }; const sections = Object.keys(panels) as OwnerJobTab[]; return <Tabs value={ownerTab} onValueChange={value=>setOwnerTab(value as OwnerJobTab)} className="gap-0"><TabsList aria-label="Job details" variant="line" className="flex w-full flex-wrap h-auto border-b">{sections.map(key=><TabsTrigger key={key} value={key}>{({overview:"Overview",booking:"Booking",route:"Route & tracking",pod:"POD",documents:"Documents",finance:"Finance",history:"History"})[key]}{key==="history" && <span>{timelineRows.length}</span>}{key==="pod" && deliveredStage && !podComplete && <span aria-label="POD outstanding">!</span>}</TabsTrigger>)}</TabsList>{sections.map(key=><TabsContent key={key} value={key} forceMount hidden={ownerTab!==key} data-job-panel={key} className="space-y-5 p-5">{panels[key]}</TabsContent>)}</Tabs>; })()}</OriginalPageContainer></div>
  }


  return (
    <div className="hercules-original-surface" data-hercules-company-driver-job><OriginalPageContainer>
      <OriginalPageHeader
        eyebrow="Marketplace job"
        title={`${job.pickup_location ?? job.pickup_postcode ?? 'Collection'} → ${job.delivery_location ?? job.delivery_postcode ?? 'Delivery'}`}
        description={`Load ${sheet?.reference ?? `XDL-${job.id.slice(0, 8).toUpperCase()}`} · ${statusLabel[currentStatus] ?? currentStatus}`}
      />

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}
      {message && <AlertBanner tone="success">{message}</AlertBanner>}
      {sheet?.partial && <AlertBanner tone="warning">Part of the awarded booking could not be enriched. Verified values are shown and missing values remain explicitly unavailable.</AlertBanner>}

      <div className="flex flex-wrap justify-end gap-2" style={{ justifyContent: 'flex-end', marginBottom: 6 }}>
        <span className="flex flex-wrap gap-2">
          <ActionButton tone="secondary" onClick={() => router.push(mobilePwa ? '/driver/official-pwa-live' : '/driver/jobs')}>← Back</ActionButton>
          <ActionButton tone="secondary" onClick={() => void loadJob()}>Refresh</ActionButton>
        </span>
      </div>

      <OriginalPanel title="Order" description="Awarded booking confirmation and operational instructions from the driver-authorised job sheet.">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Booking / job reference</span><strong>{sheet?.bookingReference ?? job.booking_reference ?? sheet?.reference ?? `XDL-${job.id.slice(0, 8).toUpperCase()}`}</strong><small>Load ID {job.id.slice(0, 8).toUpperCase()}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Booked / awarded</span><strong>{formatDateTime(sheet?.bookedAt)}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Requested vehicle</span><strong>{requestedVehicle}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Allocated vehicle</span><strong>{allocatedVehicleSummary}</strong>{allocatedVehicleDetail && <small>{allocatedVehicleDetail}</small>}</div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Body type</span><strong>Unavailable</strong><small>{sheet?.unavailable.bodyType ?? 'No verified body-type field is available.'}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Subcontracted by</span><strong>{sheet?.bookedBy ?? 'Not supplied'}</strong><small>{[sheet?.memberCode ? `Member ${sheet.memberCode}` : null, sheet?.memberPhone].filter(Boolean).join(' · ')}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Subcontracted to</span><strong>{carrierIdentity}</strong><small>Company name is not separately returned by the current driver-authorised sheet.</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Assigned driver</span><strong>{sheet?.driverName ?? 'Driver name not supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Agreed rate</span><strong>{money(sheet?.agreedRate, sheet?.currency ?? job.currency)}</strong><small>{sheet?.commercialSnapshotAvailable ? 'Commercial agreement snapshot available' : 'Accepted bid / job source; no commercial agreement snapshot'}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Extras</span><strong>Unavailable</strong><small>{sheet?.unavailable.extras ?? 'No immutable extras snapshot is available.'}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Payment terms</span><strong>{sheet?.paymentTerms ?? 'Historical terms unavailable'}</strong><small>{sheet?.paymentDueDays != null ? `${sheet.paymentDueDays} day(s)` : sheet?.commercialSnapshotAvailable ? 'Agreement snapshot' : 'No payment-term snapshot metadata supplied'}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Hard-copy POD</span><strong>{sheet?.hardCopyPod ?? 'No separate hard-copy requirement supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Customer reference</span><strong>{sheet?.customerReference ?? job.customer_reference ?? 'Not supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>PO number</span><strong>{sheet?.purchaseOrderNumber ?? job.purchase_order_number ?? 'Not supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Customer / load</span><strong>{sheet?.customerName ?? job.client_name ?? 'Not supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Distance</span><strong>{sheet?.distanceMiles != null ? `${sheet.distanceMiles} miles` : job.job_distance_miles != null ? `${job.job_distance_miles} miles` : 'Not supplied'}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Freight</span><strong>{vehicleName(sheet?.cargo.type ?? job.cargo_type)}</strong><small>{[sheet?.cargo.weightKg != null ? `${sheet.cargo.weightKg} kg` : null, sheet?.cargo.pallets != null ? `${sheet.cargo.pallets} pallet(s)` : null].filter(Boolean).join(' · ') || 'Weight / pallet count not supplied'}</small></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Dimensions</span><strong>{cargoDimensions}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Cargo value</span><strong>{money(sheet?.cargo.cargoValueGbp, sheet?.currency ?? job.currency)}</strong></div>
          <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Pallet / stackable</span><strong>{sheet?.cargo.palletType ?? 'Not supplied'}</strong><small>{sheet?.cargo.stackable == null ? 'Stackability not supplied' : sheet.cargo.stackable ? 'Stackable' : 'Not stackable'}</small></div>
        </div>

        {bookingNotes.length > 0 && (
          <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
            <strong>Notes &amp; Details</strong>
            {bookingNotes.map(([label, value]) => <span key={label}><b>{label}:</b> {value}</span>)}
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          <section className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"><strong>Pickup</strong><span>{formatDateTime(sheet?.pickup.dateTime ?? job.pickup_datetime)}{sheet?.pickup.slot ? ` · ${sheet.pickup.slot}` : ''}</span></div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Address</span><strong>{[sheet?.pickup.address ?? job.pickup_location, sheet?.pickup.postcode ?? job.pickup_postcode].filter(Boolean).join(', ') || 'Not supplied'}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Company</span><strong>{sheet?.bookedBy ?? 'Not separately supplied'}</strong><small>Posting company shown where this is the only verified company identity on the booking.</small></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Contact</span><strong>{sheet?.pickup.contactName ?? job.collection_contact_name ?? 'Not supplied'}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Phone</span><strong>{sheet?.pickup.contactPhone ?? job.collection_contact_phone ?? 'Not supplied'}</strong></div>
              {sheet?.pickup.notes && <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Pickup notes</span><strong>{sheet.pickup.notes}</strong></div>}
            </div>
          </section>
          <section className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"><strong>Delivery</strong><span>{formatDateTime(sheet?.delivery.dateTime ?? job.delivery_datetime)}{sheet?.delivery.slot ? ` · ${sheet.delivery.slot}` : ''}</span></div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Address</span><strong>{[sheet?.delivery.address ?? job.delivery_location, sheet?.delivery.postcode ?? job.delivery_postcode].filter(Boolean).join(', ') || 'Not supplied'}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Company</span><strong>{sheet?.customerName ?? 'Not separately supplied'}</strong><small>Customer name shown only when it is the verified delivery-side company context available on the job.</small></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Contact</span><strong>{sheet?.delivery.contactName ?? job.delivery_contact_name ?? 'Not supplied'}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Phone</span><strong>{sheet?.delivery.contactPhone ?? job.delivery_contact_phone ?? 'Not supplied'}</strong></div>
              {sheet?.delivery.notes && <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivery notes</span><strong>{sheet.delivery.notes}</strong></div>}
            </div>
          </section>
        </div>

        {(sheet?.requirements.length || stopInstructions.length || paperworkInstructions.length || sheet?.hardCopyPod) ? (
          <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
            <strong>Working &amp; paperwork instructions</strong>
            {sheet?.requirements.map((instruction) => <span key={`req-${instruction}`}>{instruction}</span>)}
            {stopInstructions.map((instruction) => <span key={`stop-${instruction}`}>{instruction}</span>)}
            {paperworkInstructions.map((instruction) => <span key={`paper-${instruction}`}>Paperwork: {instruction}</span>)}
            {sheet?.hardCopyPod && <span>POD: {sheet.hardCopyPod}</span>}
          </div>
        ) : null}

        <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
          <strong>Booking footer / working instructions</strong>
          <span>{sheet?.unavailable.bookingFooter ?? 'No historical booking-footer snapshot is available.'}</span>
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: 8 }}>
          {currentStatus === 'delivered' && !podComplete && (
            <ActionButton tone="success" disabled={working} onClick={() => void completePod()}>
              {working ? 'Saving POD…' : 'Complete POD'}
            </ActionButton>
          )}
          {podComplete && (
            <ActionButton tone="secondary" onClick={() => void openPodDetails()}>View POD</ActionButton>
          )}
          {podComplete && !sheet?.invoices[0]?.id && canGenerateInvoices && (
            <ActionButton tone="primary" disabled={working} onClick={() => void createInvoice()}>
              {working ? 'Creating…' : 'Create Invoice'}
            </ActionButton>
          )}
          {podComplete && !sheet?.invoices[0]?.id && !canGenerateInvoices && (
            <StatusBadge value="POD complete · invoice ready for owner/admin" tone="green" />
          )}
          {canShowLifecycleAction && nextStatus && nextLabel && <ActionButton tone="success" disabled={working} onClick={() => void moveStatus(nextStatus)}>{working ? 'Saving…' : nextLabel}</ActionButton>}
          {navigationStage && navigationAddress && <>
            <a href={mapsUrl(navigationAddress, navigationPostcode)} target="_blank" rel="noopener noreferrer" style={linkButtonStyle}>Google Maps ? {navigationStage === 'pickup' ? 'Pickup' : 'Delivery'}</a>
            <a href={wazeUrl(navigationAddress, navigationPostcode)} target="_blank" rel="noopener noreferrer" style={linkButtonStyle}>Waze ? {navigationStage === 'pickup' ? 'Pickup' : 'Delivery'}</a>
          </>}
          <a href={routeMapUrl(job)} target="_blank" rel="noopener noreferrer" style={linkButtonStyle}>Route</a>
          <ActionButton tone="secondary" onClick={() => document.getElementById('journey-replay')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Journey Replay</ActionButton>
          {sheet?.memberPhone && <a href={`tel:${sheet.memberPhone.replace(/\s+/g, '')}`} style={linkButtonStyle}>Call Member</a>}
          {sheet?.invoices[0]?.id && <ActionButton tone="secondary" onClick={() => router.push(`/driver/finance/invoices/${sheet.invoices[0].id}`)}>View invoice (£)</ActionButton>}
        </div>
      </OriginalPanel>

      <div className="grid gap-4 lg:grid-cols-2">
        <div style={{ display: 'grid', gap: 8 }}>
          <OriginalPanel title="Route and navigation" bodyClassName="space-y-3 p-4">
            <DataTable columns={['Stop', 'Address', 'Time', 'Navigation']} rows={[
              ['Pickup', [sheet?.pickup.address ?? job.pickup_location, sheet?.pickup.postcode ?? job.pickup_postcode].filter(Boolean).join(', ') || 'Not set', formatDateTime(sheet?.pickup.dateTime ?? job.pickup_datetime), (sheet?.pickup.address ?? job.pickup_location) ? <a key="pickup" href={mapsUrl(sheet?.pickup.address ?? job.pickup_location ?? '', sheet?.pickup.postcode ?? job.pickup_postcode)} target="_blank" rel="noopener noreferrer">Open map</a> : '—'],
              ['Delivery', [sheet?.delivery.address ?? job.delivery_location, sheet?.delivery.postcode ?? job.delivery_postcode].filter(Boolean).join(', ') || 'Not set', formatDateTime(sheet?.delivery.dateTime ?? job.delivery_datetime), (sheet?.delivery.address ?? job.delivery_location) ? <a key="delivery" href={mapsUrl(sheet?.delivery.address ?? job.delivery_location ?? '', sheet?.delivery.postcode ?? job.delivery_postcode)} target="_blank" rel="noopener noreferrer">Open map</a> : '—'],
            ]} />
          </OriginalPanel>

          {loadSections.map((section) => <OriginalPanel key={section.title} title={section.title}><div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{section.items.map((item) => <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm" key={`${section.title}-${item.label}`}><span>{item.label}</span><strong>{item.value}</strong></div>)}</div></OriginalPanel>)}

          {(currentStatus === 'on_site_pickup' || currentStatus === 'loaded') && (
            <OriginalPanel title="Collection evidence" description="Attach 1–10 verified loading photos. Take a photo or select several saved images in one action.">
              <input ref={collectionCameraInput} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={selectCollectionPhotos} />
              <input ref={collectionGalleryInput} type="file" accept="image/jpeg,image/png" multiple hidden onChange={selectCollectionPhotos} />
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <StatusBadge value={collectionPhotos.length ? `${collectionPhotos.length} photo${collectionPhotos.length === 1 ? '' : 's'} ready` : 'Photo optional'} tone={collectionPhotos.length ? 'green' : 'orange'} />
                <ActionButton tone="secondary" disabled={working || collectionPhotos.length >= 10} onClick={() => collectionCameraInput.current?.click()}>Take photo</ActionButton>
                <ActionButton tone="secondary" disabled={working || collectionPhotos.length >= 10} onClick={() => collectionGalleryInput.current?.click()}>Add photos</ActionButton>
              </div>
              {collectionPhotos.length > 0 && <div style={{ marginTop: 6, color: '#64748b', fontSize: 11 }}>Verified collection evidence: {collectionPhotos.length}/10 photos.</div>}
            </OriginalPanel>
          )}
          {(currentStatus === 'on_site_delivery' || (currentStatus === 'delivered' && !podComplete)) && (
            <OriginalPanel
              title={currentStatus === 'delivered' ? 'Complete Proof of Delivery (POD)' : 'Delivery evidence'}
              description={currentStatus === 'delivered'
                ? 'POD is mandatory for every job. Confirm the recipient, evidence and signature before invoice creation.'
                : 'Photo, recipient name and signature are all required before marking the job Delivered.'}
            >
              <input ref={deliveryInput} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={selectDeliveryPhotos} />
               <input ref={deliveryGalleryInput} type="file" accept="image/jpeg,image/png" multiple hidden onChange={selectDeliveryPhotos} />
              <div style={{ display: 'grid', gap: 7 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <StatusBadge value="POD required" tone="orange" />
                  <StatusBadge value={deliveryPhotos.length ? `${deliveryPhotos.length} delivery photo${deliveryPhotos.length === 1 ? '' : 's'}` : 'Delivery photo missing'} tone={deliveryPhotos.length ? 'green' : 'orange'} />
                  {hasStoredSignature(job.delivery_signature_data) ? <StatusBadge value="Drawn signature recorded" tone="green" /> : null}
                </div>
                <ActionButton tone="secondary" disabled={working || deliveryPhotos.length >= 10} onClick={() => deliveryInput.current?.click()}>Take photo ({deliveryPhotos.length}/10)</ActionButton>
                 <ActionButton tone="secondary" disabled={working || deliveryPhotos.length >= 10} onClick={() => deliveryGalleryInput.current?.click()}>Attach saved photos</ActionButton>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                  <label className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivered on</span><input type="date" value={podDeliveredOn} onChange={(event) => setPodDeliveredOn(event.target.value)} style={inputStyle} /></label>
                  <label className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivery status</span><select value={podDeliveryStatus} onChange={(event) => setPodDeliveryStatus(event.target.value)} style={inputStyle}><option>Completed Delivery</option><option>Partial Delivery</option><option>Failed Delivery</option><option>Refused</option><option>Left Safe</option></select></label>
                  <label className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>No. of items</span><input type="number" min="0" value={podItemCount} onChange={(event) => setPodItemCount(event.target.value)} style={inputStyle} /></label>
                  <label className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Left at</span><input value={podLeftAt} onChange={(event) => setPodLeftAt(event.target.value)} placeholder="Goods inwards / reception / safe place" style={inputStyle} /></label>
                </div>
                <label className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Recipient full name (required)</span><input value={recipientName} onChange={(event) => setRecipientName(event.target.value)} placeholder="Recipient full name" style={inputStyle} /></label>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm">
                  <label htmlFor="driver-pod-recipient-signature">Recipient signature (required)</label>
                  <small>Ask the recipient to sign inside the white box using a finger, stylus or mouse.</small>
                  <canvas id="driver-pod-recipient-signature" ref={signatureRef} role="img" aria-label="Recipient signature drawing area" width={500} height={150} onMouseDown={startSignature} onMouseMove={drawSignature} onMouseUp={() => setSigning(false)} onMouseLeave={() => setSigning(false)} onTouchStart={startSignature} onTouchMove={drawSignature} onTouchEnd={() => setSigning(false)} style={{ width: '100%', height: 150, border: '1px solid #94a3b8', borderRadius: 4, background: '#fff', touchAction: 'none' }} />
                  <ActionButton tone="secondary" onClick={clearSignature}>Clear new signature</ActionButton>
                </div>
                {hardCopyRequired && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700 }}>
                    <input type="checkbox" checked={hardCopyAcknowledged} onChange={(event) => setHardCopyAcknowledged(event.target.checked)} />
                    Hard-copy POD requirement completed
                  </label>
                )}
                {currentStatus === 'delivered' && (
                  <ActionButton tone="success" disabled={working} onClick={() => void completePod()}>
                    {working ? 'Saving POD…' : 'Complete POD'}
                  </ActionButton>
                )}
              </div>
            </OriginalPanel>
          )}
        </div>

        <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
          <OriginalPanel title="Operational timeline" description="Pickup, loading, transit, delivery and completion events."><DataTable columns={['Status', 'Time', 'Details']} rows={timelineRows} empty={<EmptyState title="No recorded history" />} /></OriginalPanel>
          <div id="journey-replay"><OriginalPanel title="Journey Replay" description="GPS route, tracked distance, speed evidence and lifecycle events for this assigned job."><WorkspaceJobReplay jobId={jobId} /></OriginalPanel></div>
          <OriginalPanel title="Notes" description="Driver operational notes remain separate from the awarded Order confirmation."><textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={5} placeholder="Loading condition, waiting time, access issue or delivery note" style={{ ...inputStyle, resize: 'vertical' }} /></OriginalPanel>
          <OriginalPanel title="Documents"><div style={{ display: 'grid', gap: 5 }}>{sheet?.documents.length ? sheet.documents.map((document) => <div key={document.id ?? `${document.type}-${document.createdAt}`} className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>{document.type}</span><strong>{document.fileName ?? 'Job document'}</strong><small>{formatDateTime(document.createdAt)}</small></div>) : <EmptyState title="No job documents" />}</div></OriginalPanel>
          <OriginalPanel title="POD and invoice" description="POD is mandatory for every job. Invoice creation is available only after POD is complete.">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>POD required</span><strong>Yes</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>POD status</span><strong>{podComplete ? 'Complete' : 'Pending'}</strong><small>{job.pod_generated_at ? formatDateTime(job.pod_generated_at) : 'Complete POD after delivery'}</small></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivery photos</span><strong>{deliveryPhotos.length}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Recipient</span><strong>{(job.client_signature_name ?? recipientName) || 'Not captured'}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Hard-copy POD</span><strong>{hardCopyRequired ? 'Required' : 'No additional hard-copy requirement'}</strong></div>
              <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Invoice</span><strong>{sheet?.invoices[0]?.number ?? (podComplete ? 'Ready to create' : 'Locked until POD')}</strong><small>{sheet?.invoices[0]?.paymentStatus ?? sheet?.invoices[0]?.status ?? (podComplete ? 'POD complete' : 'POD pending')}</small></div>
            </div>
            {podComplete && <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 8 }}>
              <ActionButton tone="secondary" onClick={() => void openPodDetails()}>View POD</ActionButton>
              {sheet?.invoices[0]?.id ? <ActionButton tone="primary" onClick={() => router.push(`/driver/finance/invoices/${sheet.invoices[0].id}`)}>View Invoice</ActionButton> : canGenerateInvoices ? <ActionButton tone="primary" disabled={working} onClick={() => void createInvoice()}>{working ? 'Creating...' : 'Create Invoice'}</ActionButton> : null}
            </div>}
          </OriginalPanel>
          {podComplete && showPodDetails && (
            <OriginalPanel title="Proof of Delivery" description="Recorded delivery confirmation and POD evidence for this job.">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Received by</span><strong>{sheet?.pod.receiverName ?? job.client_signature_name ?? 'Not captured'}</strong></div>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivered on</span><strong>{sheet?.pod.deliveredOn ?? formatDateTime(job.pod_generated_at)}</strong></div>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Delivery status</span><strong>{sheet?.pod.deliveryStatus ?? 'Completed Delivery'}</strong></div>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>Left at</span><strong>{sheet?.pod.leftAt ?? 'Not recorded'}</strong></div>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>No. of items</span><strong>{sheet?.pod.itemCount ?? 'Not recorded'}</strong></div>
                <div className="min-w-0 flex flex-col gap-1 rounded-lg border p-3 text-sm"><span>POD completed</span><strong>{formatDateTime(sheet?.pod.generatedAt ?? job.pod_generated_at)}</strong></div>
              </div>
              {sheet?.pod.notes && <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm"><strong>Delivery notes</strong><span>{sheet.pod.notes}</span></div>}
              {((sheet?.pod.signatureData ?? (typeof job.delivery_signature_data === 'string' ? job.delivery_signature_data : null))?.startsWith('data:image/')) && <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm"><strong>Recipient signature</strong><img src={sheet?.pod.signatureData ?? String(job.delivery_signature_data)} alt="Recipient signature" style={{ maxWidth: 320, maxHeight: 120, border: '1px solid #cbd5e1', background: '#fff' }} /></div>}
              {ownerWeb ? <OwnerDriverPodFiles key={job.id} jobId={job.id} photoPaths={deliveryPhotos} authHeader={authHeader}/> : <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm"><strong>POD files</strong>{podPhotoUrls.length ? podPhotoUrls.map((url, index) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">Delivery photo {index + 1}</a>) : <span>{sheet?.pod.photoCount ? `${sheet.pod.photoCount} delivery photo(s) recorded` : 'No delivery photo links available'}</span>}</div>}
              <div className="flex flex-wrap items-center gap-2"><ActionButton tone="secondary" onClick={() => setShowPodDetails(false)}>Close POD</ActionButton></div>
            </OriginalPanel>
          )}
        </div>
      </div>
    </OriginalPageContainer></div>
  );
}

const inputStyle: React.CSSProperties = { width: '100%', boxSizing: 'border-box', border: '1px solid #cbd5e1', borderRadius: 4, padding: '7px 8px', background: '#fff', color: '#0f172a', fontSize: 12 };
const linkButtonStyle: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 32, padding: '0 10px', border: '1px solid #cbd5e1', borderRadius: 4, background: '#fff', color: '#0b2f6b', fontSize: 12, fontWeight: 700, textDecoration: 'none' };
