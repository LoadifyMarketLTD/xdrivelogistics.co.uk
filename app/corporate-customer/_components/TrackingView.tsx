'use client';
import {useState} from 'react';
import {CircleDot,Clock,MapPin,PackageCheck,Truck} from 'lucide-react';
import KpiCard from '../../components/workspace/hercules/original/components/kpi-card';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import {Input} from '../../components/workspace/hercules/original/components/ui/input';
import {cn} from '../../components/workspace/hercules/original/lib/utils';
type Job={id:string;reference:string;status:string;customer:string;origin:{city:string};destination:{city:string};etaAt?:string;deliveryAt?:string};
const formatNumber=(n:number)=>String(n);
const formatTime=(s?:string)=>s?new Date(s).toLocaleTimeString('en-GB'):'Unavailable';
const matches=(q:string,...v:string[])=>v.join(' ').toLowerCase().includes(q.toLowerCase());
const JOB_STATUS:Record<string,{tone:'neutral'|'success'|'primary';label:string}>={accepted:{tone:'neutral',label:'Accepted'},in_transit:{tone:'primary',label:'In transit'},delivered:{tone:'success',label:'Delivered'},pending:{tone:'neutral',label:'Pending'},allocated:{tone:'neutral',label:'Allocated'}};
const STAGES = [
  { label: "Accepted", icon: CircleDot, statuses: ["accepted"] },
  { label: "To collection", icon: Truck, statuses: ["to_collection", "at_collection"] },
  { label: "Loaded", icon: PackageCheck, statuses: ["collected"] },
  { label: "To delivery", icon: MapPin, statuses: ["in_transit", "at_delivery", "delayed"] },
  // Drops resolved but POD outstanding is not delivered (D1).
  { label: "POD due", icon: CircleDot, statuses: ["pod_pending"] },
  { label: "Delivered", icon: PackageCheck, statuses: ["delivered"] },
] as const;

function stageIndex(job: Job) {
  return STAGES.findIndex((s) => (s.statuses as readonly string[]).includes(job.status));
}

export default function TrackingPage({jobs}:{jobs:Job[]}) {

  const [search, setSearch] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const live = jobs.filter((j) => j.status !== "delivered");
  const rows = live
    .filter((j) => matches(search, j.reference, j.customer, j.origin.city, j.destination.city))
    .sort((a, b) => Number(b.status === "delayed") - Number(a.status === "delayed") || (a.etaAt ?? "").localeCompare(b.etaAt ?? ""));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Operations"
        title="Collection and Delivery Tracking"
        description="Milestone tracking for every live consignment, from dispatch to signed delivery."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Awaiting collection" value={formatNumber(live.filter((j) => j.status === "to_collection" || j.status === "at_collection").length)} icon={Truck} tone="info" />
        <KpiCard label="On the road" value={formatNumber(live.filter((j) => j.status === "in_transit" || j.status === "collected" || j.status === "at_delivery").length)} icon={MapPin} />
        <KpiCard label="Running late" value={null} icon={Clock} tone="danger" />
        <KpiCard label="Avg delay" value={null} icon={Clock} tone="warning" hint="Delayed jobs only" />
      </div>
      <Panel>
        <div className="p-3"><Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search consignments"/></div>
        <ul className="divide-y">
          {rows.map((j) => {
            const at = stageIndex(j);
            const vehicle = undefined as {registration:string}|undefined;
            return (
              <li key={j.id}>
                <button
                  type="button"
                  onClick={() => setJobId(j.id)}
                  className="grid w-full cursor-pointer gap-4 px-4 py-4 text-left transition-colors hover:bg-muted/40 lg:grid-cols-[260px_1fr_140px] lg:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold">{j.reference}</span>
                      <StatusBadge tone={(JOB_STATUS[j.status] ?? JOB_STATUS.pending).tone}>{(JOB_STATUS[j.status] ?? JOB_STATUS.pending).label}</StatusBadge>
                    </div>
                    <p className="truncate pt-1 text-sm font-medium">{j.origin.city} â†’ {j.destination.city}</p>
                    <p className="truncate text-xs text-muted-foreground">{j.customer} Â· {vehicle?.registration}</p>
                  </div>
                  <ol className="flex items-center">
                    {STAGES.map((s, i) => {
                      const done = i <= at;
                      const current = i === at;
                      const late = current && j.status === "delayed";
                      return (
                        <li key={s.label} className={cn("flex items-center", i < STAGES.length - 1 && "flex-1")}>
                          <div className="flex flex-col items-center gap-1">
                            <span
                              className={cn(
                                "flex size-7 items-center justify-center rounded-full border-2 bg-card",
                                done ? "border-primary text-primary" : "border-border text-muted-foreground/50",
                                current && "bg-primary text-primary-foreground",
                                late && "border-xd-danger bg-xd-danger text-white",
                              )}
                            >
                              <s.icon className="size-3.5" />
                            </span>
                            <span className={cn("hidden text-[10px] whitespace-nowrap sm:block", done ? "text-foreground" : "text-muted-foreground")}>
                              {s.label}
                            </span>
                          </div>
                          {i < STAGES.length - 1 ? (
                            <span className={cn("mx-1 h-0.5 flex-1 rounded sm:mb-4", i < at ? "bg-primary" : "bg-border")} />
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                  <div className="lg:text-right">
                    <p className="text-xs text-muted-foreground">ETA</p>
                    <p className={cn("text-lg font-semibold tabular-nums", j.status === "delayed" && "text-xd-danger")}>{formatTime(j.etaAt)}</p>
                    {j.status === "delayed" ? (
                      <p className="text-xs text-xd-danger">booked {formatTime(j.deliveryAt)}</p>
                    ) : null}
                  </div>
                </button>
              </li>
            );
          })}
          {rows.length === 0 ? <li className="p-10 text-center text-sm text-muted-foreground">No live consignments match.</li> : null}
        </ul>
      </Panel>
      {jobId ? <Panel title="Consignment details" actions={<button onClick={()=>setJobId(null)}>Close</button>}><p className="p-4 text-sm">Reference: {jobs.find(j=>j.id===jobId)?.reference}. Live GPS and ETA are not available.</p></Panel> : null}
    </PageContainer>
  );
}
