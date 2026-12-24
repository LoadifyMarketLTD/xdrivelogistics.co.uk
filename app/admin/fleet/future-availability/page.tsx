'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { classifyWorkspaceJobStage, workspaceJobPresentationStatus } from '../../../../lib/jobs/workspaceJobStage';
import { useCompanyWorkspaceData } from '../../../components/workspace/useCompanyWorkspaceData';
import { useOperationsIntelligence } from '../../../components/workspace/useOperationsIntelligence';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import DataTable from '../../../components/workspace/hercules/original/components/data-table';
import StatusBadge from '../../../components/workspace/hercules/original/components/status-badge';
import KpiCard from '../../../components/workspace/hercules/original/components/kpi-card';
import { Button } from '../../../components/workspace/hercules/original/components/ui/button';
import { Truck } from 'lucide-react';
import { useAuth } from '../../../components/AuthContext';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';

const when = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Not set';

const daysUntil = (value: string | null | undefined) =>
  value ? Math.ceil((new Date(value).getTime() - Date.now()) / 86_400_000) : null;

export default function FutureAvailabilityPage() {
  const raw = useCompanyWorkspaceData();
  const { user } = useAuth();
  const scopeReady = !!user?.companyId && user.companyId === raw.companyId;
  const data = scopeReady ? raw : {...raw, companyId:null, jobs:[], drivers:[], vehicles:[], driverDocuments:[], vehicleDocuments:[]};
  const metric = (n:number) => scopeReady && !raw.loading && !raw.error && !raw.partialData ? String(n) : null;
  const intelligence = useOperationsIntelligence(data.companyId);
  const router = useRouter();
  const driverById = useMemo(() => new Map(data.drivers.map((driver) => [driver.id, driver])), [data.drivers]);
  const now = Date.now();

  const futureJobs = data.jobs
    .filter((job) => {
      const pickup = job.pickup_datetime ? new Date(job.pickup_datetime).getTime() : Number.NaN;
      const stage = classifyWorkspaceJobStage(job);
      return Number.isFinite(pickup)
        && pickup > now
        && !['completed', 'cancelled', 'expired', 'disputed'].includes(stage);
    })
    .sort(
      (left, right) =>
        new Date(left.pickup_datetime ?? 0).getTime() - new Date(right.pickup_datetime ?? 0).getTime()
    );

  const futureDeclarations = useMemo(() => data.drivers.flatMap((driver) => {
    const future = intelligence.futureByDriver.get(driver.id);
    if (!future?.futurePosition) return [];
    const vehicle = data.vehicles.find((item) => item.assigned_driver_id === driver.id) ?? null;
    return [{ driver, future, vehicle }];
  }).sort((left, right) => new Date(left.future.futurePositionDate ?? 0).getTime() - new Date(right.future.futurePositionDate ?? 0).getTime()), [data.drivers, data.vehicles, intelligence.futureByDriver]);

  const upcomingExpiry = data.driverDocuments
    .concat(data.vehicleDocuments)
    .filter((document) => {
      const days = daysUntil(document.expiry_date);
      return days !== null && days >= 0 && days <= 30;
    });

  return (
    <div className="hercules-original-surface"><PageContainer>
      <PageHeader
        eyebrow="Capacity planning"
        title="Future Availability"
        description="Forward scheduled workload, drivers currently marked available and upcoming document-expiry signals. Availability is a planning signal; driver and vehicle eligibility is checked again before allocation."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <KpiCard icon={Truck} label="Future scheduled jobs" value={metric(futureJobs.length)} tone="primary" />
        <KpiCard icon={Truck}
          label="Drivers marked available"
          value={metric(data.drivers.filter((driver) => driver.availability_status === 'available').length)}
          tone="success"
        />
        <KpiCard icon={Truck}
          label="Future jobs without driver"
          value={metric(futureJobs.filter((job) => !job.assigned_driver_id).length)}
          tone="warning"
        />
        <KpiCard icon={Truck} label="Published future positions" value={metric(futureDeclarations.length)} tone="accent" />
        <KpiCard icon={Truck} label="Documents due in 30 days" value={metric(upcomingExpiry.length)} tone="danger" />
      </div>
      <Panel title="Published future capacity" description="Declared future positions with their availability window, assigned vehicle capacity and operational notes. These are planning declarations, not an allocation verdict.">
        <DataTable
          rowKey={row => row.id} columns={['Driver', 'Position', 'Availability window', 'Vehicle / capacity', 'Notes', 'Action'].map((header,index)=>({key:String(index),header,cell:(row:{id:string;cells:React.ReactNode[]})=>row.cells[index]}))}
          rows={futureDeclarations.map(({ driver, future, vehicle }) => ({id:driver.id,cells:[
            <strong key="driver">{driver.display_name ?? driver.email ?? 'Driver'}</strong>,
            future.futurePosition ?? 'Not published',
            `${when(future.futurePositionDate)}${future.futurePositionUntil ? ` → ${when(future.futurePositionUntil)}` : ''}`,
            vehicle ? `${vehicle.reg_plate ?? vehicle.type?.replaceAll('_', ' ') ?? 'Vehicle'} · ${vehicle.payload_kg != null ? `${Math.round(vehicle.payload_kg)} kg` : 'payload not recorded'}${vehicle.pallets_capacity != null ? ` · ${vehicle.pallets_capacity} pallets` : ''}` : 'No assigned vehicle',
            future.notes ?? 'No future-capacity notes',
            <Button key="edit" variant="secondary" size="sm" onClick={() => router.push('/admin/fleet/resources')}>Manage</Button>,
          ]}))}
          emptyTitle={!scopeReady || raw.loading || raw.error || raw.partialData ? "Records unavailable or incomplete" : "No published future positions"}
        />
      </Panel>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Forward job schedule" description="Jobs in the current company scope ordered by planned collection time; completed, cancelled and expired work is excluded.">
          <DataTable
            rowKey={row => row.id} columns={['Route', 'Pickup', 'Delivery', 'Driver', 'Vehicle required', 'Status'].map((header,index)=>({key:String(index),header,cell:(row:{id:string;cells:React.ReactNode[]})=>row.cells[index]}))}
            rows={futureJobs.map((job) => {
              const driver = job.assigned_driver_id ? driverById.get(job.assigned_driver_id) : undefined;
              return {id:job.id,cells:[
                <strong key="route">{job.pickup_location ?? 'Collection'} → {job.delivery_location ?? 'Delivery'}</strong>,
                when(job.pickup_datetime),
                when(job.delivery_datetime),
                driver?.display_name ?? driver?.email ?? (job.assigned_driver_id ? 'Assigned driver not in current Fleet roster' : 'Unassigned'),
                (job.vehicle_type ?? 'Not specified').replace(/_/g, ' '),
                <StatusBadge key="status" tone="neutral">{workspaceJobPresentationStatus(job)}</StatusBadge>,
              ]};
            })}
            emptyTitle={!scopeReady || raw.loading || raw.error || raw.partialData ? "Records unavailable or incomplete" : "No future jobs recorded"}
          />
        </Panel>
        <Panel title="Available resources" description="Current availability flags only; full operational eligibility is intentionally not inferred in this view.">
          <DataTable
            rowKey={row => row.id} columns={['Driver', 'Availability', 'Account'].map((header,index)=>({key:String(index),header,cell:(row:{id:string;cells:React.ReactNode[]})=>row.cells[index]}))}
            rows={data.drivers
              .filter((driver) => driver.availability_status === 'available')
              .map((driver) => ({id:driver.id,cells:[
                driver.display_name ?? driver.email ?? 'Driver',
                <StatusBadge key="availability" tone="success">available</StatusBadge>,
                <StatusBadge key="account" tone="neutral">{driver.status ?? 'unknown'}</StatusBadge>,
              ]}))}
            emptyTitle={!scopeReady || raw.loading || raw.error || raw.partialData ? "Records unavailable or incomplete" : "No drivers currently marked available"}
          />
        </Panel>
      </div>
    </PageContainer></div>
  );
}
