'use client';

import { useState } from 'react';
import styles from '../../compliance/documents/documentReview.module.css';
import SuperAdminLiveTablePage from '@/app/super-admin/_components/SuperAdminLiveTablePage';
import PlatformEntityLink from '@/app/super-admin/_components/control-plane/PlatformEntityLink';

type Row = {
  id: string;
  resource: 'driver' | 'vehicle';
  name: string;
  company_id: string | null;
  company_name: string;
  identity_evidence: number;
  evidence: { total: number; verifiedCurrent: number; expired: number; pending: number; rejected: number; unavailable: number };
};

export default function Page() {
  const [resource, setResource] = useState<'driver' | 'vehicle'>('driver');
  return <SuperAdminLiveTablePage<Row>
    icon="fleet-compliance"
    title="Fleet Compliance Status"
    sectionLabel="Fleet"
    description="Driver and vehicle evidence, including resources without documents. Evidence counts do not establish complete compliance or operational eligibility."
    key={resource}
    endpoint={`/api/super-admin/fleet/compliance?resource=${resource}`}
    toolbar={<div className={styles.tabs} role="group" aria-label="Fleet resource">{(['driver', 'vehicle'] as const).map(value => <button key={value} type="button" aria-pressed={resource === value} onClick={() => setResource(value)}>{value === 'driver' ? 'Drivers' : 'Vehicles'}</button>)}</div>}
    pageSize={25}
    showTotal
    mobileCards
    emptyMessage={`No ${resource === 'driver' ? 'drivers' : 'vehicles'} found.`}
    columns={[
      { key: 'resource', label: resource === 'driver' ? 'Driver' : 'Vehicle', render: row => <strong>{row.name}</strong> },
      { key: 'company', label: 'Company', render: row => row.company_name },
      { key: 'evidence', label: 'Evidence', render: row => <div><strong>{row.evidence.total} records</strong><div>{row.evidence.verifiedCurrent} verified and current</div>{resource === 'driver' && <div>{row.identity_evidence} canonical identity records</div>}</div> },
      { key: 'attention', label: 'Review', render: row => <div>{row.evidence.expired} expired · {row.evidence.pending} pending<div>{row.evidence.rejected} rejected · {row.evidence.unavailable} unavailable</div></div> },
      { key: 'assessment', label: 'Full assessment', render: () => <span title="All applicable requirements have not been evaluated by this register.">Not assessed</span> },
      { key: 'action', label: 'Action', render: row => <PlatformEntityLink entityType={row.resource} entityId={row.id} compact>View</PlatformEntityLink> },
    ]}
  />;
}