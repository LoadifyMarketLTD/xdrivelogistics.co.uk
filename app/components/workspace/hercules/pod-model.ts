import type { WorkspaceJob } from '../useCompanyWorkspaceData';
import { canonicalWorkspaceJobStatus, classifyWorkspaceJobStage } from '../../../../lib/jobs/workspaceJobStage';
import { canonicalPodEvidence, canonicalPodStateLabel } from '../../../../lib/pod/canonicalPodEvidence';

export type PodFilter = 'all' | 'awaiting' | 'captured' | 'exceptions' | 'not_required';
export const podReference = (job: WorkspaceJob) => job.booking_reference || job.customer_reference || 'XDL-' + job.id.slice(0, 8).toUpperCase();
export const podQueueRows = (jobs: WorkspaceJob[]) => [...new Map(jobs.filter(job =>
  canonicalWorkspaceJobStatus(job.current_status ?? job.status) === 'on_site_delivery' ||
  classifyWorkspaceJobStage(job) === 'completed'
).map(job => [job.id, job])).values()];
const isException = (job: WorkspaceJob) => ['rejected', 'missing_requested'].includes(canonicalPodEvidence(job).state);
export function matchesPodFilter(job: WorkspaceJob, filter: PodFilter) {
  const evidence = canonicalPodEvidence(job);
  return filter === 'all' || (filter === 'captured' && evidence.complete) ||
    (filter === 'awaiting' && evidence.required && !evidence.complete) ||
    (filter === 'exceptions' && isException(job)) ||
    (filter === 'not_required' && evidence.state === 'not_required');
}
export function podQueueCounts(rows: WorkspaceJob[], available: boolean) {
  const count = (filter: PodFilter) => available ? rows.filter(job => matchesPodFilter(job,filter)).length : null;
  return { all: count('all'), awaiting: count('awaiting'), captured: count('captured'), exceptions: count('exceptions'), not_required: count('not_required') };
}
export function filterPodQueue(rows: WorkspaceJob[], filter: PodFilter, search: string) {
  const query = search.trim().toLowerCase();
  return rows.filter(job => matchesPodFilter(job,filter) && (!query ||
    [podReference(job),job.id,job.client_name,job.client_signature_name,job.pickup_location,job.pickup_postcode,job.delivery_location,job.delivery_postcode]
      .some(value => value?.toLowerCase().includes(query))));
}
// Export only visible authorized records. Prevent spreadsheet formula interpretation.
const csvCell = (value: unknown) => {
  const text = String(value ?? '');
  const safe = /^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g,'""') + '"';
};
export function podQueueCsv(rows: WorkspaceJob[]) {
  return [['Job','Customer','Delivery','Recipient','POD status','Captured UTC','Photos','Signature'],
    ...rows.map(job => {
      const pod = canonicalPodEvidence(job);
      return [podReference(job),job.client_name,job.delivery_location || job.delivery_postcode,job.client_signature_name,canonicalPodStateLabel(pod.state),job.pod_generated_at,pod.deliveryPhotoCount,pod.signatureRecorded?'Recorded':'Not recorded'];
    })].map(row => row.map(csvCell).join(',')).join('\r\n');
}
