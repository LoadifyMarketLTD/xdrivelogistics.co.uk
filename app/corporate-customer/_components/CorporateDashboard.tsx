import Link from 'next/link';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import { ClipboardList, FileClock, Handshake, MapPin, PackageCheck, Truck } from 'lucide-react';
import KpiCard from '../../components/workspace/hercules/original/components/kpi-card';
import Panel from '../../components/workspace/hercules/original/components/panel';
type TransportRequest = {id:string; collection_address:string; delivery_address:string; status:string; created_at:string};
export default function CorporateDashboard({requests, commercial, preview=false}: {requests:TransportRequest[]; commercial?: {quotes:number; shipments:number; pods:number}; preview?:boolean}) {
  const href=(section:string)=>(preview?'/visual-fixture':'')+'/corporate-customer/'+section;
  return <PageContainer><PageHeader eyebrow="Corporate Customer workspace" title="Corporate Customer Dashboard" description="Manage transport requests, quotations, shipments and invoices."/>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <KpiCard label="Recent transport requests" value={String(requests.length)} icon={Handshake} to={href("request-quote")}/>
      <KpiCard label="Quotes to review" value={commercial ? String(commercial.quotes) : null} icon={ClipboardList} tone="accent" to={href("quotes")}/>
      <KpiCard label="Active shipments" value={commercial ? String(commercial.shipments) : null} icon={Truck} to={href("tracking")}/>
      <KpiCard label="Delivered (14d)" value={null} icon={PackageCheck} tone="success" to={href("documents")}/>
      <KpiCard label="To pay" value={null} icon={FileClock} tone="warning" to={href("invoices")}/>
      <KpiCard label="On-time drops" value={null} icon={MapPin} tone="success"/>
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      {['Quotes awaiting your decision','Active shipments','My transport requests','Recent proof of delivery'].map(title => <Panel key={title} title={title} actions={<Link className="cursor-pointer text-xs font-medium text-primary hover:underline" href={href(title==="Quotes awaiting your decision"?"quotes":title==="Active shipments"?"tracking":title==="Recent proof of delivery"?"documents":"request-quote")}>View all</Link>}>{title === 'My transport requests' ? <ul className="divide-y">{requests.length ? requests.map(r => <li key={r.id} className="p-3 text-sm"><div>{r.collection_address} to {r.delivery_address}</div><StatusBadge tone={r.status==="accepted"?"success":r.status==="cancelled"?"danger":"neutral"}>{r.status}</StatusBadge></li>) : <li className="p-6 text-sm">No transport requests.</li>}</ul> : <p className="p-6 text-center text-sm text-muted-foreground">{commercial ? (title === 'Quotes awaiting your decision' ? commercial.quotes + ' quotations to review' : title === 'Active shipments' ? commercial.shipments + ' active shipments' : commercial.pods + ' verified delivery documents') : 'Data connection pending.'}</p>}</Panel>)}
    </div>
  </PageContainer>;
}
