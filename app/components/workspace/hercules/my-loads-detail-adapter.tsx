'use client';
import {LOAD_STATUS,LOAD_VISIBILITY,type Tone} from './original/lib/status';
import type { WorkspaceJob, WorkspaceBid } from '../useCompanyWorkspaceData';
import { classifyWorkspaceJobStage, normalizedJobStatus, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';

export type Role = 'broker' | 'customer' | 'admin' | 'driver';
export type Filter = 'all' | 'draft' | 'open' | 'quoted' | 'awarded' | 'allocated' | 'in_progress' | 'completed' | 'expired' | 'cancelled';
export const filters: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'draft', label: 'Drafts' },
  { value: 'open', label: 'Published' }, { value: 'quoted', label: 'Quoted' },
  { value: 'awarded', label: 'Awarded' }, { value: 'allocated', label: 'Allocated' },
  { value: 'in_progress', label: 'In progress' }, { value: 'completed', label: 'Completed' },
  { value: 'expired', label: 'Expired' }, { value: 'cancelled', label: 'Cancelled' }
];
export const ref = (job: WorkspaceJob) => job.load_reference || job.load_ref || 'XDL-' + job.id.slice(0, 8).toUpperCase();
export const money = (value: number | null | undefined, currency = 'GBP') => typeof value === 'number' && Number.isFinite(value) ? new Intl.NumberFormat('en-GB', { style: 'currency', currency: /^[A-Z]{3}$/.test(currency) ? currency : 'GBP' }).format(value) : 'Not recorded';
export const when = (value?: string | null) => value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleString('en-GB', {dateStyle:'medium',timeStyle:'short'}) : 'Not recorded';
export const place = (town?: string | null, postcode?: string | null) => ({city: town || postcode || 'Not recorded', region: postcode || ''});
export function loadVisibilityMeta(job:WorkspaceJob):{label:string;tone:Tone}{
 if(normalizedJobStatus(job)==='draft')return {label:'Private',tone:'neutral'};
 if(job.direct_invite_company_id||job.exchange_visibility==='direct')return LOAD_VISIBILITY.direct;
 if(job.visibility_group_id)return LOAD_VISIBILITY.private_group;
 if(job.exchange_visibility==='exchange')return LOAD_VISIBILITY.public;
 return {label:job.exchange_visibility==='private'?'Private':'Not recorded',tone:'neutral'};
}
export function loadStatusMeta(job:WorkspaceJob,quoteCount:number):{label:string;tone:Tone}{
 const stage=classifyWorkspaceJobStage(job),status=normalizedJobStatus(job);
 if(status==='draft')return LOAD_STATUS.draft;
 if(stage==='open')return status==='quoted'||quoteCount>0?LOAD_STATUS.quoted:LOAD_STATUS.open;
 if(stage==='awarded')return LOAD_STATUS.awarded;
 if(stage==='expired')return LOAD_STATUS.expired;
 return {label:workspaceJobOperationalLabel(job),tone:tone(job)};
}
export const pending = (bids: WorkspaceBid[]) => bids.filter(b => b.status === 'submitted' && !b.poster_archived_at).length;
export const matches = (job: WorkspaceJob, count: number, filter: Filter) => {
  const stage = classifyWorkspaceJobStage(job);
  const status = normalizedJobStatus(job);
  if (filter === 'all') return true;
  if (filter === 'draft') return status === 'draft';
  if (filter === 'open') return stage === 'open' && status !== 'draft' && count === 0 && status !== 'quoted';
  if (filter === 'quoted') return stage === 'open' && status !== 'draft' && (count > 0 || status === 'quoted');
  return stage === filter;
};
export function tone(job: WorkspaceJob): Tone {
  switch (classifyWorkspaceJobStage(job)) {
    case 'open': return normalizedJobStatus(job) === 'draft' ? 'neutral' : 'primary';
    case 'awarded': case 'allocated': case 'completed': return 'success';
    case 'in_progress': return 'info';
    case 'cancelled': case 'disputed': return 'danger';
    case 'expired': return 'warning';
    default: return 'neutral';
  }
}
