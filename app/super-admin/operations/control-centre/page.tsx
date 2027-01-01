'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ClipboardList,
  ClockAlert,
  DatabaseBackup,
  FileCheck2,
  KeyRound,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Truck,
  UserRound,
  Users,
  WalletCards,
  type LucideIcon,
} from 'lucide-react';

import ProtectedRoute from '@/app/components/ProtectedRoute';
import PlatformEntityLink from '@/app/super-admin/_components/control-plane/PlatformEntityLink';
import SuperAdminOperationalMap, { type OperationalDriverPin, type OperationalJobPin } from '@/app/super-admin/_components/SuperAdminOperationalMap';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../../components/workspace/hercules/original/components/status-badge';
import { Button, buttonVariants } from '../../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../../components/workspace/hercules/original/components/ui/input';
import { NativeSelect } from '../../../components/workspace/hercules/original/components/ui/native-select';
import { SuperAdminPageHeader, SuperAdminMetricGrid, SuperAdminMetricCard, type EnterpriseTone } from '../../_components/SuperAdminEnterprisePrimitives';

type Job = OperationalJobPin & {
  pickup_postcode: string | null;
  delivery_postcode: string | null;
  driver_id: string | null;
  driver_name: string | null;
  vehicle_id: string | null;
  vehicle_registration: string | null;
  price: number | null;
  currency: string;
};

type Driver = OperationalDriverPin & {
  user_id: string | null;
  company_name: string;
  availability_status: string;
  online: boolean;
  last_activity_at: string | null;
  rating: number | null;
  review_count: number;
};

type Vehicle = {
  id: string;
  company_name: string;
  registration: string;
  label: string;
  status: string;
  available: boolean;
  tracked: boolean;
  last_tracked_at: string | null;
  tail_lift: boolean;
  pallets_capacity: number | null;
  payload_kg: number | null;
  loading_capacity_m3: number | null;
  operationally_healthy: boolean | null;
  readiness_assessed?: boolean;
  compliance_blocked: boolean;
  mileage: null;
  service_due: null;
};

type Finance = {
  currency: string | null;
  mixedCurrency: boolean;
  revenueToday: number | null;
  revenueWeek: number | null;
  revenueMonth: number | null;
  outstandingInvoices: number;
  topClients: Array<{ name: string; invoicedValue: number }>;
  driverPayments: null;
  profitabilityPerRoute: null;
  unavailable: string[];
};

type Payload = {
  refreshedAt: string;
  kpis: {
    activeJobs: number;
    driversOnline: number;
    fleetHealth: number | null;
    lateDeliveries: number;
    revenueToday: number | null;
    urgentRequests: number;
    currency: string | null;
    mixedCurrency: boolean;
  };
  map: { drivers: Driver[]; jobs: Job[]; routes: Job[] };
  jobs: Job[];
  drivers: Driver[];
  fleet: Vehicle[];
  finance: Finance;
  capabilities: {
    apiKeyManagement: boolean;
    xeroIntegrationManagement: boolean;
    courierExchangeIntegrationManagement: boolean;
    stripeIntegrationVisibility: boolean;
    backupRestoreDirectAction: boolean;
    vehicleMileage: boolean;
    vehicleServiceDue: boolean;
  };
};

type FeedItem = { label: string; detail: string; icon: LucideIcon; accent: string };
type CanonicalStatus = 'available' | 'offline' | 'posted' | 'cancelled' | 'delivered' | 'ready' | 'attention' | 'critical';

const C = {
  blue: '#1D57D8',
  green: '#1F7A3D',
  yellow: '#F59E0B',
  red: '#C62828',
  grey: '#4B5563',
} as const;

const money = (value: number | null, currency: string | null) =>
  value == null || !currency
    ? '—'
    : new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);

const when = (value: string | null) =>
  value ? new Date(value).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

const regionOf = (job: Job) => {
  const postcode = (job.pickup_postcode ?? '').toUpperCase();
  if (/^(E|EC|N|NW|SE|SW|W|WC|BR|CR|DA|EN|HA|IG|KT|RM|SM|TW|UB)/.test(postcode)) return 'London';
  if (/^(B|CV|DE|DY|LE|NG|NN|ST|TF|WS|WV)/.test(postcode)) return 'Midlands';
  if (/^(BB|BD|BL|CA|CH|CW|DH|DL|DN|FY|HD|HG|HU|HX|L|LA|LS|M|NE|OL|PR|S|SK|SR|TS|WA|WF|WN|YO)/.test(postcode)) return 'North';
  return 'Other';
};

const canonicalJobStatus = (status: string): CanonicalStatus => {
  const value = status.toLowerCase();
  if (value === 'posted') return 'posted';
  if (['cancelled', 'canceled', 'failed'].includes(value)) return 'cancelled';
  if (['delivered', 'completed', 'paid'].includes(value)) return 'delivered';
  if (['draft', 'received', 'quoted', 'pending'].includes(value)) return 'attention';
  return 'ready';
};

const canonicalStatusTone = (status: CanonicalStatus) => {
  if (['available', 'delivered', 'ready'].includes(status)) return C.green;
  if (status === 'offline') return C.grey;
  if (status === 'posted') return C.blue;
  if (status === 'attention') return C.yellow;
  return C.red;
};

const driverTone = (driver: Driver) => driver.online ? C.green : C.grey;
const driverStatusLabel = (driver: Driver) => driver.online ? 'AVAILABLE' : 'OFFLINE';

const vehicleHealth = (vehicle: Vehicle) => {
  if (vehicle.compliance_blocked) return { label: 'REVIEW DOCUMENTS', color: C.yellow };
  if (vehicle.readiness_assessed !== true || vehicle.operationally_healthy == null) return { label: 'NOT ASSESSED', color: C.grey };
  if (!vehicle.operationally_healthy) return { label: 'ATTENTION', color: C.yellow };
  return { label: 'READY', color: C.green };
};

const vehicleStatusLabel = (vehicle: Vehicle) => {
  if (vehicle.available) return 'AVAILABLE';
  const sourceStatus = vehicle.status.trim();
  return sourceStatus ? sourceStatus.replaceAll('_', ' ').toUpperCase() : 'UNKNOWN';
};

function operationalTone(accent: string): EnterpriseTone {
  if (accent === C.green) return 'success';
  if (accent === C.yellow) return 'warning';
  if (accent === C.red) return 'danger';
  if (accent === C.grey) return 'unavailable';
  return 'info';
}

export default function SuperAdminOperationsControlCentre() {
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [regionFilter, setRegionFilter] = useState('all');
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [clientFilter, setClientFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const auth = await getAuthHeader();
      if (!auth) {
        setError('No active Platform Owner session.');
        return;
      }
      const response = await fetch('/api/super-admin/operations-cockpit', {
        headers: { Authorization: auth },
        cache: 'no-store',
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError((body as { error?: string }).error ?? `System overview unavailable (${response.status}).`);
        return;
      }
      setData(body as Payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'System overview unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const refresh = () => void load();
    window.addEventListener('xdrive-super-admin-refresh-live-data', refresh);
    return () => window.removeEventListener('xdrive-super-admin-refresh-live-data', refresh);
  }, [load]);

  const filteredJobs = useMemo(() => data?.jobs.filter((job) => {
    if (statusFilter !== 'all' && canonicalJobStatus(job.status) !== statusFilter) return false;
    if (regionFilter !== 'all' && regionOf(job) !== regionFilter) return false;
    if (vehicleFilter !== 'all' && (job.vehicle_registration ?? 'unassigned') !== vehicleFilter) return false;
    const query = clientFilter.trim().toLowerCase();
    return !query || job.client.toLowerCase().includes(query) || job.short_id.toLowerCase().includes(query);
  }) ?? [], [clientFilter, data, regionFilter, statusFilter, vehicleFilter]);

  const statuses = Array.from(new Set((data?.jobs ?? []).map((job) => canonicalJobStatus(job.status)))).sort();
  const vehicles = Array.from(new Set((data?.jobs ?? []).map((job) => job.vehicle_registration ?? 'unassigned'))).sort();
  const maxClientValue = data?.finance.topClients[0]?.invoicedValue || 1;
  const fleetTone = data?.kpis.fleetHealth == null ? C.grey : data.kpis.fleetHealth >= 80 ? C.green : data.kpis.fleetHealth >= 60 ? C.yellow : C.red;
  const driverKpiTone = (data?.kpis.driversOnline ?? 0) > 0 ? C.green : C.yellow;
  const lateTone = (data?.kpis.lateDeliveries ?? 0) === 0 ? C.green : C.red;
  const urgentTone = (data?.kpis.urgentRequests ?? 0) === 0 ? C.green : (data?.kpis.urgentRequests ?? 0) <= 2 ? C.yellow : C.red;
  const revenueTone = data?.kpis.mixedCurrency ? C.yellow : C.green;

  const liveFeed = useMemo<FeedItem[]>(() => {
    if (!data) return [];
    const accepted = data.jobs.find((job) => job.status.toLowerCase() === 'accepted');
    const pickupComplete = data.jobs.find((job) => ['loaded', 'collected', 'on_my_way_to_delivery', 'on_site_delivery', 'delivered'].includes(job.status.toLowerCase()));
    const late = data.jobs.find((job) => (job.eta?.late_by_minutes ?? 0) > 0);
    const idle = data.drivers.find((driver) => driver.online && (driver.location?.speed_mph ?? 0) <= 3 && driver.vehicle);
    return [
      { label: 'Driver Accepted Job', detail: accepted ? `Job ${accepted.short_id} · ${accepted.driver_name ?? 'Assigned driver'}` : 'No verified event in canonical sources.', icon: UserRound, accent: C.green },
      { label: 'Pickup Completed', detail: pickupComplete ? `Job ${pickupComplete.short_id} · ${pickupComplete.pickup}` : 'No verified event in canonical sources.', icon: ClipboardList, accent: C.green },
      { label: 'Delivery Late', detail: late ? `Job ${late.short_id} · ${late.eta?.late_by_minutes ?? 0} min late` : 'No verified late-delivery event.', icon: ClockAlert, accent: C.red },
      { label: 'Vehicle Idle', detail: idle?.vehicle ? `${idle.vehicle.registration} · ${idle.name}` : 'No verified idle vehicle.', icon: Truck, accent: C.yellow },
      { label: 'Customer Changed Address', detail: 'No verified address-change event exists in the current canonical feed source.', icon: Activity, accent: C.blue },
    ];
  }, [data]);

  return (
    <ProtectedRoute allowedRoles={['owner']}>
      <PageContainer>
        <SuperAdminPageHeader eyebrow="Command" title="Live Operations Map" description="Recorded vehicle positions, active jobs and operational indicators." icon={<Activity aria-hidden="true"/>} meta={data?.refreshedAt ? "Verified snapshot " + new Date(data.refreshedAt).toLocaleString("en-GB") : undefined}/>
        {error && <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" role="alert">{error}</div>}

        {!error && (
          <>
            <SuperAdminMetricGrid>
              <SuperAdminMetricCard label="Active Jobs" value={loading ? '—' : data?.kpis.activeJobs ?? '—'} note="Allocated / in execution · exact total" tone={operationalTone(C.blue)} />
              <SuperAdminMetricCard label="Drivers Online" value={loading ? '—' : data?.kpis.driversOnline ?? '—'} note="Fresh location + active presence" tone={operationalTone(driverKpiTone)} />
              <SuperAdminMetricCard label="Fleet Health" value={loading ? '—' : data?.kpis.fleetHealth == null ? '—' : `${data.kpis.fleetHealth}%`} note="Full operational readiness not assessed" tone={operationalTone(fleetTone)} />
              <SuperAdminMetricCard label="Late Deliveries" value={loading ? '—' : data?.kpis.lateDeliveries ?? '—'} note="ETA or delivery deadline breached" tone={operationalTone(lateTone)} />
              <SuperAdminMetricCard label="Revenue Today" valueKind="financial" value={loading ? '—' : money(data?.kpis.revenueToday ?? null, data?.kpis.currency ?? null)} note={data?.kpis.mixedCurrency ? 'Mixed currencies — no aggregate' : 'Recorded settlements'} tone={operationalTone(revenueTone)} />
              <SuperAdminMetricCard label="Urgent Requests" value={loading ? '—' : data?.kpis.urgentRequests ?? '—'} note="P0/P1 cases + critical support" tone={operationalTone(urgentTone)} />
            </SuperAdminMetricGrid>

            {data && (
              <section className="grid min-w-0 gap-4 xl:grid-cols-[2fr_1fr]">
                <Panel bodyClassName="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold">Live Operational Map</h2>
                      <p className="text-xs text-muted-foreground">UK and Ireland · recorded vehicle positions and active jobs</p>
                    </div>
                    <Link className={buttonVariants({variant:"outline",size:"lg",className:"min-h-11"})} href="/super-admin/operations/fleet-positions">Fleet Positions</Link>
                  </div>
                  <div className="min-w-0 overflow-hidden rounded-lg border"><SuperAdminOperationalMap drivers={data.map.drivers} jobs={data.map.jobs} routes={data.map.routes} /></div>
                  {data.map.drivers.length === 0 && <p className="text-xs text-muted-foreground">No drivers currently have a valid live GPS position. AVAILABLE drivers appear from active availability presence; executing drivers appear from job tracking.</p>}
                  {data.map.jobs.length === 0 && <p className="text-xs text-muted-foreground">No active job currently has canonical map coordinates, so no job pin or route is fabricated.</p>}
                </Panel>

                <div className="grid min-w-0 gap-4">
                  <Panel bodyClassName="p-4 space-y-3">
                    <h2 className="text-sm font-semibold">Quick Actions</h2>
                    <div className="grid gap-2">
                      <Link className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&>span]:flex-1" href="#jobs-management"><ClipboardList size={24} /><span>Jobs Management</span><b>→</b></Link>
                      <Link className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&>span]:flex-1" href="#drivers-center"><Users size={24} /><span>Drivers Center</span><b>→</b></Link>
                      <Link className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&>span]:flex-1" href="#fleet-overview"><Truck size={24} /><span>Fleet Overview</span><b>→</b></Link>
                      <Link className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&>span]:flex-1" href="#finance-dashboard"><WalletCards size={24} /><span>Finance Dashboard</span><b>→</b></Link>
                      <Link className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&>span]:flex-1" href="/super-admin/settings/roles-permissions"><ShieldCheck size={24} /><span>Manage Roles</span><b>→</b></Link>
                      <Link className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&>span]:flex-1" href="/super-admin/settings/audit-logs"><ScrollText size={24} /><span>View Logs</span><b>→</b></Link>
                    </div>
                  </Panel>

                  <Panel bodyClassName="p-4 space-y-3">
                    <h2 className="text-sm font-semibold">Live Feed</h2>
                    <div className="grid gap-3">
                      {liveFeed.map((item) => {
                        const Icon = item.icon;
                        return <div key={item.label} className="flex items-start gap-2 text-sm [&_span]:block [&_span]:text-xs [&_span]:text-muted-foreground"><span className="shrink-0 rounded-lg bg-muted p-2" style={{ color: item.accent }}><Icon size={24} /></span><div><strong>{item.label}</strong><span>{item.detail}</span></div></div>;
                      })}
                    </div>
                  </Panel>
                </div>
              </section>
            )}

            {data && (
              <section className="flex min-w-0 flex-col gap-3 scroll-mt-20" id="jobs-management">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold">Jobs Management</h2>
                    <p className="text-xs text-muted-foreground">Recent jobs · up to 6 matching records</p>
                  </div>
                  <Link className={buttonVariants({variant:"outline",size:"lg",className:"min-h-11"})} href="/super-admin/operations/jobs">Open Full Jobs Workspace</Link>
                </div>
                <div className="grid min-w-0 gap-4">
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                    <NativeSelect style={{minHeight:44}} aria-label="Job status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{status.toUpperCase()}</option>)}</NativeSelect>
                    <NativeSelect style={{minHeight:44}} aria-label="Job region" value={regionFilter} onChange={(event) => setRegionFilter(event.target.value)}><option value="all">All regions</option>{['London', 'Midlands', 'North', 'Other'].map((region) => <option key={region} value={region}>{region}</option>)}</NativeSelect>
                    <NativeSelect style={{minHeight:44}} aria-label="Job vehicle" value={vehicleFilter} onChange={(event) => setVehicleFilter(event.target.value)}><option value="all">All vehicles</option>{vehicles.map((vehicle) => <option key={vehicle} value={vehicle}>{vehicle === 'unassigned' ? 'Unassigned' : vehicle}</option>)}</NativeSelect>
                    <Input className="min-h-11" aria-label="Client or Job ID" value={clientFilter} onChange={(event) => setClientFilter(event.target.value)} placeholder="Client or Job ID" />
                  </div>
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {filteredJobs.slice(0, 6).map((job) => {
                      const canonicalStatus = canonicalJobStatus(job.status);
                      return (
                        <article key={job.id} className="grid min-w-0 gap-3 rounded-xl border bg-card p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <strong className="text-sm font-semibold">Job {job.short_id}</strong>
                            <StatusBadge tone={canonicalStatus === "attention" ? "warning" : canonicalStatus === "cancelled" || canonicalStatus === "critical" ? "danger" : canonicalStatus === "posted" ? "primary" : canonicalStatus === "offline" ? "neutral" : "success"}>{canonicalStatus.toUpperCase()}</StatusBadge>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-sm"><strong>{job.pickup}</strong><span>→</span><strong>{job.delivery}</strong></div>
                          <div className="grid grid-cols-2 gap-2 text-sm">
                            <div><span className="block text-xs text-muted-foreground">Driver</span><span className="block break-words text-sm font-medium">{job.driver_name ?? 'Unassigned'}</span></div>
                            <div><span className="block text-xs text-muted-foreground">ETA</span><span className="block break-words text-sm font-medium">{job.eta?.eta_at ? when(job.eta.eta_at) : 'Unavailable'}</span></div>
                            <div><span className="block text-xs text-muted-foreground">Price</span><span className="block break-words text-sm font-medium">{money(job.price, job.currency)}</span></div>
                            <div><span className="block text-xs text-muted-foreground">Vehicle</span><span className="block break-words text-sm font-medium">{job.vehicle_registration ?? 'Unassigned'}</span></div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <PlatformEntityLink entityType="job" entityId={job.id} compact>View details</PlatformEntityLink>
                            <Button variant="outline" size="lg" className="min-h-11" type="button" disabled title="No governed assignment mutation is exposed by this cockpit.">Assign driver</Button>
                          </div>
                        </article>
                      );
                    })}
                    {filteredJobs.length === 0 && <div className="rounded-lg border p-4 text-sm text-muted-foreground">No jobs match the selected filters.</div>}
                  </div>
                </div>
              </section>
            )}

            {data && (
              <section className="flex min-w-0 flex-col gap-3 scroll-mt-20" id="drivers-center">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="text-sm font-semibold">Drivers Center</h2><p className="text-xs text-muted-foreground">Recent drivers · up to 4 records</p></div>
                  <Link className={buttonVariants({variant:"outline",size:"lg",className:"min-h-11"})} href="/super-admin/users/drivers">All Drivers</Link>
                </div>
                <div className="grid min-w-0 gap-4"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {data.drivers.slice(0, 4).map((driver) => {
                    const lastJob = data.jobs.find((job) => job.driver_id === driver.id) ?? null;
                    return <article key={driver.id} className="grid min-w-0 gap-3 rounded-xl border bg-card p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="grid gap-1 text-xs text-muted-foreground" aria-label={`${driver.name} driver photo`}><UserRound size={24} /><span>No driver photo on record</span></div>
                        <StatusBadge tone={driver.online ? "success" : "neutral"}>{driverStatusLabel(driver)}</StatusBadge>
                      </div>
                      <h3 className="text-sm font-semibold">{driver.name}</h3>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div><span className="block text-xs text-muted-foreground">Vehicle</span><span className="block break-words text-sm font-medium">{driver.vehicle?.registration ?? 'Unassigned'}</span></div>
                        <div><span className="block text-xs text-muted-foreground">Rating</span><span className="block break-words text-sm font-medium">{driver.rating == null ? 'No reviews' : `${driver.rating.toFixed(1)} / 5`}</span></div>
                        <div><span className="block text-xs text-muted-foreground">Last Job</span><span className="block break-words text-sm font-medium">{lastJob ? `Job ${lastJob.short_id} · ${canonicalJobStatus(lastJob.status).toUpperCase()}` : 'Unavailable'}</span></div>
                        <div><span className="block text-xs text-muted-foreground">Last Activity</span><span className="block break-words text-sm font-medium">{when(driver.last_activity_at)}</span></div>
                      </div>
                      <div className="flex flex-wrap gap-2"><PlatformEntityLink entityType="driver" entityId={driver.id} compact>View profile</PlatformEntityLink><Button variant="outline" size="lg" className="min-h-11" type="button" disabled>Assign job</Button></div>
                    </article>;
                  })}
                </div></div>
              </section>
            )}

            {data && (
              <section className="flex min-w-0 flex-col gap-3 scroll-mt-20" id="fleet-overview">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="text-sm font-semibold">Fleet Overview</h2><p className="text-xs text-muted-foreground">Fleet readiness, equipment and tracking · up to 4 records</p></div>
                  <Link className={buttonVariants({variant:"outline",size:"lg",className:"min-h-11"})} href="/super-admin/fleet/vehicles">Vehicle Registry</Link>
                </div>
                <div className="grid min-w-0 gap-4"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {data.fleet.slice(0, 4).map((vehicle) => {
                    const health = vehicleHealth(vehicle);
                    return (
                      <article key={vehicle.id} className="grid min-w-0 gap-3 rounded-xl border bg-card p-4">
                        <div className="grid gap-1 rounded-lg bg-muted p-3 text-xs text-muted-foreground"><Truck size={24} strokeWidth={1.7} /><span>No vehicle photo on record</span><strong>{vehicleStatusLabel(vehicle)}</strong></div>
                        <div className="flex flex-wrap items-start justify-between gap-2"><div><strong className="text-sm font-semibold">{vehicle.registration}</strong><div>{vehicle.label}</div></div><StatusBadge tone={health.color === C.green ? "success" : health.color === C.grey ? "neutral" : "warning"}>{health.label}</StatusBadge></div>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div><span className="block text-xs text-muted-foreground">Mileage</span><span className="block break-words text-sm font-medium">Unavailable</span></div>
                          <div><span className="block text-xs text-muted-foreground">Service Due</span><span className="block break-words text-sm font-medium">Unavailable</span></div>
                          <div><span className="block text-xs text-muted-foreground">GPS Status</span><span className="block break-words text-sm font-medium">{vehicle.tracked ? `READY · ${when(vehicle.last_tracked_at)}` : 'OFFLINE'}</span></div>
                          <div><span className="block text-xs text-muted-foreground">Performance %</span><span className="block break-words text-sm font-medium">Unavailable</span></div>
                          <div><span className="block text-xs text-muted-foreground">Tail-lift</span><span className="block break-words text-sm font-medium">{vehicle.tail_lift ? '✓ Equipped' : 'Not equipped'}</span></div>
                          <div><span className="block text-xs text-muted-foreground">Health</span><span className="text-sm font-medium" style={{ color: health.color }}>{health.label}</span></div>
                        </div>
                        <div className="flex flex-wrap gap-2"><PlatformEntityLink entityType="vehicle" entityId={vehicle.id} compact>Inspect Vehicle</PlatformEntityLink></div>
                      </article>
                    );
                  })}
                </div></div>
              </section>
            )}

            {data && (
              <section className="flex min-w-0 flex-col gap-3 scroll-mt-20" id="finance-dashboard">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="text-sm font-semibold">Finance Dashboard</h2><p className="text-xs text-muted-foreground">Today's Revenue, Outstanding Invoices and Weekly Earnings from recorded ledgers. Expenses and profit are never inferred.</p></div>
                  <div className="flex flex-wrap gap-2"><Link className={buttonVariants({variant:"outline",size:"lg",className:"min-h-11"})} href="/super-admin/finance">View Transactions</Link><Link className={buttonVariants({variant:"outline",size:"lg",className:"min-h-11"})} href="/super-admin/analytics">Generate Report</Link><Button variant="outline" size="lg" className="min-h-11" type="button" disabled>Export CSV</Button></div>
                </div>
                <div className="grid min-w-0 gap-4">
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="min-w-0 rounded-xl border bg-card p-4"><span className="block text-xs text-muted-foreground">Today's Revenue</span><div className="text-lg font-semibold tabular-nums">{money(data.finance.revenueToday, data.finance.currency)}</div></div>
                    <div className="min-w-0 rounded-xl border bg-card p-4"><span className="block text-xs text-muted-foreground">Expenses</span><div className="text-lg font-semibold tabular-nums">Unavailable</div></div>
                    <div className="min-w-0 rounded-xl border bg-card p-4"><span className="block text-xs text-muted-foreground">Profit</span><div className="text-lg font-semibold tabular-nums">Unavailable</div></div>
                    <div className="min-w-0 rounded-xl border bg-card p-4"><span className="block text-xs text-muted-foreground">Outstanding Invoices</span><div className="text-lg font-semibold tabular-nums">{data.finance.outstandingInvoices}</div></div>
                  </div>
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="rounded-xl border bg-card p-4">
                      <div className="flex items-center gap-2 text-sm font-semibold"><Activity size={24} /><h3>Weekly Earnings</h3></div>
                      <div className="grid min-h-24 items-center gap-2 p-2" aria-label="Weekly earnings chart">
                        <div style={{ width: '100%' }}><div className="h-3 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${data.finance.revenueMonth && data.finance.revenueWeek != null ? Math.min(100, Math.max(4, (data.finance.revenueWeek / Math.max(data.finance.revenueMonth, 1)) * 100)) : 4}%` }} /></div><div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>Today: {money(data.finance.revenueToday, data.finance.currency)}</span><span>Week: {money(data.finance.revenueWeek, data.finance.currency)}</span><span>Month: {money(data.finance.revenueMonth, data.finance.currency)}</span></div></div>
                      </div>
                    </div>
                    <div className="rounded-xl border bg-card p-4">
                      <div className="flex items-center gap-2 text-sm font-semibold"><WalletCards size={24} /><h3>Expense Breakdown</h3></div>
                      <div className="grid min-h-24 items-center gap-2 p-2" aria-label="Expense breakdown unavailable"><span className="text-sm text-muted-foreground">Fuel, maintenance and operations costs are unavailable because no authoritative expense ledger exists.</span></div>
                    </div>
                  </div>
                  <div className="grid gap-3 rounded-xl border bg-card p-4">
                    <h3 className="text-sm font-semibold">Top Clients</h3>
                    {data.finance.topClients.map((client) => <div className="grid gap-1" key={client.name}><div className="flex flex-wrap justify-between gap-2 text-sm"><span>{client.name}</span><strong>{money(client.invoicedValue, data.finance.currency ?? 'GBP')}</strong></div><div className="h-3 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(4, Math.round((client.invoicedValue / maxClientValue) * 100))}%` }} /></div></div>)}
                  </div>
                </div>
              </section>
            )}

            {data && (
              <section className="flex min-w-0 flex-col gap-3 scroll-mt-20" id="admin-compliance">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-semibold">Admin & Compliance</h2><p className="text-xs text-muted-foreground">Platform Owner controls, audit, security and compliance surfaces.</p></div></div>
                <div className="grid min-w-0 gap-4"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <div className="grid gap-2 rounded-xl border bg-card p-4 text-sm [&>h3]:font-semibold [&>p]:text-muted-foreground"><div className="w-fit rounded-lg bg-muted p-2"><ShieldCheck size={24} /></div><h3>User Roles & Permissions</h3><p>Access Matrix and Platform Admin registry.</p><div className="flex flex-wrap gap-2"><Link className={buttonVariants({variant:"outline",size:"lg",className:"min-h-11"})} href="/super-admin/settings/roles-permissions">Manage Roles</Link></div></div>
                  <div className="grid gap-2 rounded-xl border bg-card p-4 text-sm [&>h3]:font-semibold [&>p]:text-muted-foreground"><div className="w-fit rounded-lg bg-muted p-2"><KeyRound size={24} /></div><h3>API Keys & Integrations</h3><p>Stripe visibility is available. Xero, Courier Exchange API and general key management are not configured as Super Admin controls.</p><div className="text-sm font-medium" style={{ color: C.yellow }}>Partially configured</div></div>
                  <div className="grid gap-2 rounded-xl border bg-card p-4 text-sm [&>h3]:font-semibold [&>p]:text-muted-foreground"><div className="w-fit rounded-lg bg-muted p-2"><ScrollText size={24} /></div><h3>System Logs & Audit Trail</h3><p>Review immutable platform audit activity and operational evidence.</p><div className="flex flex-wrap gap-2"><Link className={buttonVariants({variant:"outline",size:"lg",className:"min-h-11"})} href="/super-admin/settings/audit-logs">View Logs</Link></div></div>
                  <div className="grid gap-2 rounded-xl border bg-card p-4 text-sm [&>h3]:font-semibold [&>p]:text-muted-foreground"><div className="w-fit rounded-lg bg-muted p-2"><ShieldAlert size={24} /></div><h3>Security Alerts</h3><p>Platform health, security and degraded-service monitoring.</p><div className="flex flex-wrap gap-2"><Link className={buttonVariants({variant:"outline",size:"lg",className:"min-h-11"})} href="/super-admin/health">Open Health</Link></div></div>
                  <div className="grid gap-2 rounded-xl border bg-card p-4 text-sm [&>h3]:font-semibold [&>p]:text-muted-foreground"><div className="w-fit rounded-lg bg-muted p-2"><DatabaseBackup size={24} /></div><h3>Backup & Restore</h3><p>Direct restore is not exposed from the browser control plane.</p><div className="text-sm font-medium" style={{ color: C.yellow }}>Restricted by design</div></div>
                  <div className="grid gap-2 rounded-xl border bg-card p-4 text-sm [&>h3]:font-semibold [&>p]:text-muted-foreground"><div className="w-fit rounded-lg bg-muted p-2"><FileCheck2 size={24} /></div><h3>Compliance Status</h3><p>Document review, insurance, operator licences, expiries and legal agreements are available. No ISO certification is asserted by this dashboard.</p><div className="flex flex-wrap gap-2"><Link className={buttonVariants({variant:"outline",size:"lg",className:"min-h-11"})} href="/super-admin/compliance/documents">Open Compliance</Link></div></div>
                </div></div>
              </section>
            )}

            <footer className="flex flex-wrap justify-between gap-3 border-t py-4 text-xs text-muted-foreground">
              <div><div className="font-medium text-foreground">Related workspaces</div></div>
              <div className="flex flex-wrap gap-3"><Link className={buttonVariants({variant:"link",size:"lg",className:"min-h-11"})} href="/super-admin/operations/tracking-eta">Track Shipment</Link><Link className={buttonVariants({variant:"link",size:"lg",className:"min-h-11"})} href="/request-quote">Get a Quote</Link><Link className={buttonVariants({variant:"link",size:"lg",className:"min-h-11"})} href="/contact">Contact</Link><span>© {new Date().getFullYear()} XDrive Logistics</span></div>
            </footer>
          </>
        )}
      </PageContainer>
    </ProtectedRoute>
  );
}
