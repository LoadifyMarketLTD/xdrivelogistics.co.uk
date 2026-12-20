'use client';
import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, BellOff, RefreshCw, Info, OctagonAlert } from "lucide-react";

import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";
import { Button, buttonVariants } from "../../components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "../../components/ui/empty";
import { actionCounts,actionCategory,actionMatches,actionPriority,actionRangeRows,actionTitle,type ActionCentreEvent,type ActionFilter } from "../../../action-centre-model";
import { ACTION_CENTRE_ROLE_PREFIX,getNotificationsRoute,type ActionCentreRole } from "../../../../actionCentreConfig";

import { formatDateTime } from "../../lib/format";

import { cn } from "../../lib/utils";


export type OriginalAlertsProps = {rows:ActionCentreEvent[];role:ActionCentreRole;loading:boolean;error:string;available:boolean;dateRange:string;since:number;onDateRange:(v:string)=>void;onRefresh:()=>void};
const ICON = {high:OctagonAlert,medium:AlertTriangle,low:Info};
const ICON_BG = {high:"bg-xd-danger/10 text-xd-danger",medium:"bg-xd-warning/10 text-[#8A5A00]",low:"bg-xd-teal/10 text-[#0B746B]"};
function date(value:string){return Number.isFinite(Date.parse(value))?formatDateTime(value):"Date unavailable";}
export function actionHref(row:ActionCentreEvent,role:ActionCentreRole){
  const fallback=getNotificationsRoute(role);
  const href=row.cta_href;
  if(!href?.startsWith(ACTION_CENTRE_ROLE_PREFIX[role])||href.includes("\\"))return fallback;
  try {
    const url=new URL(href,"https://xdrivelogistics.co.uk");
    if(url.origin!=="https://xdrivelogistics.co.uk"||!url.pathname.startsWith(ACTION_CENTRE_ROLE_PREFIX[role]))return fallback;
    return url.pathname+url.search+url.hash;
  } catch { return fallback; }
}
export default function AlertsPage({rows:input,role,loading,error,available,dateRange,since,onDateRange,onRefresh}:OriginalAlertsProps) {
  const [filter,setFilter]=useState<ActionFilter>("all");
  const [category,setCategory]=useState("all");
  const [search,setSearch]=useState("");
  const [page,setPage]=useState(0);
  const data=available?actionRangeRows(input,since):[];
  const counts=actionCounts(data,available);
  const categories=["all",...new Set(data.map(actionCategory))];
  const safe=categories.includes(category)?category:"all";
  const rows=data.filter(row=>actionMatches(row,filter,safe,search));
  const pages=Math.max(1,Math.ceil(rows.length/20)), current=Math.min(page,pages-1);
  const value=(n:number|null)=>n===null?null:String(n);
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Overview"
        title="Operational Alerts"
        description="Operational alerts, prioritised actions and workspace notifications. Open the linked XDrive record to review or resolve an action."
        actions={
          <>
            <select aria-label="Alert date range" className="h-8 rounded-md border bg-card px-3 text-sm" value={dateRange} onChange={e=>{onDateRange(e.target.value);setPage(0);}}><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option></select>
            <Button variant="secondary" disabled={loading} onClick={onRefresh}><RefreshCw className="size-4" /> {loading?"Refreshing...":"Refresh view"}</Button>
            {role==="driver"&&<Link href="/driver/messages" className={buttonVariants({variant:"secondary"})}>Messages</Link>}
          </>
        }
      />
      {error&&<p role="alert">{error}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Open alerts" value={value(counts.open)} icon={AlertTriangle} />
        <KpiCard label="Failed" value={value(counts.failed)} icon={OctagonAlert} tone="danger" />
        <KpiCard label="In progress" value={value(counts.pending)} icon={AlertTriangle} tone="warning" />
        <KpiCard label="Other updates" value={value(counts.other)} icon={Info} tone="info" />
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={v=>{setSearch(v);setPage(0);}}
          placeholder="Search alerts…"
          value={filter}
          onChange={v=>{setFilter(v);setPage(0);}}
          filters={[
            { value: "open", label: "Open", count: counts.open??undefined },
            { value: "failed", label: "Failed", count: counts.failed??undefined },
            { value: "pending", label: "In progress", count: counts.pending??undefined },
            { value: "other", label: "Other updates", count: counts.other??undefined },
            { value: "all", label: "All actions", count: counts.all??undefined },
          ]}
        />
        <div className="flex gap-1.5 overflow-x-auto border-b px-4 py-2.5">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {setCategory(c);setPage(0);}} aria-pressed={safe===c}
              className={cn(
                "h-7 shrink-0 cursor-pointer rounded-full border px-3 text-xs font-medium",
                safe === c ? "border-primary bg-accent text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {c==="all"?"All":c}
            </button>
          ))}
        </div>
        {!available?<p className="p-10 text-center text-sm text-muted-foreground" role="status">{loading?"Loading alerts...":"Alert records unavailable. Totals are not confirmed."}</p>:rows.length === 0 ? (
          <Empty className="py-14">
            <EmptyHeader>
              <EmptyMedia variant="icon"><BellOff /></EmptyMedia>
              <EmptyTitle>All clear</EmptyTitle>
              <EmptyDescription>No alerts match this view.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y">
            {rows.slice(current*20,(current+1)*20).map((a) => {
              const priority=actionPriority(a.status),Icon=ICON[priority];
              return (
                <li key={a.id} className={cn("flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center")}>
                  <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", ICON_BG[priority])}>
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{actionTitle(a)}</p>
                      <StatusBadge tone={priority==="high"?"danger":priority==="medium"?"warning":"neutral"}>{a.status}</StatusBadge>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{actionCategory(a)}</span>
                    </div>
                    <p className="pt-0.5 text-sm text-muted-foreground">{a.source==="operational"?"Current operational action derived from XDrive data":"Workspace notification"}</p>
                    <p className="pt-1 text-xs text-muted-foreground">{date(a.created_at)}{a.event_id?" · "+a.event_id.slice(0,8).toUpperCase():""}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Link href={actionHref(a,role)} className={buttonVariants({variant:"secondary",size:"sm"})}>Open details</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {available&&pages>1&&<nav className="flex items-center justify-end gap-2 border-t p-3" aria-label="Pagination"><span className="text-sm">{current*20+1}–{Math.min((current+1)*20,rows.length)} of {rows.length}</span><Button size="sm" variant="secondary" disabled={!current} onClick={()=>setPage(current-1)}>Previous</Button><Button size="sm" variant="secondary" disabled={current>=pages-1} onClick={()=>setPage(current+1)}>Next</Button></nav>}
      </Panel>
    </PageContainer>
  );
}
