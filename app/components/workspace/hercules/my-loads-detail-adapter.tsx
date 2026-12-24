'use client';
import type {Tone} from './original/lib/status';
import type { WorkspaceJob, WorkspaceBid } from '../useCompanyWorkspaceData';
import { classifyWorkspaceJobStage, normalizedJobStatus } from '../../../../lib/jobs/workspaceJobStage';

export type Role = 'broker' | 'customer' | 'admin';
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
export const visibilityLabel = (job: WorkspaceJob) => job.direct_invite_company_id ? "Direct invitation" : job.exchange_visibility === "exchange" ? "Public exchange" : job.exchange_visibility === "private" ? "Private" : "Not recorded";
export const pending = (bids: WorkspaceBid[]) => bids.filter(b => b.status === 'submitted').length;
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
