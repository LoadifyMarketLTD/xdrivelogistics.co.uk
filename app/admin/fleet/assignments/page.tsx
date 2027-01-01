'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '../../../../lib/supabaseClient';
import { classifyWorkspaceJobStage, fleetQueueStage, isCompanyExecutionJob } from '../../../../lib/jobs/workspaceJobStage';
import { useCompanyWorkspaceData, type WorkspaceBid, type WorkspaceLocation } from '../../../components/workspace/useCompanyWorkspaceData';
import {
  AlertBanner,
} from '../../../components/workspace/WorkspaceUI';

import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';

import DataTable from '../../../components/workspace/hercules/original/components/data-table';
import { Button } from '../../../components/workspace/hercules/original/components/ui/button';
import {NativeSelect} from '../../../components/workspace/hercules/original/components/ui/native-select';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';
import StatusBadge from '../../../components/workspace/hercules/original/components/status-badge';

const money = (value: number | null | undefined, currency = 'GBP') =>
  typeof value === 'number' && Number.isFinite(value)
    ? new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(value)
    : 'Not supplied';

const when = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';

const normalise = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase();

const driverLabel = (driver: { display_name: string | null; email?: string | null } | undefined) =>
  driver?.display_name ?? driver?.email ?? 'Driver';

// Presentation-only account-state signal. Full eligibility is authoritative on
// the server and includes identity/onboarding/current personal documents plus
// active canonical vehicle and current vehicle compliance.
const isDriverAccountActive = (driver: { status: string | null } | undefined) =>
  normalise(driver?.status) === 'active';

const vehicleLabel = (vehicle: { reg_plate: string | null; type: string | null; make?: string | null; model?: string | null } | undefined) => {
  if (!vehicle) return 'Vehicle';
  const makeModel = [vehicle.make, vehicle.model].filter(Boolean).join(' ');
  return vehicle.reg_plate || makeModel || (vehicle.type ?? 'Vehicle').replace(/_/g, ' ');
};

const expiryAttention = (value: string | null | undefined) => {
  if (!value) return false;
  const timestamp = new Date(value).getTime();
  return !Number.isNaN(timestamp) && timestamp <= Date.now() + 30 * 86_400_000;
};

export default function FleetAssignmentsPage() {
  const searchParams = useSearchParams();
  const data = useCompanyWorkspaceData();
  const deepJobId = searchParams.get('job');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(deepJobId);
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const allocationQueue = useMemo(
    () => data.jobs.filter((job) =>
      isCompanyExecutionJob(job, data.companyId)
      && fleetQueueStage(job) === 'unallocated'
    ),
    [data.companyId, data.jobs],
  );
  const allocationManageableJobs = useMemo(
    () => data.jobs.filter((job) => {
      if (!isCompanyExecutionJob(job, data.companyId)) return false;
      return ['awarded', 'allocated', 'in_progress'].includes(classifyWorkspaceJobStage(job));
    }),
    [data.companyId, data.jobs],
  );

  const driverById = useMemo(() => new Map(data.drivers.map((driver) => [driver.id, driver])), [data.drivers]);

  const latestLocationByDriver = useMemo(() => {
    const map = new Map<string, WorkspaceLocation>();
    for (const location of data.locations) {
      const current = map.get(location.driver_id);
      const currentTime = current?.recorded_at ?? current?.updated_at ?? '';
      const nextTime = location.recorded_at ?? location.updated_at ?? '';
      if (!current || nextTime > currentTime) map.set(location.driver_id, location);
    }
    return map;
  }, [data.locations]);

  const acceptedBidByJob = useMemo(() => {
    const map = new Map<string, WorkspaceBid>();
    for (const bid of data.bids) {
      if (bid.company_id !== data.companyId || normalise(bid.status) !== 'accepted') continue;
      if (!map.has(bid.job_id)) map.set(bid.job_id, bid);
    }
    return map;
  }, [data.bids, data.companyId]);

  useEffect(() => {
    const requested = deepJobId && allocationManageableJobs.some((job) => job.id === deepJobId) ? deepJobId : null;
    if (requested) {
      setSelectedJobId(requested);
      return;
    }
    if (!selectedJobId || !allocationManageableJobs.some((job) => job.id === selectedJobId)) {
      setSelectedJobId(allocationQueue[0]?.id ?? null);
    }
  }, [allocationManageableJobs, allocationQueue, deepJobId, selectedJobId]);

  const selectedJob = allocationManageableJobs.find((job) => job.id === selectedJobId) ?? null;
  const selectedCanonicalStage = selectedJob ? classifyWorkspaceJobStage(selectedJob) : null;
  const currentAssignedDriver = selectedJob?.assigned_driver_id ? driverById.get(selectedJob.assigned_driver_id) : undefined;
  const canClearAllocation = Boolean(selectedJob?.assigned_driver_id && selectedCanonicalStage === 'allocated');
  const acceptedBid = selectedJob ? acceptedBidByJob.get(selectedJob.id) : undefined;
  const quotedDriverId = acceptedBid?.bidder_driver_id && driverById.has(acceptedBid.bidder_driver_id)
    ? acceptedBid.bidder_driver_id
    : null;
  const quotedDriver = quotedDriverId ? driverById.get(quotedDriverId) : undefined;

  // A quoted driver is historical commercial context, not a current allocation
  // recommendation. This client dataset cannot prove canonical operational
  // eligibility, so changing jobs always clears the selection and requires the
  // Fleet operator to choose deliberately. The server remains authoritative.
  useEffect(() => {
    setSelectedDriverId('');
  }, [selectedJob?.id]);

  const selectedDriver = selectedDriverId ? driverById.get(selectedDriverId) : undefined;
  const selectedLocation = selectedDriverId ? latestLocationByDriver.get(selectedDriverId) : undefined;

  // This client dataset proves assignment relationships only. It does not expose
  // vehicle.status, so zero/multiple rows are advisory signals rather than an
  // eligibility verdict. The server resolver selects exactly one ACTIVE assigned
  // vehicle or rejects allocation fail-closed.
  const assignedVehicles = selectedDriverId
    ? data.vehicles.filter((vehicle) => vehicle.assigned_driver_id === selectedDriverId)
    : [];
  const vehicleCandidate = assignedVehicles.length === 1 ? assignedVehicles[0] : undefined;
  const vehicleBindingState = !selectedDriverId
    ? 'No driver selected'
    : assignedVehicles.length === 0
      ? 'No vehicle is currently assigned to this driver'
      : assignedVehicles.length > 1
        ? `${assignedVehicles.length} vehicles are assigned — XDrive will use the eligible active vehicle`
        : vehicleLabel(vehicleCandidate);

  const driverDocuments = selectedDriverId
    ? data.driverDocuments.filter((document) => document.driver_id === selectedDriverId)
    : [];
  const driverComplianceAttention = driverDocuments.length === 0 || driverDocuments.some((document) =>
    ['rejected', 'expired'].includes(normalise(document.status)) || expiryAttention(document.expiry_date)
  );

  const vehicleDocuments = vehicleCandidate
    ? data.vehicleDocuments.filter((document) => document.vehicle_id === vehicleCandidate.id)
    : [];
  const vehicleComplianceAttention = Boolean(vehicleCandidate) && (
    vehicleDocuments.length === 0 || vehicleDocuments.some((document) =>
      ['rejected', 'expired'].includes(normalise(document.status)) || expiryAttention(document.expiry_date)
    )
  );

  const vehicleTypeMatch = !selectedJob || !vehicleCandidate
    ? null
    : normalise(selectedJob.vehicle_type) === normalise(vehicleCandidate.type);

  const overlappingJobs = selectedJob && selectedDriverId
    ? data.jobs.filter((job) => {
      if (job.id === selectedJob.id || job.assigned_driver_id !== selectedDriverId) return false;
      const status = normalise(job.current_status ?? job.status);
      if (['completed', 'delivered', 'cancelled', 'paid', 'invoiced'].includes(status)) return false;
      if (!job.pickup_datetime || !selectedJob.pickup_datetime) return false;
      const otherStart = new Date(job.pickup_datetime).getTime();
      const otherEnd = new Date(job.delivery_datetime ?? job.pickup_datetime).getTime();
      const targetStart = new Date(selectedJob.pickup_datetime).getTime();
      const targetEnd = new Date(selectedJob.delivery_datetime ?? selectedJob.pickup_datetime).getTime();
      if ([otherStart, otherEnd, targetStart, targetEnd].some(Number.isNaN)) return false;
      return otherStart <= targetEnd && targetStart <= otherEnd;
    })
    : [];

  const driverAccountActive = isDriverAccountActive(selectedDriver);

  const allocate = async () => {
    if (!selectedJob || !selectedDriverId || !driverAccountActive) {
      setError('Select an active driver before allocation. Full driver and vehicle eligibility is revalidated by the server.');
      return;
    }
    setWorking(true);
    setError('');
    setNotice('');
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error('Session expired.');
      const response = await fetch(`/api/admin/jobs/${selectedJob.id}/assign-driver`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverId: selectedDriverId,
          expectedDriverId: selectedJob.assigned_driver_id ?? null,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Driver and vehicle allocation failed.');
      setNotice(`${selectedJob.assigned_driver_id ? 'Job reallocated' : 'Job allocated'} to ${driverLabel(selectedDriver)} with the eligible assigned vehicle.`);
      setSelectedDriverId('');
      await data.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Driver and vehicle allocation failed.');
    } finally {
      setWorking(false);
    }
  };

  const clearAllocation = async () => {
    if (!selectedJob || !selectedJob.assigned_driver_id || !canClearAllocation) return;
    setWorking(true);
    setError('');
    setNotice('');
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error('Session expired.');
      const response = await fetch(`/api/admin/jobs/${selectedJob.id}/assign-driver`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverId: null,
          expectedDriverId: selectedJob.assigned_driver_id,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Allocation could not be cleared.');
      setSelectedDriverId('');
      setNotice('Driver and vehicle allocation cleared. The job returned to the unallocated queue.');
      await data.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Allocation could not be cleared.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="hercules-original-surface"><PageContainer>
      <PageHeader
        eyebrow="Fleet allocation"
        title="Won / Received — Unallocated"
        description="Work assigned to this company that still needs a driver or vehicle allocation remains here until an authorised fleet operator selects the executing driver. XDrive verifies the driver and assigned vehicle before allocation."
      />

      {data.error && <AlertBanner tone="danger">{data.error}</AlertBanner>}
      {error && <AlertBanner tone="danger">{error}</AlertBanner>}
      {notice && <AlertBanner tone="success">{notice}</AlertBanner>}

      <Panel title="Allocation queue" description="Jobs assigned or awarded to this company that still require driver and vehicle allocation are shown here.">
        <DataTable
          columns={['Won for', 'Route', 'Pickup', 'Required vehicle', 'Quoted by', 'Agreed quote', 'Action'].map((header,index)=>({key:String(index),header,cell:(row:{id:string;cells:React.ReactNode[]})=>row.cells[index]}))}
          rowKey={row=>row.id}
          rows={allocationQueue.map((job) => {
            const bid = acceptedBidByJob.get(job.id);
            const bidderDriver = bid?.bidder_driver_id ? driverById.get(bid.bidder_driver_id) : undefined;
            const quote = bid ? Number(bid.bid_price_gbp ?? bid.amount ?? 0) : null;
            return {id:job.id,cells:[
              bid?.companies?.name ?? 'This carrier company',
              <strong key="route">{job.pickup_postcode ?? job.pickup_location ?? 'Collection'} → {job.delivery_postcode ?? job.delivery_location ?? 'Delivery'}</strong>,
              when(job.pickup_datetime),
              (job.vehicle_type ?? 'Not specified').replace(/_/g, ' '),
              bidderDriver
                ? `${driverLabel(bidderDriver)} · historical bidder${isDriverAccountActive(bidderDriver) ? '' : ' · account not active'}`
                : bid?.bidder_driver_id ? 'Quoted driver not in current roster' : 'Company-level quote',
              quote && quote > 0 ? money(quote, bid?.currency ?? 'GBP') : 'Not supplied',
              <Button key="action" variant="positive" onClick={() => setSelectedJobId(job.id)}>Allocate</Button>,
            ]};
          })}
          emptyTitle="No won jobs awaiting allocation" emptyDescription="Carrier awards that still require canonical driver + vehicle allocation will appear here."
        />
      </Panel>

      {selectedJob && (
        <Panel
          title={`${selectedJob.assigned_driver_id ? 'Reallocate' : 'Allocate'} ${selectedJob.pickup_postcode ?? selectedJob.pickup_location ?? 'Collection'} → ${selectedJob.delivery_postcode ?? selectedJob.delivery_location ?? 'Delivery'}`}
          description="Select the executing driver. XDrive checks current onboarding, driver compliance, the canonical active vehicle, schedule conflicts and vehicle compliance before saving the allocation."
        >
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <div className="rounded-lg border p-3 text-sm"><strong>Carrier award</strong><div>{acceptedBid?.companies?.name ?? 'This carrier company'}</div></div>
            <div className="rounded-lg border p-3 text-sm"><strong>Quoted by</strong><div>{quotedDriver ? `${driverLabel(quotedDriver)} · historical bidder only${isDriverAccountActive(quotedDriver) ? '' : ' · account not active'}` : acceptedBid?.bidder_driver_id ? 'Quoted driver not in current roster' : 'Company-level quote'}</div></div>
            <div className="rounded-lg border p-3 text-sm"><strong>Accepted quote</strong><div>{acceptedBid ? money(Number(acceptedBid.bid_price_gbp ?? acceptedBid.amount ?? 0), acceptedBid.currency ?? 'GBP') : 'Not supplied'}</div></div>
            <div className="rounded-lg border p-3 text-sm"><strong>Required vehicle</strong><div>{(selectedJob.vehicle_type ?? 'Not specified').replace(/_/g, ' ')}</div></div>
            <div className="rounded-lg border p-3 text-sm"><strong>Pickup</strong><div>{when(selectedJob.pickup_datetime)}</div></div>
            <div className="rounded-lg border p-3 text-sm"><strong>Current allocation</strong><div>{selectedJob.assigned_driver_id ? driverLabel(currentAssignedDriver) : 'Unallocated'}</div><small>{selectedCanonicalStage === 'in_progress' ? 'Execution is active: replacement is allowed, clearing is blocked.' : selectedCanonicalStage === 'allocated' ? 'Pre-execution allocation can be replaced or cleared.' : 'Awaiting allocation.'}</small></div>
          </div>

          <div style={{ marginTop: 12 }}>
            <div className="grid gap-4 lg:grid-cols-2">
            <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
              <label style={{ display: 'grid', gap: 4, fontSize: 11, fontWeight: 700 }}>
                DRIVER
                <NativeSelect className="w-full" value={selectedDriverId} onChange={(event) => setSelectedDriverId(event.target.value)} style={{ minHeight: 32 }}>
                  <option value="">Select driver</option>
                  {data.drivers.map((driver) => {
                    const accountActive = isDriverAccountActive(driver);
                    const historicalBidder = driver.id === quotedDriverId;
                    return <option key={driver.id} value={driver.id} disabled={!accountActive}>{driverLabel(driver)}{historicalBidder ? ' — quoted this job (historical)' : ''} · {driver.availability_status ?? 'offline'}{accountActive ? '' : ' · account not active'}</option>;
                  })}
                </NativeSelect>
              </label>

              <AlertBanner tone="info">
                {selectedJob.assigned_driver_id ? `Current driver: ${driverLabel(currentAssignedDriver)}. Choose a different active driver to replace the allocation; the current driver is never silently preselected.` : 'No driver is preselected from quote history. Choose the intended executing driver; XDrive then verifies current eligibility and uses that driver’s canonical active vehicle.'}
              </AlertBanner>

              <div className="rounded-lg border p-3 text-sm">
                <strong>Vehicle binding signal</strong>
                <div>{vehicleBindingState}</div>
                {vehicleCandidate && <small>{(vehicleCandidate.type ?? 'type unknown').replace(/_/g, ' ')} · active/compliance status verified server-side</small>}
              </div>

              <AlertBanner tone="info">
                Vehicle is never chosen arbitrarily here. The server resolves exactly one active assigned compliant vehicle for the selected driver; otherwise allocation is rejected with the real blocker.
              </AlertBanner>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Button variant="positive" disabled={working || !selectedDriverId || !driverAccountActive || selectedDriverId === selectedJob.assigned_driver_id} onClick={() => void allocate()}>
                  {working ? 'Saving allocation…' : selectedJob.assigned_driver_id ? 'Replace driver + vehicle' : 'Allocate driver + vehicle'}
                </Button>
                {canClearAllocation ? <Button variant="secondary" disabled={working} onClick={() => void clearAllocation()}>Clear allocation</Button> : null}
              </div>
            </div>

            <div className="grid gap-3 p-4 sm:grid-cols-2">
              <div className="rounded-lg border p-3 text-sm">
                <strong>Driver availability</strong>
                <div><StatusBadge tone={selectedDriver?.availability_status === 'available' ? 'success' : 'warning'}>{selectedDriver?.availability_status ?? 'No driver selected'}</StatusBadge></div>
              </div>
              <div className="rounded-lg border p-3 text-sm">
                <strong>Driver account</strong>
                <div><StatusBadge tone={selectedDriver ? (driverAccountActive ? 'info' : 'danger') : 'neutral'}>{selectedDriver ? (driverAccountActive ? 'active account' : 'account not active') : 'No driver selected'}</StatusBadge></div>
                {selectedDriver && driverAccountActive && <small>Account status is only one part of the eligibility check.</small>}
              </div>
              <div className="rounded-lg border p-3 text-sm">
                <strong>Latest location</strong>
                <div>{selectedLocation ? `${selectedLocation.lat.toFixed(4)}, ${selectedLocation.lng.toFixed(4)} · ${when(selectedLocation.recorded_at ?? selectedLocation.updated_at)}` : 'No current location supplied'}</div>
              </div>
              <div className="rounded-lg border p-3 text-sm">
                <strong>Driver documents</strong>
                <div><StatusBadge tone={!selectedDriver ? 'neutral' : driverComplianceAttention ? 'warning' : 'success'}>{!selectedDriver ? 'No driver selected' : driverComplianceAttention ? 'attention signal' : 'no local alert'}</StatusBadge></div>
                <small>Required personal documents are checked again before allocation.</small>
              </div>
              <div className="rounded-lg border p-3 text-sm">
                <strong>Schedule</strong>
                <div><StatusBadge tone={!selectedDriver ? 'neutral' : overlappingJobs.length ? 'warning' : 'success'}>{!selectedDriver ? 'No driver selected' : overlappingJobs.length ? `${overlappingJobs.length} overlapping job(s)` : 'No overlap detected'}</StatusBadge></div>
              </div>
              <div className="rounded-lg border p-3 text-sm">
                <strong>Vehicle assignments visible</strong>
                <div><StatusBadge tone={!selectedDriver ? 'neutral' : assignedVehicles.length === 1 ? 'info' : 'warning'}>{!selectedDriver ? 'No driver selected' : `${assignedVehicles.length} assignment(s)`}</StatusBadge></div>
                <small>The final vehicle eligibility check is performed before allocation.</small>
              </div>
              <div className="rounded-lg border p-3 text-sm">
                <strong>Vehicle type signal</strong>
                <div><StatusBadge tone={!vehicleCandidate ? 'neutral' : vehicleTypeMatch ? 'success' : 'warning'}>{!vehicleCandidate ? 'No unique client candidate' : vehicleTypeMatch ? 'type match' : 'type mismatch'}</StatusBadge></div>
              </div>
              <div className="rounded-lg border p-3 text-sm">
                <strong>Vehicle documents signal</strong>
                <div><StatusBadge tone={!vehicleCandidate ? 'neutral' : vehicleComplianceAttention ? 'warning' : 'success'}>{!vehicleCandidate ? 'No unique client candidate' : vehicleComplianceAttention ? 'attention signal' : 'no local alert'}</StatusBadge></div>
                <small>MOT and insurance validity are checked again before allocation.</small>
              </div>
            </div>
            </div>
          </div>
        </Panel>
      )}
    </PageContainer></div>
  );
}
