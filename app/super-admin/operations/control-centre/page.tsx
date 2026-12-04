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
import styles from './page.module.css';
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
      <main className={styles.page}>
        <SuperAdminPageHeader eyebrow="Command" title="Live Operations Map" description="Recorded vehicle positions, active jobs and operational indicators." icon={<Activity aria-hidden="true"/>} meta={data?.refreshedAt ? "Verified snapshot " + new Date(data.refreshedAt).toLocaleString("en-GB") : undefined}/>
        {error && <div className={styles.alert} role="alert">{error}</div>}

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
              <section className={styles.overviewGrid}>
                <div className={styles.card}>
                  <div className={styles.sectionHeader}>
                    <div>
                      <h2 className={styles.sectionTitle}>Live Operational Map</h2>
                      <p className={styles.sectionText}>UK and Ireland · recorded vehicle positions and active jobs</p>
                    </div>
                    <Link className={styles.linkButton} href="/super-admin/operations/fleet-positions">Fleet Positions</Link>
                  </div>
                  <div className={styles.mapLegend} aria-label="Map legend">{[{label:'Moving',color:C.green},{label:'Idle',color:C.yellow},{label:'Offline',color:C.red},{label:'Active job',color:C.blue}].map(item=><span key={item.label}><i style={{background:item.color}} aria-hidden="true"/>{item.label}</span>)}</div>
                  <div className={styles.mapCanvas}><SuperAdminOperationalMap drivers={data.map.drivers} jobs={data.map.jobs} routes={data.map.routes} /></div>
                  {data.map.drivers.length === 0 && <p className={styles.quickNote}>No drivers currently have a valid live GPS position. AVAILABLE drivers appear from active availability presence; executing drivers appear from job tracking.</p>}
                  {data.map.jobs.length === 0 && <p className={styles.quickNote}>No active job currently has canonical map coordinates, so no job pin or route is fabricated.</p>}
                </div>

                <div className={styles.sideStack}>
                  <aside className={styles.asideCard}>
                    <h2 className={styles.sectionTitle}>Quick Actions</h2>
                    <div className={styles.quickList}>
                      <Link className={styles.quickLink} href="#jobs-management"><ClipboardList size={24} /><span>Jobs Management</span><b>→</b></Link>
                      <Link className={styles.quickLink} href="#drivers-center"><Users size={24} /><span>Drivers Center</span><b>→</b></Link>
                      <Link className={styles.quickLink} href="#fleet-overview"><Truck size={24} /><span>Fleet Overview</span><b>→</b></Link>
                      <Link className={styles.quickLink} href="#finance-dashboard"><WalletCards size={24} /><span>Finance Dashboard</span><b>→</b></Link>
                      <Link className={styles.quickLink} href="/super-admin/settings/roles-permissions"><ShieldCheck size={24} /><span>Manage Roles</span><b>→</b></Link>
                      <Link className={styles.quickLink} href="/super-admin/settings/audit-logs"><ScrollText size={24} /><span>View Logs</span><b>→</b></Link>
                    </div>
                  </aside>

                  <aside className={styles.asideCard}>
                    <h2 className={styles.sectionTitle}>Live Feed</h2>
                    <div className={styles.feedList}>
                      {liveFeed.map((item) => {
                        const Icon = item.icon;
                        return <div key={item.label} className={styles.feedItem}><span className={styles.feedIcon} style={{ color: item.accent }}><Icon size={24} /></span><div><strong>{item.label}</strong><span>{item.detail}</span></div></div>;
                      })}
                    </div>
                  </aside>
                </div>
              </section>
            )}

            {data && (
              <section className={styles.module} id="jobs-management">
                <div className={styles.sectionHeader}>
                  <div>
                    <h2 className={styles.sectionTitle}>Jobs Management</h2>
                    <p className={styles.sectionText}>Recent jobs · up to 6 matching records</p>
                  </div>
                  <Link className={styles.linkButton} href="/super-admin/operations/jobs">Open Full Jobs Workspace</Link>
                </div>
                <div className={styles.moduleBody}>
                  <div className={styles.filters}>
                    <select aria-label="Job status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{status.toUpperCase()}</option>)}</select>
                    <select aria-label="Job region" value={regionFilter} onChange={(event) => setRegionFilter(event.target.value)}><option value="all">All regions</option>{['London', 'Midlands', 'North', 'Other'].map((region) => <option key={region} value={region}>{region}</option>)}</select>
                    <select aria-label="Job vehicle" value={vehicleFilter} onChange={(event) => setVehicleFilter(event.target.value)}><option value="all">All vehicles</option>{vehicles.map((vehicle) => <option key={vehicle} value={vehicle}>{vehicle === 'unassigned' ? 'Unassigned' : vehicle}</option>)}</select>
                    <input aria-label="Client or Job ID" value={clientFilter} onChange={(event) => setClientFilter(event.target.value)} placeholder="Client or Job ID" />
                  </div>
                  <div className={styles.jobGrid}>
                    {filteredJobs.slice(0, 6).map((job) => {
                      const canonicalStatus = canonicalJobStatus(job.status);
                      return (
                        <article key={job.id} className={styles.jobCard}>
                          <div className={styles.cardHeader}>
                            <strong className={styles.jobTitle}>Job {job.short_id}</strong>
                            <span className={styles.status} style={{ background: canonicalStatusTone(canonicalStatus), color: canonicalStatus === 'attention' ? '#0A234F' : '#FFFFFF' }}>{canonicalStatus.toUpperCase()}</span>
                          </div>
                          <div className={styles.jobRoute}><strong>{job.pickup}</strong><span>→</span><strong>{job.delivery}</strong></div>
                          <div className={styles.metaGrid}>
                            <div><span className={styles.metaLabel}>Driver</span><span className={styles.metaValue}>{job.driver_name ?? 'Unassigned'}</span></div>
                            <div><span className={styles.metaLabel}>ETA</span><span className={styles.metaValue}>{job.eta?.eta_at ? when(job.eta.eta_at) : 'Unavailable'}</span></div>
                            <div><span className={styles.metaLabel}>Price</span><span className={styles.metaValue}>{money(job.price, job.currency)}</span></div>
                            <div><span className={styles.metaLabel}>Vehicle</span><span className={styles.metaValue}>{job.vehicle_registration ?? 'Unassigned'}</span></div>
                          </div>
                          <div className={styles.actions}>
                            <PlatformEntityLink entityType="job" entityId={job.id} compact>View details</PlatformEntityLink>
                            <button className={styles.disabledButton} type="button" disabled title="No governed assignment mutation is exposed by this cockpit.">Assign driver</button>
                          </div>
                        </article>
                      );
                    })}
                    {filteredJobs.length === 0 && <div className={styles.unavailable}>No jobs match the selected filters.</div>}
                  </div>
                </div>
              </section>
            )}

            {data && (
              <section className={styles.module} id="drivers-center">
                <div className={styles.sectionHeader}>
                  <div><h2 className={styles.sectionTitle}>Drivers Center</h2><p className={styles.sectionText}>Recent drivers · up to 4 records</p></div>
                  <Link className={styles.linkButton} href="/super-admin/users/drivers">All Drivers</Link>
                </div>
                <div className={styles.moduleBody}><div className={styles.driverGrid}>
                  {data.drivers.slice(0, 4).map((driver) => {
                    const lastJob = data.jobs.find((job) => job.driver_id === driver.id) ?? null;
                    return <article key={driver.id} className={styles.driverCard}>
                      <div className={styles.driverHeader}>
                        <div className={styles.driverPhoto} aria-label={`${driver.name} driver photo`}><UserRound size={24} /><span>No driver photo on record</span></div>
                        <span className={styles.status} style={{ background: driverTone(driver) }}>{driverStatusLabel(driver)}</span>
                      </div>
                      <h3 className={styles.driverName}>{driver.name}</h3>
                      <div className={styles.metaGrid}>
                        <div><span className={styles.metaLabel}>Vehicle</span><span className={styles.metaValue}>{driver.vehicle?.registration ?? 'Unassigned'}</span></div>
                        <div><span className={styles.metaLabel}>Rating</span><span className={styles.metaValue}>{driver.rating == null ? 'No reviews' : `${driver.rating.toFixed(1)} / 5`}</span></div>
                        <div><span className={styles.metaLabel}>Last Job</span><span className={styles.metaValue}>{lastJob ? `Job ${lastJob.short_id} · ${canonicalJobStatus(lastJob.status).toUpperCase()}` : 'Unavailable'}</span></div>
                        <div><span className={styles.metaLabel}>Last Activity</span><span className={styles.metaValue}>{when(driver.last_activity_at)}</span></div>
                      </div>
                      <div className={styles.actions}><PlatformEntityLink entityType="driver" entityId={driver.id} compact>View profile</PlatformEntityLink><button className={styles.disabledButton} type="button" disabled>Assign job</button></div>
                    </article>;
                  })}
                </div></div>
              </section>
            )}

            {data && (
              <section className={styles.module} id="fleet-overview">
                <div className={styles.sectionHeader}>
                  <div><h2 className={styles.sectionTitle}>Fleet Overview</h2><p className={styles.sectionText}>Fleet readiness, equipment and tracking · up to 4 records</p></div>
                  <Link className={styles.linkButton} href="/super-admin/fleet/vehicles">Vehicle Registry</Link>
                </div>
                <div className={styles.moduleBody}><div className={styles.fleetGrid}>
                  {data.fleet.slice(0, 4).map((vehicle) => {
                    const health = vehicleHealth(vehicle);
                    return (
                      <article key={vehicle.id} className={styles.vehicleCard} style={{ '--health': health.color } as React.CSSProperties}>
                        <div className={styles.vehicleVisual}><Truck size={24} strokeWidth={1.7} /><span>No vehicle photo on record</span><strong>{vehicleStatusLabel(vehicle)}</strong></div>
                        <div className={styles.cardHeader}><div><strong className={styles.vehicleTitle}>{vehicle.registration}</strong><div>{vehicle.label}</div></div><div className={styles.healthRing}>{health.label}</div></div>
                        <div className={styles.metaGrid}>
                          <div><span className={styles.metaLabel}>Mileage</span><span className={styles.metaValue}>Unavailable</span></div>
                          <div><span className={styles.metaLabel}>Service Due</span><span className={styles.metaValue}>Unavailable</span></div>
                          <div><span className={styles.metaLabel}>GPS Status</span><span className={styles.metaValue}>{vehicle.tracked ? `READY · ${when(vehicle.last_tracked_at)}` : 'OFFLINE'}</span></div>
                          <div><span className={styles.metaLabel}>Performance %</span><span className={styles.metaValue}>Unavailable</span></div>
                          <div><span className={styles.metaLabel}>Tail-lift</span><span className={styles.metaValue}>{vehicle.tail_lift ? '✓ Equipped' : 'Not equipped'}</span></div>
                          <div><span className={styles.metaLabel}>Health</span><span className={styles.healthValue} style={{ color: health.color }}>{health.label}</span></div>
                        </div>
                        <div className={styles.actions}><PlatformEntityLink entityType="vehicle" entityId={vehicle.id} compact>Inspect Vehicle</PlatformEntityLink></div>
                      </article>
                    );
                  })}
                </div></div>
              </section>
            )}

            {data && (
              <section className={styles.module} id="finance-dashboard">
                <div className={styles.sectionHeader}>
                  <div><h2 className={styles.sectionTitle}>Finance Dashboard</h2><p className={styles.sectionText}>Today's Revenue, Outstanding Invoices and Weekly Earnings from recorded ledgers. Expenses and profit are never inferred.</p></div>
                  <div className={styles.actions}><Link className={styles.linkButton} href="/super-admin/finance">View Transactions</Link><Link className={styles.linkButton} href="/super-admin/analytics">Generate Report</Link><button className={styles.disabledButton} type="button" disabled>Export CSV</button></div>
                </div>
                <div className={styles.moduleBody}>
                  <div className={styles.financeGrid}>
                    <div className={`${styles.metricCard} ${styles.metricRevenue}`}><span className={styles.metaLabel}>Today's Revenue</span><div className={styles.metricValue}>{money(data.finance.revenueToday, data.finance.currency)}</div></div>
                    <div className={`${styles.metricCard} ${styles.metricExpenses}`}><span className={styles.metaLabel}>Expenses</span><div className={styles.metricValue}>Unavailable</div></div>
                    <div className={`${styles.metricCard} ${styles.metricProfit}`}><span className={styles.metaLabel}>Profit</span><div className={styles.metricValue}>Unavailable</div></div>
                    <div className={`${styles.metricCard} ${styles.metricOutstanding}`}><span className={styles.metaLabel}>Outstanding Invoices</span><div className={styles.metricValue}>{data.finance.outstandingInvoices}</div></div>
                  </div>
                  <div className={styles.chartGrid}>
                    <div className={`${styles.chart} ${styles.enterpriseChart}`}>
                      <div className={styles.chartHeading}><Activity size={24} /><h3>Weekly Earnings</h3></div>
                      <div className={styles.chartCanvas} aria-label="Weekly earnings chart">
                        <div style={{ width: '100%' }}><div className={styles.barTrack}><div className={styles.barFill} style={{ width: `${data.finance.revenueMonth && data.finance.revenueWeek != null ? Math.min(100, Math.max(4, (data.finance.revenueWeek / Math.max(data.finance.revenueMonth, 1)) * 100)) : 4}%` }} /></div><div className={styles.chartFacts}><span>Today: {money(data.finance.revenueToday, data.finance.currency)}</span><span>Week: {money(data.finance.revenueWeek, data.finance.currency)}</span><span>Month: {money(data.finance.revenueMonth, data.finance.currency)}</span></div></div>
                      </div>
                    </div>
                    <div className={`${styles.chart} ${styles.enterpriseChart}`}>
                      <div className={styles.chartHeading}><WalletCards size={24} /><h3>Expense Breakdown</h3></div>
                      <div className={styles.chartCanvas} aria-label="Expense breakdown unavailable"><span className={styles.chartUnavailable}>Fuel, maintenance and operations costs are unavailable because no authoritative expense ledger exists.</span></div>
                    </div>
                  </div>
                  <div className={styles.topClientsPanel}>
                    <h3 className={styles.sectionTitle}>Top Clients</h3>
                    {data.finance.topClients.map((client) => <div className={styles.barRow} key={client.name}><div className={styles.barHeader}><span>{client.name}</span><strong>{money(client.invoicedValue, data.finance.currency ?? 'GBP')}</strong></div><div className={styles.barTrack}><div className={styles.barFill} style={{ width: `${Math.max(4, Math.round((client.invoicedValue / maxClientValue) * 100))}%` }} /></div></div>)}
                  </div>
                </div>
              </section>
            )}

            {data && (
              <section className={styles.module} id="admin-compliance">
                <div className={styles.sectionHeader}><div><h2 className={styles.sectionTitle}>Admin & Compliance</h2><p className={styles.sectionText}>Platform Owner controls, audit, security and compliance surfaces.</p></div></div>
                <div className={styles.moduleBody}><div className={styles.adminGrid}>
                  <div className={styles.adminCard}><div className={styles.adminIcon}><ShieldCheck size={24} /></div><h3>User Roles & Permissions</h3><p>Access Matrix and Platform Admin registry.</p><div className={styles.actions}><Link className={styles.linkButton} href="/super-admin/settings/roles-permissions">Manage Roles</Link></div></div>
                  <div className={styles.adminCard}><div className={styles.adminIcon}><KeyRound size={24} /></div><h3>API Keys & Integrations</h3><p>Stripe visibility is available. Xero, Courier Exchange API and general key management are not configured as Super Admin controls.</p><div className={styles.adminState} style={{ color: C.yellow }}>Partially configured</div></div>
                  <div className={styles.adminCard}><div className={styles.adminIcon}><ScrollText size={24} /></div><h3>System Logs & Audit Trail</h3><p>Review immutable platform audit activity and operational evidence.</p><div className={styles.actions}><Link className={styles.linkButton} href="/super-admin/settings/audit-logs">View Logs</Link></div></div>
                  <div className={styles.adminCard}><div className={styles.adminIcon}><ShieldAlert size={24} /></div><h3>Security Alerts</h3><p>Platform health, security and degraded-service monitoring.</p><div className={styles.actions}><Link className={styles.linkButton} href="/super-admin/health">Open Health</Link></div></div>
                  <div className={styles.adminCard}><div className={styles.adminIcon}><DatabaseBackup size={24} /></div><h3>Backup & Restore</h3><p>Direct restore is not exposed from the browser control plane.</p><div className={styles.adminState} style={{ color: C.yellow }}>Restricted by design</div></div>
                  <div className={styles.adminCard}><div className={styles.adminIcon}><FileCheck2 size={24} /></div><h3>Compliance Status</h3><p>Document review, insurance, operator licences, expiries and legal agreements are available. No ISO certification is asserted by this dashboard.</p><div className={styles.actions}><Link className={styles.linkButton} href="/super-admin/compliance/documents">Open Compliance</Link></div></div>
                </div></div>
              </section>
            )}

            <footer className={styles.footer}>
              <div><div className={styles.footerBrand}>Related workspaces</div></div>
              <div className={styles.footerLinks}><Link href="/super-admin/operations/tracking-eta">Track Shipment</Link><Link href="/request-quote">Get a Quote</Link><Link href="/contact">Contact</Link><span>© {new Date().getFullYear()} XDrive Logistics</span></div>
            </footer>
          </>
        )}
      </main>
    </ProtectedRoute>
  );
}
