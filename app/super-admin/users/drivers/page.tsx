'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '../../../components/workspace/hercules/original/components/ui/button';
import SuperAdminLiveTablePage from '@/app/super-admin/_components/SuperAdminLiveTablePage';
import PlatformEntityLink, { platformEntityHref } from '@/app/super-admin/_components/control-plane/PlatformEntityLink';
import DriverComplianceAssessmentCell from '@/app/super-admin/_components/DriverComplianceAssessmentCell';
import { SuperAdminStatusBadge } from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import { StatusChip } from '@/app/super-admin/_components/superAdminFormatters';
import type { DriverComplianceEvidence } from '@/app/api/super-admin/fleet/compliance/driverEvidence';

type Row = {
  id: string; name: string; email: string; phone: string; company_id: string | null; company: string;
  status: string; app_access: boolean | null; driver_type: string | null;
  assigned_vehicles: Array<{ id: string; registration: string; company_id: string | null; company_mismatch: boolean }>;
  compliance?: DriverComplianceEvidence | null;
};
const driverTypes = ['all', 'owner_driver', 'company_driver'] as const;
export default function Page() {
  const [driverType, setDriverType] = useState<typeof driverTypes[number]>('all');
  return <SuperAdminLiveTablePage<Row>
    key={driverType}
    icon="drivers"
    title="Drivers"
    sectionLabel="Fleet"
    description="Driver identity, company affiliation, assigned vehicles, account access and backend operational eligibility. Document evidence is separate from full compliance."
    endpoint={`/api/super-admin/users?role=driver&includeCompliance=1${driverType === 'all' ? '' : `&driverType=${driverType}`}`}
    toolbar={<div className="flex flex-wrap gap-2" role="group" aria-label="Driver type">{driverTypes.map(value => <Button variant={driverType === value ? "default" : "secondary"} type="button" key={value} aria-pressed={driverType === value} onClick={() => setDriverType(value)}>{value === 'all' ? 'All Drivers' : value === 'owner_driver' ? 'Owner Drivers' : 'Company Drivers'}</Button>)}</div>}
    mobileCards
    showTotal
    pageSize={25}
    emptyMessage="No drivers match the selected type."
    columns={[
      { key: 'driver', label: 'Driver', render: row => <div className="min-w-0 break-words"><strong>{row.name}</strong><div>{row.driver_type === 'owner_driver' ? 'Owner Driver' : row.driver_type === 'company_driver' ? 'Company Driver' : 'Driver type not recorded'}</div><div>{row.email}</div></div> },
      { key: 'company', label: 'Company', render: row => <div className="min-w-0 break-words text-primary">{row.company_id ? <Link href={platformEntityHref('company', row.company_id)}>{row.company}</Link> : row.company}</div> },
      { key: 'vehicles', label: 'Assigned vehicle', render: row => row.assigned_vehicles.length === 1 ? <div className="flex flex-wrap items-center gap-2"><Link href={platformEntityHref('vehicle', row.assigned_vehicles[0].id)}>{row.assigned_vehicles[0].registration}</Link>{row.assigned_vehicles[0].company_mismatch && <SuperAdminStatusBadge tone="warning" label="Company mismatch" />}</div> : row.assigned_vehicles.length > 1 ? <details className="min-w-0"><summary className="cursor-pointer py-2 font-medium text-primary">{row.assigned_vehicles.length} assigned vehicles</summary>{row.assigned_vehicles.map(vehicle => <div className="flex flex-wrap items-center gap-2" key={vehicle.id}><Link href={platformEntityHref('vehicle', vehicle.id)}>{vehicle.registration}</Link>{vehicle.company_mismatch && <SuperAdminStatusBadge tone="warning" label="Company mismatch" />}</div>)}</details> : 'Not assigned' },
      { key: 'account', label: 'Access', render: row => <div><div>Account: <StatusChip value={row.status} /></div><div>App access: <StatusChip value={row.app_access === true ? 'enabled' : row.app_access === false ? 'disabled' : 'unknown'} /></div></div> },
      { key: 'compliance', label: 'Readiness', render: row => <div><DriverComplianceAssessmentCell compact assessment={row.compliance?.driver_assessment} />{row.compliance && <div className="mt-2 text-sm text-muted-foreground">{row.compliance.evidence.total === 0 ? <div>No document evidence</div> : <div>{row.compliance.evidence.total} evidence records · {row.compliance.evidence.verifiedCurrent} current</div>}{(row.compliance.evidence.expired > 0 || row.compliance.evidence.pending > 0 || row.compliance.evidence.rejected > 0) && <div>{row.compliance.evidence.expired} expired · {row.compliance.evidence.pending} pending · {row.compliance.evidence.rejected} rejected</div>}{row.compliance.evidence.unavailable > 0 && <div>{row.compliance.evidence.unavailable} unavailable</div>}</div>}</div> },
      { key: 'action', label: 'Action', render: row => <PlatformEntityLink entityType="driver" entityId={row.id} compact>View</PlatformEntityLink> },
    ]}
  />;
}