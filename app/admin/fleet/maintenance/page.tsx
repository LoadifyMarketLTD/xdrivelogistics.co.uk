'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useCompanyWorkspaceData } from '../../../components/workspace/useCompanyWorkspaceData';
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

const daysUntil = (value: string | null | undefined) =>
  value ? Math.ceil((new Date(value).getTime() - Date.now()) / 86_400_000) : null;

export default function FleetMaintenancePage() {
  const raw = useCompanyWorkspaceData();
  const { user } = useAuth();
  const scopeReady = !!user?.companyId && user.companyId === raw.companyId;
  const data = scopeReady ? raw : {...raw, companyId:null, jobs:[], drivers:[], vehicles:[], driverDocuments:[], vehicleDocuments:[]};
  const metric = (n:number) => scopeReady && !raw.loading && !raw.error && !raw.partialData ? String(n) : null;
  const router = useRouter();
  const driverById = useMemo(() => new Map(data.drivers.map((driver) => [driver.id, driver])), [data.drivers]);

  const rows = data.vehicles.map((vehicle) => {
    const documents = data.vehicleDocuments.filter((document) => document.vehicle_id === vehicle.id);
    const expired = documents.some((document) => (daysUntil(document.expiry_date) ?? 1) < 0);
    const expiring = documents.some((document) => {
      const days = daysUntil(document.expiry_date);
      return days !== null && days >= 0 && days <= 30;
    });
    const signal = expired
      ? { value: 'document expired', tone: 'danger' as const }
      : expiring
        ? { value: 'document review due', tone: 'warning' as const }
        : documents.length > 0
          ? { value: 'documents recorded', tone: 'primary' as const }
          : { value: 'documents missing', tone: 'neutral' as const };
    return { vehicle, documents, signal };
  });

  return (
    <div className="hercules-original-surface"><PageContainer>
      <PageHeader
        eyebrow="Fleet maintenance"
        title="Maintenance"
        description="Recorded vehicle and document information only. Maintenance health is not inferred when no verified maintenance status is available."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <KpiCard icon={Truck} label="Fleet vehicles" value={metric(data.vehicles.length)} />
        <KpiCard icon={Truck}
          label="Without assigned driver"
          value={metric(data.vehicles.filter((vehicle) => !vehicle.assigned_driver_id).length)}
          tone="warning"
        />
        <KpiCard icon={Truck}
          label="Expired document records"
          value={metric(data.vehicleDocuments.filter((document) => (daysUntil(document.expiry_date) ?? 1) < 0).length)}
          tone="danger"
        />
      </div>
      <Panel title="Vehicle document register" description="Document status is one part of the driver and vehicle eligibility check performed before allocation.">
        <DataTable
          rowKey={row => row.id} columns={['Registration', 'Vehicle', 'Assigned driver', 'Evidence', 'Document signal', 'Action'].map((header,index)=>({key:String(index),header,cell:(row:{id:string;cells:React.ReactNode[]})=>row.cells[index]}))}
          rows={rows.map(({ vehicle, documents, signal }) => {
            const driver = vehicle.assigned_driver_id ? driverById.get(vehicle.assigned_driver_id) : undefined;
            return {id:vehicle.id,cells:[
              <strong key="registration">{vehicle.reg_plate ?? 'No registration'}</strong>,
              `${vehicle.make ?? ''} ${vehicle.model ?? ''}`.trim() || vehicle.type?.replace(/_/g, ' ') || 'Vehicle',
              driver?.display_name ?? driver?.email ?? (vehicle.assigned_driver_id ? 'Assigned driver not in current Fleet roster' : 'Not assigned'),
              `${documents.length} document(s)`,
              <StatusBadge key="status" tone={signal.tone}>{signal.value}</StatusBadge>,
              <Button key="action" variant="secondary" size="sm" onClick={() => router.push('/admin/fleet/vehicles')}>Manage vehicle</Button>,
            ]};
          })}
          emptyTitle={!scopeReady || raw.loading || raw.error || raw.partialData ? "Records unavailable or incomplete" : "No vehicles in the fleet"}
        />
      </Panel>
    </PageContainer></div>
  );
}
