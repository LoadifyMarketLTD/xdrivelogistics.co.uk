'use client';
import type { ReactNode } from 'react';
import { FilePen, Send, Award, XCircle } from 'lucide-react';
import type { Quote } from '../../../../../../../lib/types/database';
import DataTable, { type Column } from '../../components/data-table';
import KpiCard from '../../components/kpi-card';
import PageContainer from '../../components/page-container';
import PageHeader from '../../components/page-header';
import Panel from '../../components/panel';
import RouteCell from '../../components/route-cell';
import StatusBadge from '../../components/status-badge';
import TableToolbar from '../../components/table-toolbar';
import { Button } from '../../components/ui/button';
import type { Tone } from '../../lib/status';

type Props = {
 rows: Quote[]; available:boolean; loading:boolean;
 metrics: {draft:number;sent:number;accepted:number;declined:number}|null|undefined;
 tabs:{value:string;label:string;count?:number}[];tab:string;onTab:(v:string)=>void;
 search:string;onSearch:(v:string)=>void;page:number;onPage:(v:number)=>void;
 actions:(q:Quote)=>ReactNode;amount:(a:number|null,c:string)=>string;
 refresh:()=>void;create:()=>void;canCreate:boolean;filters:ReactNode;
};
export default function QuotesPage(p:Props){
 const metric=(key:'draft'|'sent'|'accepted'|'declined')=>p.metrics?.[key]==null?null:String(p.metrics[key]);
 const tone=(status:string):Tone=>status==='accepted'||status==='converted'?'success':status==='declined'?'danger':status==='sent'?'primary':'neutral';
 const columns:Column<Quote>[]=[
 {key:'customer',header:'Customer',cell:q=><span className="font-medium">{q.customer_name||'Not supplied'}</span>,sortValue:q=>q.customer_name},
 {key:'route',header:'Route',cell:q=><RouteCell origin={{city:q.pickup_location||'Not set',region:''}} destination={{city:q.delivery_location||'Not set',region:''}}/>},
 {key:'vehicle',header:'Vehicle',cell:q=>q.vehicle_type?.replace(/_/g,' ')||'Not supplied'},
 {key:'amount',header:'Amount',align:'right',cell:q=>p.amount(q.amount,q.currency),sortValue:q=>q.amount},
 {key:'status',header:'Status',cell:q=><StatusBadge tone={tone(q.status)}>{q.status}</StatusBadge>},
 {key:'created',header:'Created',cell:q=>new Date(q.created_at).toLocaleDateString('en-GB'),sortValue:q=>q.created_at},
 {key:'actions',header:'Actions',cell:p.actions}
 ];
 return <PageContainer>
 <PageHeader eyebrow="Freight exchange" title="Customer Quotes" description="Manage customer quotations from draft through conversion into a confirmed booking." actions={<><Button variant="secondary" disabled={p.loading} onClick={p.refresh}>Refresh</Button><Button disabled={!p.canCreate} onClick={p.create}>+ New Quote</Button></>}/>
 <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
 <KpiCard label="Draft quotes" value={metric('draft')} icon={FilePen}/>
 <KpiCard label="Submitted" value={metric('sent')} icon={Send} tone="accent"/>
 <KpiCard label="Accepted / converted" value={metric('accepted')} icon={Award} tone="success"/>
 <KpiCard label="Declined / withdrawn" value={metric('declined')} icon={XCircle} tone="neutral"/>
 </div>
 <Panel><TableToolbar search={p.search} onSearch={p.onSearch} placeholder="Customer, route or email" value={p.tab} onChange={p.onTab} filters={p.tabs}>{p.filters}</TableToolbar>
 <DataTable rows={p.rows} columns={columns} rowKey={q=>q.id} initialSort={{key:'created',dir:'desc'}} pageSize={12} pageIndex={p.page} onPageIndexChange={p.onPage} boundaryControls emptyTitle={p.loading?'Loading quotes...':!p.available?'Customer quotes unavailable. Refresh to retry.':'No quotes in this view'}/>
 </Panel></PageContainer>;
}
