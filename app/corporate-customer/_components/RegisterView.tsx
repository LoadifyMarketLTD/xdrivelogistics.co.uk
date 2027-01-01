'use client';
import DataTable from '../../components/workspace/hercules/original/components/data-table';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { useState } from 'react';
const labels:Record<string,string>={id:'Reference',request_id:'Request',booking_id:'Booking',shipment_id:'Shipment',amount_minor:'Amount',valid_until:'Valid until',created_at:'Created',verified_at:'Verified',status:'Status'};
export default function RegisterView({title,rows,columns}:{title:string;rows:Record<string,unknown>[];columns:string[]}){
 const [search,setSearch]=useState('');
 const filtered=rows.filter(r=>Object.values(r).some(v=>String(v??'').toLowerCase().includes(search.toLowerCase())));
 return <PageContainer><PageHeader eyebrow="Corporate Customer" title={title} toolbar={<Input aria-label="Search records" placeholder="Search records" value={search} onChange={e=>setSearch(e.target.value)}/>}/><Panel><DataTable<Record<string,unknown>> rows={filtered} rowKey={r=>String(r.id)} columns={columns.map(c=>({key:c,header:labels[c]??c,sortValue:r=>String(r[c]??''),cell:r=>c==='status'?<StatusBadge tone="neutral">{String(r[c]??'Pending')}</StatusBadge>:c==='amount_minor'?new Intl.NumberFormat('en-GB',{style:'currency',currency:typeof r.currency==='string' ? r.currency : 'GBP'}).format(Number(r[c])/100):String(r[c]??'Pending')}))} emptyTitle="No records" emptyDescription="No matching records to display."/></Panel></PageContainer>;
}