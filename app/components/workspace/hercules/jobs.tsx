// Existing canonical job lifecycle model consumed by the original 4179 Jobs route.
import type { JobRow, JobStatusFilterValue } from '../../../../lib/jobs/jobOperationalContract';
import { classifyWorkspaceJobStage, normalizedJobStatus } from '../../../../lib/jobs/workspaceJobStage';
import { exceptionStatuses } from '../AdminDashboardShared';
export type HerculesJobGroup='active'|'awaiting'|'live'|'completed'|'exceptions'|'all';
export function matchesHerculesJobGroup(job: Pick<JobRow,'status'|'assignedDriverId'|'awarded_carrier_company_id'>, group:HerculesJobGroup){
 const fact={status:job.status,assigned_driver_id:job.assignedDriverId,awarded_carrier_company_id:job.awarded_carrier_company_id};
 const stage=classifyWorkspaceJobStage(fact);
 const exception=stage==='cancelled'||stage==='disputed'||exceptionStatuses.has(normalizedJobStatus(fact));
 switch(group){
  case 'all':return true;
  case 'awaiting':return !exception&&stage==='awarded';
  case 'live':return !exception&&stage==='in_progress';
  case 'completed':return stage==='completed';
  case 'exceptions':return exception;
  case 'active':return !exception&&['awarded','allocated','in_progress'].includes(stage);
 }
}
export interface CompanyJobsAdapterProps {
  /** Filtered + paginated jobs to render in table */
  filteredJobs: JobRow[];
  page: number;
  perPage: number;
  totalFiltered: number;
  onPageChange: (page: number) => void;
  /** Filter state */
  searchTerm: string;
  statusFilter: JobStatusFilterValue;
  pickupFilter: string;
  deliveryFilter: string;
  dateFilter: string;
  customerFilter: string;
  /** Driver filter — empty string means "all drivers" */
  driverFilter: string;
  /** Driver filter setter */
  onDriverFilterChange: (v: string) => void;
  /** Company drivers available for the driver filter dropdown */
  drivers: Array<{ id: string; displayName: string }>;
  /** Filter setters */
  onSearchTermChange: (v: string) => void;
  onStatusFilterChange: (v: JobStatusFilterValue) => void;
  onPickupFilterChange: (v: string) => void;
  onDeliveryFilterChange: (v: string) => void;
  onDateFilterChange: (v: string) => void;
  onCustomerFilterChange: (v: string) => void;
  /** Actions */
  onNewJob: () => void;
  canCreateJob?: boolean;
  onViewJob: (id: string) => void;
  onEditJob?: (id: string) => void;
  canEditJob?: (job: JobRow) => boolean;
  canManageJob?: (job: JobRow) => boolean;
  onDirectInvite: (job: JobRow) => void;
  /**
   * Transition the job to a new status. Called with the job id and target
   * status string. Parent owns the Supabase update and company scoping.
   */
  onStatusChange: (id: string, newStatus: string) => void;
  /** Explicitly post a draft job to the marketplace. */
  onPostJob: (id: string) => void;
  newJobDisabled?: boolean;
  companyError?: string | null;
  dbError?: string | null;
  flowMessage?: string | null;
  hasSupabaseSession?: boolean;
  onRetryCompany?: () => void;
  onDismissDbError?: () => void;
}

export type HerculesJobsProps=CompanyJobsAdapterProps&{allJobs:JobRow[]|null;group:HerculesJobGroup;myLoadsView?:boolean;onGroupChange:(value:HerculesJobGroup)=>void};
