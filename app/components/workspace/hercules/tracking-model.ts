import { classifyWorkspaceJobStage, normalizedJobStatus } from '../../../../lib/jobs/workspaceJobStage';
import { isDeliveredAwaitingPod } from '../../../../lib/jobs/podCompletion';
import type { ReactNode } from 'react';
import type { WorkspaceJob } from '../useCompanyWorkspaceData';
export type TrackingRow = { job: WorkspaceJob; etaAt?: string | null; etaFresh?: boolean; delayed: boolean; vehicle?: string | null; detail?: string | null; trackingState?: ReactNode };
export const trackingStages=['Allocated / accepted','To collection','Loaded','To delivery','POD due','Delivered'] as const;
export function trackingStageIndex(job: WorkspaceJob) {
  const status=normalizedJobStatus(job);
  if (isDeliveredAwaitingPod(job)) return 4;
  if (classifyWorkspaceJobStage(job)==='completed') return 5;
  if (['in_transit','on_site_delivery'].includes(status)) return 3;
  if (status==='loaded') return 2;
  if (['on_my_way','on_site_pickup'].includes(status)) return 1;
  if (['allocated','accepted'].includes(status) || classifyWorkspaceJobStage(job)==='allocated') return 0;
  // Commercial award is not driver acceptance.
  return -1;
}
export function trackingMetrics(rows: TrackingRow[], available: boolean) {
  if(!available)return {awaiting:null,road:null,late:null,delay:null};
  const live=rows.filter(r=>['awarded','allocated','in_progress'].includes(classifyWorkspaceJobStage(r.job)));
  const late=live.filter(r=>r.delayed);
  const delays=late.map(r=>r.etaFresh && r.etaAt && r.job.delivery_datetime ? Math.max(0,(Date.parse(r.etaAt)-Date.parse(r.job.delivery_datetime))/60000):NaN);
  return {awaiting:live.filter(r=>trackingStageIndex(r.job)===1).length,road:live.filter(r=>[2,3].includes(trackingStageIndex(r.job))).length,late:late.length,delay:!late.length?'None late':delays.every(Number.isFinite)?Math.round(delays.reduce((a,b)=>a+b,0)/delays.length)+' min':null};
}
