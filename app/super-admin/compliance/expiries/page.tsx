'use client';

import { documentLabel } from '@/app/super-admin/_lib/documentLabels';

import SuperAdminLiveTablePage from '@/app/super-admin/_components/SuperAdminLiveTablePage';
import { StatusChip } from '@/app/super-admin/_components/superAdminFormatters';

type Row = {
  id: string;
  entity_type: string;
  entity_name: string;
  company_name: string;
  doc_type: string;
  status: string;
  expiry_date: string;
  days_until_expiry: number;
  is_expired: boolean;
  expires_soon: boolean;
};

export default function Page() {
  return (
    <SuperAdminLiveTablePage<Row>
      icon="⏰"
      title="Expiry Tracking"
      sectionLabel="Compliance"
      description="Upcoming and overdue document expiries across all companies — sorted by earliest expiry."
      endpoint="/api/super-admin/compliance?section=expiries&limit=250"
      summaryField="summary"
      emptyMessage="No document expiry records found."
      columns={[
        {
          key: 'entity',
          label: 'Owner',
          render: (row) => (
            <div>
              <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>{row.entity_name}</div>
              <div style={{ fontSize: '0.875rem', color: '#667085' }}>{row.entity_type}</div>
            </div>
          ),
        },
        {
          key: 'company',
          label: 'Company',
          render: (row) => <span style={{ fontSize: '0.875rem' }}>{row.company_name}</span>,
        },
        {
          key: 'doc_type',
          label: 'Document',
          render: (row) => <span style={{ fontSize: '0.875rem' }}>{documentLabel(row.doc_type, row.entity_type)}</span>,
        },
        {
          key: 'status',
          label: 'Doc Status',
          render: (row) => <StatusChip value={row.is_expired ? 'expired' : row.status} />,
        },
        {
          key: 'expiry_date',
          label: 'Expiry Date',
          render: (row) => (
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: row.is_expired ? '#D92D20' : row.expires_soon ? '#F5A300' : '#667085' }}>
              {row.expiry_date}
            </span>
          ),
        },
        {
          key: 'days_until_expiry',
          label: 'Days',
          render: (row) => (
            <span style={{
              fontSize: '0.875rem', fontWeight: 700,
              color: row.is_expired ? '#D92D20' : row.days_until_expiry <= 7 ? '#D92D20' : row.days_until_expiry <= 30 ? '#F5A300' : '#168553',
            }}>
              {row.is_expired ? `${Math.abs(row.days_until_expiry)}d ago` : `${row.days_until_expiry}d`}
            </span>
          ),
        },
      ]}
    />
  );
}
