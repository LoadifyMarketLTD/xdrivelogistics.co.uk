'use client';

// Direct structural adaptation of Hercules src/routes/_app/pod.tsx.
// XDrive's actual scoped data and authorized evidence viewer remain the authorities.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, FileSignature, MapPinCheck, PenLine, ShieldAlert, TimerReset } from 'lucide-react';
import { workspaceJobPresentationStatus } from '../../../lib/jobs/workspaceJobStage';
import { supabase } from '../../../lib/supabaseClient';
import { canonicalPodEvidence, canonicalPodStateLabel, canonicalPodStateTone } from '../../../lib/pod/canonicalPodEvidence';
import { useCompanyWorkspaceData, type WorkspaceJob } from './useCompanyWorkspaceData';
import PodWorkspaceViewer from './PodWorkspaceViewer';
import { ActionButton, AlertBanner, StatusBadge } from './WorkspaceUI';
import PageContainer from './hercules/page-container';
import PageHeader from './hercules/page-header';
import KpiCard from './hercules/kpi-card';
import Panel from './hercules/panel';
import { filterPodQueue, podQueueCounts, podQueueCsv, podQueueRows, podReference, type PodFilter } from './hercules/pod-model';
import './hercules/role-dashboards.css';
import './hercules/pod.css';

const when = (value: string | null | undefined) => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' }) : 'Not recorded';
const filters: {value: PodFilter; label: string}[] = [
  {value:'all',label:'All jobs'},{value:'awaiting',label:'Awaiting'},{value:'captured',label:'Captured'},
  {value:'exceptions',label:'Review exceptions'},{value:'not_required',label:'Not required'},
];

export default function OperationsPodQueuePage() {
  const workspace = useCompanyWorkspaceData();
  const router = useRouter();
  const [filter,setFilter] = useState<PodFilter>('all');
  const [search,setSearch] = useState('');
  const [page,setPage] = useState(1);
  const [openingKey,setOpeningKey] = useState<string | null>(null);
  const [selectedJobId,setSelectedJobId] = useState<string | null>(null);
  const [error,setError] = useState('');
  const jobs = useMemo(() => podQueueRows(workspace.jobs), [workspace.jobs]);
  const available = !workspace.loading && !!workspace.companyId && workspace.datasets.jobs.availability === 'available'
    && !workspace.datasets.jobs.partialData && !workspace.datasets.jobs.limitedData;
  const counts = podQueueCounts(jobs,available);
  const rows = useMemo(() => filterPodQueue(jobs,filter,search), [jobs,filter,search]);
  const size = 20, pages = Math.max(1,Math.ceil(rows.length/size)), safePage = Math.min(page,pages);
  const visible = rows.slice((safePage-1)*size,safePage*size);
  const selected = jobs.find(j => j.id === selectedJobId);

  const openEvidence = async (jobId: string, path: string, index: number) => {
    if (!jobs.some(job => job.id === jobId && canonicalPodEvidence(job).deliveryPhotos.includes(path))) return;
    const key = jobId + ':' + index;
    setOpeningKey(key);setError('');
    try {
      const {data: sessionData} = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) { setError('Your session has expired. Please sign in again.'); return; }
      const params = new URLSearchParams({jobId,path});
      const response = await fetch('/api/pod/signed-url?' + params.toString(), {headers:{Authorization:'Bearer ' + token}});
      const payload = await response.json().catch(() => ({})) as {signedUrl?:string;error?:string};
      if (!response.ok || !payload.signedUrl) {setError(payload.error ?? 'Unable to open the delivery evidence file.'); return;}
      window.open(payload.signedUrl,'_blank','noopener,noreferrer');
    } catch { setError('Unable to open the delivery evidence file. Please retry.'); }
    finally {setOpeningKey(null);}
  };
  const exportRows = () => {
    if (!available || !rows.length) return;
    const href = URL.createObjectURL(new Blob([podQueueCsv(rows)],{type:'text/csv;charset=utf-8;'}));
    const link = document.createElement('a');link.href=href;link.download='xdrive-pod-register.csv';link.click();
    setTimeout(()=>URL.revokeObjectURL(href),1000);
  };
  const actions = (job: WorkspaceJob) => {
    const pod = canonicalPodEvidence(job);
    return <div className="hercules-pod-actions">
      {pod.deliveryPhotos.map((path,index)=> <ActionButton key={path} tone="secondary" disabled={openingKey===job.id+':'+index} onClick={()=>void openEvidence(job.id,path,index)}>{openingKey===job.id+':'+index?'Opening...':'Evidence '+(index+1)}</ActionButton>)}
      {pod.hasAnyEvidence ? <ActionButton tone="secondary" onClick={()=>setSelectedJobId(job.id)}>View POD</ActionButton> : <StatusBadge value={pod.required?'POD pending':'POD not required'} tone={pod.required?'orange':'green'}/>}
      <ActionButton tone="secondary" onClick={()=>router.push('/admin/jobs/'+job.id)}>Open Job Sheet</ActionButton>
    </div>;
  };
  return <PageContainer className="hercules-role-dashboard hercules-pod">
    <PageHeader eyebrow="Operations" title="Proof of Delivery" description="Delivery-stage and completed jobs: recorded recipient, signature, photos and generated POD. Review decisions remain distinct from canonical evidence completeness." actions={<><button type="button" className="hercules-role-action" disabled={workspace.loading} onClick={()=>void workspace.refresh()}>{workspace.loading?'Refreshing...':'Refresh'}</button><button type="button" className="hercules-role-action" disabled={!available||!rows.length} onClick={exportRows}>Export CSV</button></>}/>
    {workspace.error && <AlertBanner>{workspace.error}</AlertBanner>}
    {error && <AlertBanner tone="danger">{error}</AlertBanner>}
    {!available && !workspace.loading && <p role="status" className="hercules-role-empty">POD data is incomplete or unavailable. Totals and export are withheld.</p>}
    <div className="hercules-role-kpis hercules-driver-kpis">
      <KpiCard label="Captured" value={counts.captured} icon={<FileSignature size={16}/>} tone="success" hint="Canonical POD complete" onSelect={()=>{setFilter('captured');setPage(1)}} selected={filter==='captured'}/>
      <KpiCard label="Awaiting capture" value={counts.awaiting} icon={<TimerReset size={16}/>} tone="warning" onSelect={()=>{setFilter('awaiting');setPage(1)}} selected={filter==='awaiting'}/>
      <KpiCard label="Review exceptions" value={counts.exceptions} icon={<ShieldAlert size={16}/>} tone="danger" hint="Rejected or requested POD" onSelect={()=>{setFilter('exceptions');setPage(1)}} selected={filter==='exceptions'}/>
      <KpiCard label="With device location" value={null} icon={<MapPinCheck size={16}/>} tone="info" hint="Capture location not supplied by this register"/>
    </div>
    {selected && <Panel title="Company POD viewer" actions={<button type="button" className="hercules-role-action" onClick={()=>setSelectedJobId(null)}>Close viewer</button>}><PodWorkspaceViewer key={(workspace.companyId??'')+':'+selected.id} jobId={selected.id} title="Company POD viewer"/></Panel>}
    <Panel>
      <div className="hercules-pod-toolbar">
        <div role="group" aria-label="Filter proof of delivery">{filters.map(f=><button type="button" key={f.value} className="hercules-role-action" aria-pressed={filter===f.value} onClick={()=>{setFilter(f.value);setPage(1)}}>{f.label}{counts[f.value]!==null?' ('+counts[f.value]+')':''}</button>)}</div>
        <input type="search" aria-label="Search proof of delivery" placeholder="Job, customer, recipient, city..." value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/>
      </div>
      <div className="hercules-pod-table-wrap" role="region" aria-label="Proof of delivery register" tabIndex={0}>
        <table className="hercules-pod-table"><thead><tr>{['Job','Delivery stop','Customer','Recipient','Evidence','Captured','Status','Actions'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>
          {visible.map(job=>{const pod=canonicalPodEvidence(job);return <tr key={job.id}>
            <td><strong className="font-mono">{podReference(job)}</strong></td>
            <td><strong>{job.delivery_location||job.delivery_postcode||'Not supplied'}</strong><small>{job.pickup_postcode||job.pickup_location||'Collection not supplied'} to {job.delivery_postcode||job.delivery_location||'Delivery not supplied'}</small><small>Booked: {when(job.delivery_datetime)}</small></td>
            <td>{job.client_name||'Not supplied'}</td>
            <td>{job.client_signature_name||'Pending'}</td>
            <td><div className="hercules-pod-evidence"><span><Camera size={14}/>{pod.deliveryPhotoCount} photos</span><span><PenLine size={14}/>{pod.signatureRecorded?'Signed':'No signature'}</span><span><MapPinCheck size={14}/>Location unavailable</span></div></td>
            <td>{when(job.pod_generated_at)}</td>
            <td><StatusBadge value={workspaceJobPresentationStatus(job)}/><StatusBadge value={canonicalPodStateLabel(pod.state)} tone={canonicalPodStateTone(pod.state)}/></td><td>{actions(job)}</td>
          </tr>})}
          {!visible.length&&<tr><td colSpan={8}><p className="hercules-role-empty" role="status">{workspace.loading?'Loading POD register...':available?'No jobs match the selected filter.':'POD records unavailable.'}</p></td></tr>}
        </tbody></table>
      </div>
      <div className="hercules-pod-pagination"><span>{rows.length?(safePage-1)*size+1:0}-{Math.min(safePage*size,rows.length)} of {rows.length} matching jobs</span><button className="hercules-role-action" type="button" disabled={safePage<=1} onClick={()=>setPage(safePage-1)}>Previous</button><button className="hercules-role-action" type="button" disabled={safePage>=pages} onClick={()=>setPage(safePage+1)}>Next</button></div>
    </Panel>
  </PageContainer>;
}
