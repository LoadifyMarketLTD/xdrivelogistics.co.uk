'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabaseClient';
import { canonicalPodEvidence } from '../../../lib/pod/canonicalPodEvidence';
import { useCompanyWorkspaceData } from './useCompanyWorkspaceData';
import PodWorkspaceViewer from './PodWorkspaceViewer';
import OriginalPodPage from './hercules/original/routes/_app/pod';
import Panel from './hercules/original/components/panel';
import { Button } from './hercules/original/components/ui/button';
import { podQueueRows } from './hercules/pod-model';
import './hercules/original/hercules-source-scoped.css';

// Canonical POD complete remains determined exclusively by canonicalPodEvidence.
export default function OperationsPodQueuePage() {
  const workspace=useCompanyWorkspaceData();
  const router=useRouter();
  const [openingKey,setOpeningKey]=useState<string|null>(null);
  const [selectedJobId,setSelectedJobId]=useState<string|null>(null);
  const [error,setError]=useState('');
  const jobs=useMemo(()=>workspace.companyId?podQueueRows(workspace.jobs):[],[workspace.jobs,workspace.companyId]);
  const selected=jobs.find(j=>j.id===selectedJobId);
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
  return <div className="hercules-original-surface"><OriginalPodPage
    workspace={workspace} openingKey={openingKey} error={error}
    onEvidence={(id,path,i)=>void openEvidence(id,path,i)}
    onJob={id=>{if(jobs.some(j=>j.id===id))router.push('/admin/jobs/'+encodeURIComponent(id));}}
    onView={id=>setSelectedJobId(id)} onRefresh={()=>void workspace.refresh()}
    viewer={selected&&<Panel title="Company POD viewer" actions={<Button variant="secondary" onClick={()=>setSelectedJobId(null)}>Close viewer</Button>}><PodWorkspaceViewer key={(workspace.companyId??'')+':'+selected.id} jobId={selected.id} title="Company POD viewer"/></Panel>}
  /></div>;
}