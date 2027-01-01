'use client';

import { useState } from 'react';
import SuperAdminLiveTablePage from '@/app/super-admin/_components/SuperAdminLiveTablePage';
import PlatformEntityLink from '@/app/super-admin/_components/control-plane/PlatformEntityLink';
import { formatDateTime } from '@/app/super-admin/_components/superAdminFormatters';
import { Button } from "@/app/components/workspace/hercules/original/components/ui/button";

type Row = {
  id: string;
  company_id: string | null;
  company_name: string;
  reviewer_user_id: string | null;
  reviewed_user_id: string | null;
  reviewer_company_id: string | null;
  reviewer_company_name: string | null;
  job_id: string | null;
  rating: number | null;
  comment: string | null;
  created_at: string;
};

export default function Page() {
  const [scope,setScope]=useState<'triage'|'all'>('triage');
  return <SuperAdminLiveTablePage<Row>
    key={scope}
    icon="support"
    title="Complaints & Reviews"
    sectionLabel="Support"
    description="Review triage and commercial feedback. A low rating is a signal for investigation, not a confirmed complaint."
    endpoint={'/api/super-admin/support?section=complaints&reviewScope='+scope}
    summaryField="summary"
    noteField="note"
    showTotal
    mobileCards
    pageSize={50}
    emptyMessage={scope==='triage'?'No low-rated reviews found. Formal complaints are not measured by this source.':'No reviews found.'}
    toolbar={<div role="group" aria-label="Review scope" style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      <Button type="button" size="lg" variant="secondary" aria-pressed={scope==='triage'} style={{background:scope==='triage'?'#0B2F6B':'#fff',color:scope==='triage'?'#fff':'#0B2F6B'}} onClick={()=>setScope('triage')}>Review triage (1–2 stars)</Button>
      <Button type="button" size="lg" variant="secondary" aria-pressed={scope==='all'} style={{background:scope==='all'?'#0B2F6B':'#fff',color:scope==='all'?'#fff':'#0B2F6B'}} onClick={()=>setScope('all')}>All reviews</Button>
    </div>}
    columns={[
      {
        key: 'company', label: 'Reviewed company',
        render: (row) => row.company_id
          ? <PlatformEntityLink entityType="company" entityId={row.company_id} compact>{row.company_name}</PlatformEntityLink>
          : row.company_name,
      },
      {
        key:'reviewed_user',label:'Reviewed user',
        render:row=>row.reviewed_user_id?<PlatformEntityLink entityType="user" entityId={row.reviewed_user_id} compact>Inspect user</PlatformEntityLink>:'Not recorded',
      },
      {
        key:'reviewer',label:'Reviewer',
        render:row=><div style={{display:'grid',gap:4}}>
          {row.reviewer_company_id?<PlatformEntityLink entityType="company" entityId={row.reviewer_company_id} compact>{row.reviewer_company_name??'Reviewer company'}</PlatformEntityLink>:null}
          {row.reviewer_user_id?<PlatformEntityLink entityType="user" entityId={row.reviewer_user_id} compact>Inspect reviewer</PlatformEntityLink>:null}
          {!row.reviewer_company_id&&!row.reviewer_user_id?'Not recorded':null}
        </div>,
      },
      {
        key: 'rating', label: 'Rating',
        render: (row) => <strong style={{ background: row.rating != null && row.rating > 2 && row.rating <= 3 ? '#F59E0B' : 'transparent', color: row.rating==null?'#4B5563':row.rating <= 2 ? '#C62828' : row.rating <= 3 ? '#0A234F' : '#1F7A3D' }}>
          {row.rating != null ? `${row.rating}/5` : 'Not recorded'}
        </strong>,
      },
      {
        key: 'comment', label: 'Comment',
        render: (row) => <span style={{ color: '#4B5563',whiteSpace:'pre-wrap',overflowWrap:'anywhere' }}>{row.comment ?? 'Not recorded'}</span>,
      },
      {key:'job',label:'Job',render:row=>row.job_id?<PlatformEntityLink entityType="job" entityId={row.job_id} compact>Inspect job</PlatformEntityLink>:'Not recorded'},
      {
        key: 'created_at', label: 'Date',
        render: (row) => formatDateTime(row.created_at),
      },
    ]}
  />;
}
