'use client';
import {useState,type ReactNode} from "react";
import Link from "next/link";
import {ClipboardList,FileClock,Handshake,MapPin,PackageCheck,PoundSterling,Truck,TrendingUp} from "lucide-react";
import JobList from "../../../../components/job-list";
import KpiCard from "../../../../components/kpi-card";
import Panel from "../../../../components/panel";
import StatusBadge from "../../../../components/status-badge";
import {Sheet,SheetContent,SheetHeader,SheetTitle,SheetDescription} from "../../../../components/ui/sheet";
import {Button} from "../../../../components/ui/button";
import { Alert } from "../../../../components/ui/alert";
import {CompanyJobSheetPanel} from "../../../../../../CompanyJobSheetPanel";
import {metricValue,unavailable,when} from "../../../../../../AdminDashboardShared";
import type {WorkspaceDataState,WorkspaceJob} from "../../../../../../useCompanyWorkspaceData";
import {classifyWorkspaceJobStage,normalizedJobStatus,workspaceJobOperationalLabel} from "../../../../../../../../../lib/jobs/workspaceJobStage";
import {tone,ref,money,place} from "../../../../../my-loads-detail-adapter";
import "../../../../hercules-source-scoped.css";
const textValue=(v:ReactNode):string|null=>typeof v==="number"&&Number.isFinite(v)?String(v):typeof v==="string"&&v!=="-"&&v!=="—"?v:null;
const route=(j:WorkspaceJob)=>place(j.pickup_location,j.pickup_postcode).city+" → "+place(j.delivery_location,j.delivery_postcode).city;

/** Broker and Customer: the shipper side of the exchange. */
export default function ShipperDashboard({broker,data,quoteJobs,quoteCount,financialValue,financialHint,marginValue,onOpen,additional}:{
 broker:boolean;data:WorkspaceDataState;quoteJobs:WorkspaceJob[];quoteCount:ReactNode;financialValue:ReactNode;financialHint?:string;marginValue?:ReactNode;onOpen:(job:WorkspaceJob)=>void;additional?:ReactNode;
}) {
  const [jobId,setJobId]=useState<string|null>(null);
  const base=broker?"/broker":"/customer";
  const quoteHref=broker?"/broker/bids":"/customer/quotes";
  const trackingHref=broker?"/broker/jobs":"/customer/tracking";
  const podHref=broker?"/broker/pod-review":"/customer/documents";
  const financeHref=broker?"/broker/finance":"/customer/invoices";
  const jobs=data.jobs.filter(j=>!!data.companyId&&j.company_id===data.companyId);
  const selected=jobs.find(j=>j.id===jobId)||null;
  const active=jobs.filter(j=>["awarded","allocated","in_progress"].includes(classifyWorkspaceJobStage(j)));
  const myLoads=[...jobs].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
  const awaitingDecision=quoteJobs.filter(j=>jobs.some(x=>x.id===j.id));
  const recentPods=jobs.filter(j=>j.pod_generated===true&&Boolean(j.pod_generated_at)).sort((a,b)=>String(b.pod_generated_at).localeCompare(String(a.pod_generated_at))).slice(0,5);
  const metric=(fn:()=>number|string)=>data.loading?null:data.datasets.jobs.limitedData?"Partial":textValue(metricValue(data,["jobs"],fn));
  const missingOr=(empty:string)=>unavailable(data,["jobs"])?"Transport data incomplete or unavailable.":empty;
  const listRows=active.slice(0,6).map(j=>({id:j.id,reference:ref(j),statusLabel:workspaceJobOperationalLabel(j),tone:tone(j),origin:place(j.pickup_location,j.pickup_postcode).city,destination:place(j.delivery_location,j.delivery_postcode).city,collectionAt:j.pickup_datetime,driverName:j.assigned_driver_id?"Driver assigned":null,etaAt:null,dropCount:null}));
  return (
    <>
      {data.error&&<Alert variant="destructive">{data.error}</Alert>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Loads posted" value={metric(()=>myLoads.filter(j=>normalizedJobStatus(j)!=="draft").length)} icon={Handshake} to={base+"/loads"} hint={!unavailable(data,["jobs"])?myLoads.filter(j=>normalizedJobStatus(j)==="draft").length+" drafts":undefined} />
        <KpiCard label="Quotes to review" value={textValue(quoteCount)} icon={ClipboardList} tone="accent" to={quoteHref} />
        <KpiCard label="Active shipments" value={metric(()=>active.length)} icon={Truck} to={trackingHref} />
        <KpiCard label="Delivered (14d)" value={null} icon={PackageCheck} tone="success" to={podHref} hint="Exact delivery timestamp not in this projection" />
        {broker ? (
          <>
            <KpiCard label="Brokered revenue" value={textValue(financialValue)} icon={PoundSterling} tone="info" to={financeHref} hint={financialHint} />
            <KpiCard label="Gross margin" value={textValue(marginValue)} icon={TrendingUp} tone="success" hint="Issued invoice net margin" to="/broker/margins" />
          </>
        ) : (
          <>
            <KpiCard label="To pay" value={textValue(financialValue)} icon={FileClock} tone="warning" to={financeHref} hint={financialHint} />
            <KpiCard label="On-time drops" value={null} icon={MapPin} tone="success" hint="Verified drop timestamps required" />
          </>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Quotes awaiting your decision" description="Compare and award from My loads" actions={<Link href={quoteHref} className="cursor-pointer text-xs font-medium text-primary hover:underline">Review quotes</Link>}>
          <ul className="divide-y">
            {awaitingDecision.slice(0, 6).map((l) => {
              const quotes = data.bids.filter(q=>q.job_id===l.id&&q.status==="submitted");
              const values=quotes.map(q=>q.bid_price_gbp??(q.currency?.toUpperCase()==="GBP"?q.amount:null));
              const best=values.length&&values.every((v):v is number=>typeof v==="number"&&Number.isFinite(v))?Math.min(...values):null;
              return (
                <li key={l.id}>
                  <Link href={quoteHref+"?job="+encodeURIComponent(l.id)} className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                    <div className="min-w-0 flex-1">
                      <p className="whitespace-normal break-words text-sm font-medium">{route(l)}</p>
                      <p className="whitespace-normal break-words text-xs text-muted-foreground">{ref(l)} · collect {when(l.pickup_datetime)} · {quotes.length} quotes</p>
                    </div>
                    <span className="text-right">
                      <span className="block text-sm font-semibold text-xd-deep-green">{money(best)}</span>
                      <span className="block text-xs text-muted-foreground">budget {money(l.budget_amount)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
            {awaitingDecision.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">{unavailable(data,["jobs","bids"])?"Quote decision data unavailable.":"No quotes waiting."}</li> : null}
          </ul>
        </Panel>
        <Panel title="Active shipments" description="Open a booking for tracking and lifecycle" actions={<Link href={trackingHref} className="cursor-pointer text-xs font-medium text-primary hover:underline">Tracking</Link>}>
          <JobList jobs={listRows} onOpen={setJobId} empty={missingOr("No active shipments.")} />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="My loads" description="Latest postings">
          <ul className="divide-y">
            {myLoads.slice(0, 6).map((l) => (
              <li key={l.id}>
                <Link href={base+"/loads?job="+encodeURIComponent(l.id)} className="flex cursor-pointer items-center justify-between gap-2 px-4 py-2.5 hover:bg-muted/40">
                  <span className="min-w-0">
                    <span className="block whitespace-normal break-words text-sm font-medium">{route(l)}</span>
                    <span className="block text-xs text-muted-foreground">{ref(l)} · {l.vehicle_type??"Vehicle not set"}</span>
                  </span>
                  <StatusBadge tone={tone(l)}>{workspaceJobOperationalLabel(l)}</StatusBadge>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Recent proof of delivery" actions={<Link href={podHref} className="cursor-pointer text-xs font-medium text-primary hover:underline">All POD</Link>}>
          <ul className="divide-y">
            {recentPods.map((p) => {
              const j=p;
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setJobId(p.id)} className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-muted/40">
                    <span className="min-w-0">
                      <span className="block whitespace-normal break-words text-sm font-medium">{ref(j)} · {j.delivery_location??j.delivery_postcode??"Delivery"}</span>
                      <span className="block whitespace-normal break-words text-xs text-muted-foreground">{when(p.pod_generated_at)}{p.client_signature_name?" · Signed by "+p.client_signature_name:""}</span>
                    </span>
                    <StatusBadge tone="success">POD generated</StatusBadge>
                  </button>
                </li>
              );
            })}
            {recentPods.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">{missingOr("No recorded proof of delivery.")}</li> : null}
          </ul>
        </Panel>
      </div>
      {additional}
      <Sheet open={!!selected} onOpenChange={open=>!open&&setJobId(null)}>
        <SheetContent className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:sm:max-w-xl">
          {selected&&<><SheetHeader className="border-b p-5"><SheetTitle>{ref(selected)}</SheetTitle><SheetDescription>{route(selected)}</SheetDescription></SheetHeader><div className="space-y-4 p-5"><Button variant="secondary" onClick={()=>onOpen(selected)}>Open full booking</Button><CompanyJobSheetPanel jobId={selected.id} mode={broker?"broker":"customer"} key={selected.id}/></div></>}
        </SheetContent>
      </Sheet>
    </>
  );
}
