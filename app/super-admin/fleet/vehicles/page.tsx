'use client';

import Link from 'next/link';
import SuperAdminLiveTablePage from '@/app/super-admin/_components/SuperAdminLiveTablePage';
import PlatformEntityLink, { platformEntityHref } from '@/app/super-admin/_components/control-plane/PlatformEntityLink';
import { StatusChip, formatDateTime } from '@/app/super-admin/_components/superAdminFormatters';

type Row = {
  id: string;
  company_id: string | null;
  assigned_driver_id: string | null;
  registration_label: string;
  vehicle_label: string;
  company_name: string;
  assigned_driver_name: string;
  assigned_driver_company_mismatch: boolean | null;
  status: string | null;
  current_status: string | null;
  is_available: boolean | null;
  is_tracked: boolean | null;
  last_tracked_at: string | null;
  compliance_evidence: { total: number; verifiedCurrent: number; expired: number; pending: number; rejected: number; unavailable: number };
  telemetry_freshness: { state: string; ageMinutes: number | null; label: string };
};

// GPS evidence never establishes mechanical health, compliance or operational eligibility.
const gpsHealth = (row: Row) => {
  if (row.is_tracked === false || row.telemetry_freshness.state === 'unavailable') return 'unavailable';
  if (row.telemetry_freshness.state === 'stale') return 'stale';
  return row.telemetry_freshness.state;
};
export default function Page() {
  return <SuperAdminLiveTablePage<Row>
    icon="vehicles"
    title="Vehicle Registry"
    sectionLabel="Fleet"
    description="Vehicle ownership, driver assignments, account state and document evidence. Open View for specifications, equipment, GPS history and documents."
    endpoint="/api/super-admin/governance?section=vehicles"
    searchPlaceholder="Search registration"
    pageSize={25}
    mobileCards
    showTotal
    emptyMessage="No vehicles match the current registration search."
    columns={[
      { key: 'vehicle', label: 'Vehicle', render: row => <div title={`GPS freshness: ${gpsHealth(row)}. Last fix: ${formatDateTime(row.last_tracked_at)}`}><strong>{row.registration_label}</strong><div>{row.vehicle_label}</div></div> },
      { key: 'company', label: 'Company', render: row => row.company_id ? <Link href={platformEntityHref('company', row.company_id)}>{row.company_name}</Link> : 'Company not recorded' },
      { key: 'driver', label: 'Assigned driver', render: row => row.assigned_driver_id ? <div><Link href={platformEntityHref('driver', row.assigned_driver_id)}>{row.assigned_driver_name}</Link>{row.assigned_driver_company_mismatch && <div style={{ color: '#0A234F', borderLeft: '3px solid #F59E0B', paddingLeft: 6, marginTop: 4 }}>Company association requires review</div>}</div> : 'Not assigned' },
      { key: 'status', label: 'Status', render: row => <div><div>Account: <StatusChip value={row.status} /></div><div>Availability: {row.is_available === true ? 'Available' : row.is_available === false ? 'Unavailable' : 'Not reported'}</div>{row.current_status && <div>Operational state: {row.current_status.replace(/_/g, ' ')}</div>}</div> },
      { key: 'compliance', label: 'Document evidence', render: row => <div><strong>{row.compliance_evidence.total} {row.compliance_evidence.total === 1 ? 'record' : 'records'}</strong><div>{row.compliance_evidence.verifiedCurrent} verified and current</div><div>{row.compliance_evidence.expired} expired · {row.compliance_evidence.pending} pending · {row.compliance_evidence.rejected} rejected</div>{row.compliance_evidence.unavailable > 0 && <div>{row.compliance_evidence.unavailable} unavailable</div>}<div>Full requirements not assessed</div></div> },
      { key: 'action', label: 'Action', render: row => <PlatformEntityLink entityType="vehicle" entityId={row.id} compact>View</PlatformEntityLink> },
    ]}
  />;
}