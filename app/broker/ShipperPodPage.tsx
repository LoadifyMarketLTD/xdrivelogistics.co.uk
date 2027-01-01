'use client';

import { useMemo, useState } from 'react';
import { classifyWorkspaceJobStage } from '../../lib/jobs/workspaceJobStage';
import { supabase } from '../../lib/supabaseClient';
import { canonicalPodEvidence } from '../../lib/pod/canonicalPodEvidence';
import { useCompanyWorkspaceData } from '../components/workspace/useCompanyWorkspaceData';
import PodWorkspaceViewer from '../components/workspace/PodWorkspaceViewer';
import ShipperPodRegister from './ShipperPodRegister';
import { Button } from '../components/workspace/hercules/original/components/ui/button';
import { Textarea } from '../components/workspace/hercules/original/components/ui/textarea';
import '../components/workspace/hercules/original/hercules-source-scoped.css';
import { useRouter } from 'next/navigation';

type PodReviewAction = 'approve' | 'reject' | 'request_missing';

type PodDocumentsPageProps = {
  mode: 'customer' | 'broker';
};

export default function ShipperPodPage({ mode }: PodDocumentsPageProps) {
  const router = useRouter();
  const workspace = useCompanyWorkspaceData();
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  const [reviewingKey, setReviewingKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

  const rows = useMemo(
    () => workspace.jobs.filter((job) => {
      const pod = canonicalPodEvidence(job);
      return pod.hasAnyEvidence || classifyWorkspaceJobStage(job) === 'completed';
    }),
    [workspace.jobs]
  );





  const getAuthHeader = async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    return token ? 'Bearer ' + token : null;
  };

  const openPod = async (jobId: string, path: string, index: number) => {
    const key = `${jobId}:${index}`;
    setOpeningKey(key);
    setError('');

    const auth = await getAuthHeader();
    if (!auth) {
      setError('Your session has expired. Please sign in again.');
      setOpeningKey(null);
      return;
    }

    const params = new URLSearchParams({ jobId, path });
    const response = await fetch(`/api/pod/signed-url?${params.toString()}`, {
      headers: { Authorization: auth },
    });
    const payload = (await response.json().catch(() => ({}))) as {
      signedUrl?: string;
      error?: string;
    };

    if (!response.ok || !payload.signedUrl) {
      setError(payload.error ?? 'Unable to open the delivery evidence file.');
      setOpeningKey(null);
      return;
    }

    window.open(payload.signedUrl, '_blank', 'noopener,noreferrer');
    setOpeningKey(null);
  };

  const reviewPod = async (jobId: string, action: PodReviewAction) => {
    setReviewingKey(`${jobId}:${action}`);
    setError('');
    setNotice('');
    const auth = await getAuthHeader();
    if (!auth) {
      setError('Session expired. Please sign in again.');
      setReviewingKey(null);
      return;
    }
    const response = await fetch(`/api/broker/pod-review/${jobId}`, {
      method: 'PATCH',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, note: reviewNotes[jobId]?.trim() || undefined }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    setReviewingKey(null);
    if (!response.ok) {
      setError(payload.error ?? 'Delivery evidence review action failed.');
      return;
    }
    const messages: Record<PodReviewAction, string> = {
      approve: 'Canonical POD review recorded as approved.',
      reject: 'POD review recorded as rejected.',
      request_missing: 'Missing or incomplete POD requested — review note recorded.',
    };
    setNotice(messages[action]);
    setReviewNotes((prev) => {
      const next = { ...prev };
      delete next[jobId];
      return next;
    });
    await workspace.refresh();
  };

  const customerMode = mode === 'customer';
  const renderReview = (jobId: string) => {
    const job=rows.find(j=>j.id===jobId);
    if (customerMode || !job) return null;
    const pod=canonicalPodEvidence(job);
    return <div className="flex w-full flex-col gap-2 border-t pt-2 text-left">
      <Textarea aria-label={'Review note for '+jobId} placeholder="Review note (optional)" value={reviewNotes[jobId]??''} onChange={e=>setReviewNotes(prev=>({...prev,[jobId]:e.target.value}))}/>
      <div className="flex flex-wrap gap-1.5">
        {pod.complete&&<Button size="sm" variant="positive" disabled={reviewingKey===jobId+':approve'} onClick={()=>void reviewPod(jobId,'approve')}>Approve POD</Button>}
        {pod.hasAnyEvidence&&<Button size="sm" variant="danger" disabled={reviewingKey===jobId+':reject'} onClick={()=>void reviewPod(jobId,'reject')}>Reject evidence</Button>}
        {!pod.complete&&<Button size="sm" variant="secondary" disabled={reviewingKey===jobId+':request_missing'} onClick={()=>void reviewPod(jobId,'request_missing')}>Request POD</Button>}
      </div>
    </div>;
  };
  const onJob=(jobId:string)=>{
    if(customerMode) router.push('/customer/jobs/'+encodeURIComponent(jobId));
    else router.push('/broker/jobs?job='+encodeURIComponent(jobId));
  };
  return <div className="hercules-original-surface" data-hercules-shipper-pod={mode}>
      <ShipperPodRegister workspace={workspace} admittedEvidenceJobs={rows} openingKey={openingKey} error={error} onEvidence={(id,path,i)=>void openPod(id,path,i)} onView={setSelectedJobId} onJob={onJob} onRefresh={()=>void workspace.refresh()} renderReview={customerMode?undefined:renderReview} viewer={<>{notice&&<p className="rounded-md border bg-muted p-3 text-sm" role="status">{notice}</p>}{selectedJobId&&<div className="space-y-2"><Button variant="secondary" onClick={()=>setSelectedJobId(null)}>Close POD</Button><PodWorkspaceViewer jobId={selectedJobId} title={customerMode?'Customer POD viewer':'Broker POD viewer'}/></div>}</>}/>
  </div>;
}