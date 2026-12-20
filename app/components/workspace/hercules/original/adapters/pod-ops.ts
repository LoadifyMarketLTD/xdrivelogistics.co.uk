import type { ReactNode } from 'react';
import type { WorkspaceDataState, WorkspaceJob } from '../../../useCompanyWorkspaceData';
import { podQueueRows, podQueueCounts, filterPodQueue, podReference } from '../../pod-model';
import { canonicalPodEvidence, canonicalPodStateLabel, type CanonicalPodState } from '../../../../../../lib/pod/canonicalPodEvidence';
import { workspaceJobPresentationStatus } from '../../../../../../lib/jobs/workspaceJobStage';
import type { Tone } from '../lib/status';

export type Filter = 'all' | 'awaiting' | 'captured' | 'disputed' | 'exceptions' | 'not_required';
export type ProofOfDelivery = {
  id:string; jobId:string; location:{city:string}; collection:string; recipientName:string|null;
  photos:string[]; signature:boolean; capturedAt:string|null; status:CanonicalPodState;
  exceptionLabel:string|null; jobStatus:string; hasAnyEvidence:boolean;
};
export type PodPageProps = {
  workspace: WorkspaceDataState; openingKey:string|null; error:string;
  onEvidence:(jobId:string,path:string,index:number)=>void; onView:(jobId:string)=>void;
  onJob:(jobId:string)=>void; onRefresh:()=>void; viewer?:ReactNode;
};
const states: CanonicalPodState[]=['not_required','missing','incomplete','complete','approved','rejected','missing_requested'];
export const POD_STATUS=Object.fromEntries(states.map(state=>[
  state, {label:canonicalPodStateLabel(state),tone:state==='rejected'?'danger':state==='complete'||state==='approved'||state==='not_required'?'success':'warning'}
])) as Record<CanonicalPodState,{label:string;tone:Tone}>;
function present(job:WorkspaceJob):ProofOfDelivery{
  const pod=canonicalPodEvidence(job);
  return {
    id:job.id,jobId:job.id,location:{city:job.delivery_location||job.delivery_postcode||'Not supplied'},
    collection:job.pickup_location||job.pickup_postcode||'Not supplied',recipientName:pod.recipientRecorded?job.client_signature_name??null:null,
    photos:pod.deliveryPhotos,signature:pod.signatureRecorded,capturedAt:Number.isFinite(Date.parse(job.pod_generated_at??''))?job.pod_generated_at??null:null,
    status:pod.state,exceptionLabel:pod.state==='rejected'||pod.state==='missing_requested'?canonicalPodStateLabel(pod.state):null,
    jobStatus:workspaceJobPresentationStatus(job),hasAnyEvidence:pod.hasAnyEvidence
  };
}
export function adaptPod(workspace:WorkspaceDataState,filter:Filter,search:string){
  const available = !workspace.loading && !!workspace.companyId && workspace.datasets.jobs.availability==='available' &&
    !workspace.datasets.jobs.partialData && !workspace.datasets.jobs.limitedData;
  const jobs=workspace.companyId?podQueueRows(workspace.jobs):[];
  const all=jobs.map(present);
  const counts=podQueueCounts(jobs,true);
  const disputed=all.filter(p=>p.status==='rejected');
  const exceptions=all.filter(p=>p.exceptionLabel!==null);
  const rows=(filter==='disputed'?filterPodQueue(jobs,'all',search).filter(j=>canonicalPodEvidence(j).state==='rejected'):filterPodQueue(jobs,filter,search)).map(present);
  const jobById=new Map(jobs.map(j=>[j.id,{reference:podReference(j),customer:j.client_name||'Not supplied'}]));
  return {available,data:{pods:all},index:{jobById},rows,captured:counts.captured??0,exceptions,
    counts:{awaiting:counts.awaiting??0,not_required:counts.not_required??0,disputed:disputed.length}};
}