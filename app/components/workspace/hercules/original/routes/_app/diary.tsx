'use client';
import { useMemo, useState, type ReactNode } from "react";

import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";


import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import StatusBadge from "../../components/status-badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { NativeSelect, NativeSelectOption } from "../../components/ui/native-select";
import { diaryConflicts, diaryDays, diarySchedule, londonDay, matchesDiary, moveDiary, type DiaryBooking, type DiaryStatus, type DiaryView } from "../../../diary-model";
import { classifyWorkspaceJobStage, workspaceJobOperationalLabel } from "../../../../../../../lib/jobs/workspaceJobStage";



import ExportMenu from "../../components/export-menu";
import { formatTime, plural } from "../../lib/format";
import type { Tone } from "../../lib/status";
import { cn } from "../../lib/utils";


const VIEWS = ["day", "week", "month"] as const;



const TONE_BG: Record<Tone, string> = {
  primary: "border-l-xd-royal bg-xd-royal/10",
  success: "border-l-xd-light-green bg-xd-deep-green/10",
  danger: "border-l-xd-danger bg-xd-danger/10",
  warning: "border-l-xd-warning bg-xd-warning/10",
  info: "border-l-xd-teal bg-xd-teal/10",
  neutral: "border-l-slate-400 bg-slate-50",
  accent: "border-l-xd-gold bg-xd-gold/10",
};
export type OriginalDiaryProps = {jobs:DiaryBooking[];onOpen:(id:string)=>void;initialDay?:string;conflictJobs?:DiaryBooking[];allowDriverFilter?:boolean;registerControls?:ReactNode;onList?:()=>void;onRefresh?:()=>void};
type Event = {job:DiaryBooking;kind:"Collection"|"Delivery";at:string};
const dayLabel=(day:string,options:Intl.DateTimeFormatOptions)=>new Date(day+"T12:00:00Z").toLocaleDateString("en-GB",{...options,timeZone:"UTC"});
const reference=(job:DiaryBooking)=>job.booking_reference||job.customer_reference||job.id;
const route=(job:DiaryBooking)=>(job.pickup_location||"Collection not supplied")+" → "+(job.delivery_location||"Delivery not supplied");
const tone=(job:DiaryBooking):Tone=>{const stage=classifyWorkspaceJobStage(job);return stage==="completed"?"success":stage==="in_progress"?"primary":stage==="allocated"?"info":stage==="awarded"?"accent":stage==="cancelled"?"danger":"neutral";};
export default function DiaryPage({jobs, onOpen, initialDay, conflictJobs, allowDriverFilter=false,registerControls,onList,onRefresh}:OriginalDiaryProps) {
  const todayKey=londonDay(new Date());
  const [day,setDay]=useState(initialDay&&/^\d{4}-\d{2}-\d{2}$/.test(initialDay)&&Number.isFinite(Date.parse(initialDay))?initialDay:todayKey);
  const [view,setView]=useState<DiaryView>("week");
  const [search,setSearch]=useState("");
  const [driver,setDriver]=useState("all");
  const [status,setStatus]=useState<DiaryStatus>("all");
  const conflicts=useMemo(()=>diaryConflicts(conflictJobs??jobs),[conflictJobs,jobs]);
  const filtered=useMemo(()=>jobs.filter(j=>matchesDiary(j,status,driver,search,conflicts)),[jobs,status,driver,search,conflicts]);
  const days=diaryDays(day,view);
  const {byDay,visible,bookingCount,unscheduled}=diarySchedule(filtered,days);
  const visibleConflicts=new Set(visible.filter(e=>conflicts.has(e.job.id)).map(e=>e.job.id)).size;
  const drivers=Array.from(new Map(jobs.filter(j=>j.assigned_driver_id&&j.driverName).map(j=>[j.assigned_driver_id!,j.driverName!])));
  const label=view==="month"?dayLabel(day,{month:"long",year:"numeric"}):view==="day"?dayLabel(day,{weekday:"long",day:"numeric",month:"long",year:"numeric"}):dayLabel(days[0],{day:"numeric",month:"short"})+" – "+dayLabel(days[6],{day:"numeric",month:"short",year:"numeric"});
  const exportData=()=>({filename:"xdrive-diary-"+day,title:"Transport diary ("+view+" view)",header:["Booking","Event","Scheduled time (UTC)","Collection","Delivery","Status"],rows:visible.map(({job,kind,at})=>[reference(job),kind,new Date(at).toISOString(),job.pickup_location||"",job.delivery_location||"",job.current_status||job.status])});
  const card=({job:j,kind,at}:Event,compact=false)=>(
    <button key={j.id+kind} type="button" onClick={()=>onOpen(j.id)} aria-label={kind+" "+reference(j)+", "+route(j)} className={cn("w-full cursor-pointer rounded-md border-l-[3px] px-2 py-1.5 text-left transition-shadow hover:shadow-sm",TONE_BG[tone(j)],conflicts.has(j.id)&&"ring-2 ring-xd-danger")} title={Array.from(conflicts.get(j.id)??[]).join(", ")||undefined}>
      <p className="flex justify-between gap-1 text-[11px] text-muted-foreground"><span className="tabular-nums">{formatTime(at)} · {kind}</span>{conflicts.has(j.id)?<AlertTriangle className="size-3 text-xd-danger"/>:null}</p>
      <p className="truncate text-xs font-medium">{route(j)}</p>
      {!compact?<p className="truncate text-[11px] text-muted-foreground">{reference(j)} · {workspaceJobOperationalLabel(j)}</p>:null}
      {!compact&&allowDriverFilter?<p className={cn("truncate text-[11px]",j.driverName?"text-muted-foreground":"font-medium text-[#8A5A00]")}>{j.driverName||(j.assigned_driver_id?"Assigned driver":"Driver not assigned")}</p>:null}
      {!compact&&conflicts.has(j.id)?<p className="text-xs text-xd-danger">{Array.from(conflicts.get(j.id)??[]).join(" · ")}</p>:null}
    </button>
  );
  return (
    <PageContainer className="max-w-none">
      <PageHeader
        eyebrow="Operations"
        title="Diary"
        meta={
          <>
            <StatusBadge tone="neutral" dot={false}>{plural(bookingCount, "booking")}</StatusBadge>
            {visibleConflicts ? <StatusBadge tone="danger">{visibleConflicts} in conflict</StatusBadge> : null}
          </>
        }
        description="Collections and deliveries by day, week or month. Overlapping bookings for the same driver or vehicle are flagged."
        actions={
          <>{onList&&<Button variant="secondary" onClick={onList}>List view</Button>}{onRefresh&&<Button variant="secondary" onClick={onRefresh}>Refresh</Button>}<ExportMenu table={exportData} disabled={visible.length === 0} /></>
        }
        toolbar={
          <>
            <div className="flex rounded-lg bg-muted p-0.5" role="group" aria-label="Calendar view">
              {VIEWS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setView(v);
                  }}
                  aria-pressed={view===v} className={cn("cursor-pointer rounded-md px-3 py-1 text-xs font-medium capitalize", view === v ? "bg-card shadow-sm" : "text-muted-foreground")}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" onClick={() => setDay(moveDiary(day,view,-1))} aria-label={`Previous ${view}`}><ChevronLeft className="size-4" /></Button>
              <Button variant="secondary" size="sm" onClick={() => setDay(todayKey)}>Today</Button>
              <Button variant="ghost" size="icon-sm" onClick={() => setDay(moveDiary(day,view,1))} aria-label={`Next ${view}`}><ChevronRight className="size-4" /></Button>
              <span className="pl-2 text-sm font-semibold">{label}</span>
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-1 sm:justify-end">
              <NativeSelect size="sm" aria-label="Calendar status" value={status} onChange={(e) => setStatus(e.target.value as DiaryStatus)}>
                <NativeSelectOption value="all">All bookings</NativeSelectOption>
                {allowDriverFilter&&<NativeSelectOption value="unassigned">Unassigned</NativeSelectOption>}
                <NativeSelectOption value="live">On the road</NativeSelectOption>
                <NativeSelectOption value="done">Delivered</NativeSelectOption>
                <NativeSelectOption value="conflicts">Conflicts ({conflicts.size})</NativeSelectOption>
              </NativeSelect>
              {allowDriverFilter&&drivers.length>0 ? (
                <NativeSelect size="sm" aria-label="Calendar driver" value={driver} onChange={(e) => setDriver(e.target.value)}>
                  <NativeSelectOption value="all">All drivers</NativeSelectOption>
                  {drivers.map(([id,name]) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
                </NativeSelect>
              ) : null}
              <Input type="search" aria-label="Search calendar" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search job, city, customer…" className="h-8 w-full sm:w-56" />
            </div>
          </>
        }
      />

      {registerControls&&<details className="rounded-md border p-3"><summary>Additional XDrive controls and filters</summary>{registerControls}</details>}
      {view === "day" ? (
        <Panel bodyClassName="divide-y">
          {visible.length === 0 ? <p className="p-10 text-center text-sm text-muted-foreground">No bookings on this day.</p> : null}
          {visible.map((event) => (
            <div key={event.job.id+event.kind} className="grid gap-3 p-3 sm:grid-cols-[110px_1fr]">
              <div className="text-sm">
                <p className="font-semibold tabular-nums">{formatTime(event.at)}</p>
                <p className="text-xs text-muted-foreground">{event.kind}</p>
              </div>
              <div className="space-y-1">
                {card(event)}
                {conflicts.has(event.job.id) ? <p className="text-xs font-medium text-xd-danger">{Array.from(conflicts.get(event.job.id)??[]).join(" · ")}</p> : null}
              </div>
            </div>
          ))}
        </Panel>
      ) : view === "week" ? (
        <Panel bodyClassName="overflow-x-auto">
          <div className="grid min-w-[980px] grid-cols-7 divide-x">
            {days.map((d) => {
              const key = d;
              const list = byDay.get(key) ?? [];
              const isToday = key === todayKey;
              return (
                <div key={key} className="flex min-h-[540px] flex-col">
                  <div className={cn("border-b px-3 py-2.5", isToday && "bg-accent")}>
                    <p className={cn("text-sm font-semibold", isToday && "text-primary")}>{dayLabel(d,{weekday:"short",day:"numeric",month:"short"})}</p>
                    <p className="text-xs text-muted-foreground">{plural(new Set(list.map(e=>e.job.id)).size, "booking")}</p>
                  </div>
                  <div className="flex flex-1 flex-col gap-1.5 p-2">
                    {list.map((j) => card(j))}
                    {list.length === 0 ? <p className="pt-6 text-center text-xs text-muted-foreground">Nothing booked</p> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      ) : (
        <Panel bodyClassName="overflow-x-auto">
          <div className="grid min-w-[760px] grid-cols-7 border-b bg-muted/60 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
          </div>
          <div className="grid min-w-[760px] grid-cols-7">
            {days.map((d) => {
              const key = d;
              const list = byDay.get(key) ?? [];
              const inMonth = key.startsWith(day.slice(0,7));
              return (
                <div key={key} className={cn("min-h-28 space-y-1 border-r border-b p-1.5", !inMonth && "bg-muted/30 opacity-60")}>
                  <button type="button" aria-label={dayLabel(key,{dateStyle:"full"})} onClick={()=>{setDay(key);setView("day");}} className={cn("text-xs font-semibold", key === todayKey && "text-primary")}>{Number(key.slice(-2))}</button>
                  {list.slice(0, 3).map((j) => card(j, true))}
                  {list.length > 3 ? (
                    <button type="button" className="cursor-pointer text-[11px] font-medium text-primary hover:underline" onClick={() => { setDay(key);setView("day"); }}>
                      +{list.length - 3} more
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </Panel>
      )}
      {unscheduled.length>0&&<details className="rounded-md border p-3"><summary>Bookings without a valid collection or delivery date ({unscheduled.length})</summary>{unscheduled.map(j=><Button key={j.id} variant="secondary" onClick={()=>onOpen(j.id)}>{reference(j)} · {route(j)}</Button>)}</details>}
    </PageContainer>
  );
}
