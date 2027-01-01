'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useCompanyWorkspaceData } from '../../../components/workspace/useCompanyWorkspaceData';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import DataTable from '../../../components/workspace/hercules/original/components/data-table';
import { Button } from '../../../components/workspace/hercules/original/components/ui/button';
import StatusBadge from '../../../components/workspace/hercules/original/components/status-badge';
import { classifyWorkspaceJobStage, isCompanyExecutionJob, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';

const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';

const vehicleLabel = (vehicle: { reg_plate: string | null; type: string | null; make?: string | null; model?: string | null } | undefined) => {
  if (!vehicle) return 'Vehicle';
  const makeModel = [vehicle.make, vehicle.model].filter(Boolean).join(' ');
  return vehicle.reg_plate || makeModel || (vehicle.type ?? 'Vehicle').replace(/_/g, ' ');
};

export default function FleetActiveJobsPage() {
  const data = useCompanyWorkspaceData();
  const router = useRouter();
  const driverById = useMemo(() => new Map(data.drivers.map((driver) => [driver.id, driver])), [data.drivers]);
  const vehicleById = useMemo(() => new Map(data.vehicles.map((vehicle) => [vehicle.id, vehicle])), [data.vehicles]);
  const jobs = data.jobs.filter((job) =>
    isCompanyExecutionJob(job, data.companyId)
    && classifyWorkspaceJobStage(job) === 'in_progress'
  );

  return (
    <PageContainer>
      <PageHeader registerHeader
        eyebrow="Fleet operations"
        title="Active Jobs"
        description="Carrier-won jobs that have moved beyond allocation and are currently in execution. Persisted driver + vehicle binding is shown separately from the load's vehicle requirement."
      />
      <Panel title="Carrier-won execution register" description="Allocated/accepted jobs remain in Allocated until the driver starts execution. Execution identity reflects the persisted driver and vehicle on the job; current operational eligibility remains server-authoritative.">
        <DataTable resetPageOnSort={false}
          rowKey={row => row.id}
          columns={['Route', 'Pickup', 'Delivery', 'Driver', 'Execution vehicle', 'Vehicle required', 'Status', 'Action'].map((header, index) => ({key: String(index), header, cell: (row: {id: string; cells: React.ReactNode[]}) => row.cells[index]}))}
          rows={jobs.map((job) => {
            const driver = job.assigned_driver_id ? driverById.get(job.assigned_driver_id) : undefined;
            const vehicle = job.vehicle_id ? vehicleById.get(job.vehicle_id) : undefined;
            const bindingComplete = Boolean(job.assigned_driver_id && job.vehicle_id);
            return {id: job.id, cells: [
              <strong key="route">{job.pickup_location ?? job.pickup_postcode ?? 'Collection'} → {job.delivery_location ?? job.delivery_postcode ?? 'Delivery'}</strong>,
              when(job.pickup_datetime),
              when(job.delivery_datetime),
              driver?.display_name ?? driver?.email ?? (job.assigned_driver_id ? 'Assigned driver not in current Fleet roster' : 'Not assigned'),
              vehicle ? vehicleLabel(vehicle) : job.vehicle_id ? 'Assigned vehicle record unavailable' : 'Not bound',
              (job.vehicle_type ?? 'Not specified').replace(/_/g, ' '),
              <span key="status" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                <StatusBadge tone="info">{workspaceJobOperationalLabel(job)}</StatusBadge>
                <StatusBadge tone={bindingComplete ? 'success' : 'warning'}>{bindingComplete ? 'Driver + vehicle assigned' : 'Driver / vehicle assignment incomplete'}</StatusBadge>
              </span>,
              <span key="action" style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}><Button variant="secondary" size="sm" onClick={() => router.push(`/admin/jobs/${job.id}`)}>Open</Button>{job.assigned_driver_id ? <Button variant="secondary" size="sm" onClick={() => router.push(`/admin/fleet/assignments?job=${job.id}`)}>Replace allocation</Button> : null}</span>,
            ]};
          })}
          emptyTitle="No active carrier-won jobs" emptyDescription="Allocated Fleet work appears here after execution begins."
        />
      </Panel>
    </PageContainer>
  );
}
