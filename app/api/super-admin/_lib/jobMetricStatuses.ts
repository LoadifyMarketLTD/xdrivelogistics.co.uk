/** Read-only Super Admin status predicates. Keep execution distinct from the open commercial pipeline.
 * These aliases are already accepted by the existing cockpit/lifecycle contracts.
 * No lifecycle writes or authorisation rules are defined here.
 */
export const EXECUTING_JOB_STATUSES = [
  'allocated', 'accepted', 'assigned', 'in_progress', 'on_my_way', 'on_my_way_to_pickup',
  'on_site_pickup', 'loaded', 'collected', 'in_transit', 'on_my_way_to_delivery', 'on_site_delivery',
];
export const OPEN_JOB_STATUSES = [
  'draft', 'received', 'posted', 'quoted', 'awarded', 'open', 'OPEN', ...EXECUTING_JOB_STATUSES,
];
export const isExecutingJobStatus = (status: unknown): boolean =>
  typeof status === 'string' && EXECUTING_JOB_STATUSES.includes(status);
export const isOpenJobStatus = (status: unknown): boolean =>
  typeof status === 'string' && OPEN_JOB_STATUSES.includes(status);
export const COMPLETED_JOB_STATUSES = ['delivered', 'completed', 'invoiced', 'paid'];

/** Preserve the Command Centre's existing governance thresholds while counting
 * unique affected jobs, not the number of separate attention reasons. */
export const UNASSIGNED_RISK_JOB_STATUSES = ['awarded', 'allocated'];
export function jobRiskCutoffs(now: Date) {
  return {
    staleBefore: new Date(now.getTime() - 2 * 60 * 60_000).toISOString(),
    criticalBefore: new Date(now.getTime() - 4 * 60 * 60_000).toISOString(),
    unassignedBefore: new Date(now.getTime() - 60 * 60_000).toISOString(),
  };
}
export function jobRiskFilter(now: Date) {
  const { staleBefore, unassignedBefore } = jobRiskCutoffs(now);
  return `and(status.in.(${EXECUTING_JOB_STATUSES.join(',')}),updated_at.lt.${staleBefore}),and(status.in.(${UNASSIGNED_RISK_JOB_STATUSES.join(',')}),assigned_driver_id.is.null,updated_at.lt.${unassignedBefore})`;
}
export function jobRiskReasons(job: {status:string;updated_at:string;assigned_driver_id:string|null}, now: Date) {
  const { staleBefore, unassignedBefore } = jobRiskCutoffs(now);
  const updated = Date.parse(job.updated_at);
  if (!Number.isFinite(updated)) return [];
  return [
    ...(isExecutingJobStatus(job.status) && updated < Date.parse(staleBefore) ? ['No lifecycle update for more than 2 hours'] : []),
    ...(UNASSIGNED_RISK_JOB_STATUSES.includes(job.status) && job.assigned_driver_id === null && updated < Date.parse(unassignedBefore) ? ['No driver assigned for more than 1 hour'] : []),
  ];
}
