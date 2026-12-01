'use client';

import SuperAdminLiveTablePage from '@/app/super-admin/_components/SuperAdminLiveTablePage';
import PlatformEntityLink from '@/app/super-admin/_components/control-plane/PlatformEntityLink';
import { StatusChip } from '@/app/super-admin/_components/superAdminFormatters';

type Row = {
  id: string;
  name: string;
  email: string;
  phone: string;
  company_id: string | null;
  company: string;
  status: string;
  app_access: boolean | null;
};

export default function Page() {
  return (
    <SuperAdminLiveTablePage<Row>
      icon="drivers"
      title="Drivers"
      sectionLabel="Fleet"
      description="Driver identities, company affiliation, account status and app access. Open a driver to inspect assignments, documents and administrative history."
      endpoint="/api/super-admin/users?role=driver"
      pageSize={50}
      emptyMessage="No drivers found."
      columns={[
        { key: 'driver', label: 'Driver', render: (row) => <div><strong>{row.name}</strong><div>{row.email}</div></div> },
        { key: 'company', label: 'Company', render: (row) => row.company_id ? <PlatformEntityLink entityType="company" entityId={row.company_id} compact>{row.company}</PlatformEntityLink> : row.company },
        { key: 'account', label: 'Account', render: (row) => <StatusChip value={row.status} /> },
        { key: 'app-access', label: 'App access', render: (row) => <StatusChip value={row.app_access === true ? 'enabled' : row.app_access === false ? 'disabled' : 'unknown'} /> },
        { key: 'phone', label: 'Phone', render: (row) => row.phone },
        { key: 'inspect', label: 'Action', render: (row) => <PlatformEntityLink entityType="driver" entityId={row.id} compact>View</PlatformEntityLink> },
      ]}
    />
  );
}