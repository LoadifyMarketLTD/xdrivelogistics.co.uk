// Existing canonical job lifecycle model consumed by the original 4179 Jobs route.
// The redundant historical visual register has no active route import.
import type { JobsOperationalTableProps } from '../JobsOperationalTable';
import type { JobRow } from '../../../../lib/jobs/jobOperationalContract';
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
export type HerculesJobsProps=JobsOperationalTableProps&{allJobs:JobRow[]|null;group:HerculesJobGroup;myLoadsView?:boolean;onGroupChange:(value:HerculesJobGroup)=>void};
