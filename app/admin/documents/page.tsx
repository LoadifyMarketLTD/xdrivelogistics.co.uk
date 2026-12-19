'use client';



import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import {fleetDocumentMatches,fleetDocumentSubjectAllowed} from '../../components/workspace/companyFleetDocumentScope';
import Link from 'next/link';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { isSupabaseConfigured, supabase } from '../../../lib/supabaseClient';
import { getAccessToken } from '../_lib/getAccessToken';
import { AlertBanner } from '../../components/workspace/WorkspaceUI';
import { FileCheck2, FileWarning, IdCard } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import DataTable, { type Column } from '../../components/workspace/hercules/data-table';
import PageContainer from '../../components/workspace/hercules/page-container';
import PageHeader from '../../components/workspace/hercules/page-header';
import Panel from '../../components/workspace/hercules/panel';
import KpiCard from '../../components/workspace/hercules/kpi-card';
import StatusBadge from '../../components/workspace/hercules/status-badge';
import TableToolbar from '../../components/workspace/hercules/table-toolbar';
import { Button } from '../../components/workspace/hercules/original-button';

type DocumentKind = 'driver' | 'vehicle';
type DocumentStatus = 'pending' | 'approved' | 'rejected' | 'expired';

type AdminDocumentRow = {
  id: string;
  kind: DocumentKind;
  subject_id: string;
  subject_name: string;
  doc_type: string;
  issued_date: string | null;
  expiry_date: string | null;
  status: DocumentStatus;
  review_status: string;
  file_available: boolean;
  created_at: string;
};

type DriverOption = { id: string; display_name: string; status?: string | null };
type VehicleOption = { id: string; reg_plate: string | null; registration?: string | null };

type UploadForm = {
  kind: DocumentKind;
  subjectId: string;
  docType: string;
  issuedDate: string;
  expiryDate: string;
  file: File | null;
};

const DRIVER_DOC_TYPES = [
  { value: 'driving_licence', label: 'Driving Licence', required: true },
  { value: 'proof_of_address', label: 'Proof of Address', required: true },
  { value: 'right_to_work', label: 'Right to Work', required: true },
  { value: 'cpc', label: 'Driver CPC', required: false },
  { value: 'visa_document', label: 'Visa / Immigration Document', required: false },
] as const;

const VEHICLE_DOC_TYPES = [
  { value: 'mot', label: 'MOT', required: false },
  { value: 'insurance', label: 'Motor Insurance (Hire & Reward where applicable)', required: true },
  { value: 'goods_in_transit', label: 'Goods in Transit & Liability Insurance', required: false },
  { value: 'road_tax', label: 'Road Tax', required: false },
  { value: 'operator_licence', label: 'Operator Licence', required: false },
  { value: 'other', label: 'Other', required: false },
] as const;

const DEFAULT_UPLOAD: UploadForm = {
  kind: 'driver',
  subjectId: '',
  docType: '',
  issuedDate: '',
  expiryDate: '',
  file: null,
};

const labelForDocType = (kind: DocumentKind, value: string) => {
  if (kind === 'vehicle' && value === 'goods_vehicle_test') return 'Goods Vehicle Roadworthiness Certificate';
  const source = kind === 'driver' ? DRIVER_DOC_TYPES : VEHICLE_DOC_TYPES;
  return source.find((item) => item.value === value)?.label ?? value.replace(/_/g, ' ');
};

export default function DocumentsPage() {
  const {user}=useAuth();
  return <DocumentsPageContent key={(user?.id??'unresolved')+':'+(user?.companyId??'unresolved')}/>;
}

function DocumentsPageContent(){
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const requestedType = searchParams.get('type');
  const pendingOnly = searchParams.get('view') === 'pending';
  const requestedSubject=searchParams.get('subject');
  const companyId = user?.companyId ?? null;

  const [tab, setTab] = useState<DocumentKind>(requestedType === 'vehicle' ? 'vehicle' : 'driver');
  const [docs, setDocs] = useState<AdminDocumentRow[]>([]);
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [form, setForm] = useState<UploadForm>(DEFAULT_UPLOAD);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [search,setSearch] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const DOCS_PER_PAGE = 12;

  useEffect(() => {
    if (requestedType === 'driver' || requestedType === 'vehicle') setTab(requestedType);
  }, [requestedType]);

  const loadDocs = async () => {
    setLoading(true);
    setError('');
    if (!companyId) {
      setDocs([]);
      setLoading(false);
      return;
    }

    const { accessToken, error: tokenError } = await getAccessToken();
    if (tokenError || !accessToken) {
      setDocs([]);
      setError(tokenError ?? 'Session expired. Please sign in again.');
      setLoading(false);
      return;
    }

    const response = await fetch(
      `/api/admin/documents?companyId=${encodeURIComponent(companyId)}&kind=${encodeURIComponent(tab)}`,
      { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' },
    );
    const payload = await response.json().catch(() => ({} as { error?: string; rows?: AdminDocumentRow[] }));
    if (!response.ok) {
      setDocs([]);
      setError(payload.error ?? 'Unable to load compliance documents.');
    } else {
      setDocs(Array.isArray(payload.rows) ? payload.rows : []);
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadDocs();
  }, [tab, companyId]); // eslint-disable-line react-hooks/exhaustive-deps



  useEffect(() => {
    if (!companyId || !isSupabaseConfigured) return;
    // Pending/inactive Drivers MUST remain visible here: their compliance evidence
    // is exactly what is required before canonical activation can occur.
    supabase
      .from('drivers')
      .select('id, display_name, status')
      .eq('company_id', companyId)
      .order('display_name')
      .then(({ data }) => setDrivers((data ?? []) as DriverOption[]));
    supabase
      .from('vehicles')
      .select('id, reg_plate, registration')
      .eq('company_id', companyId)
      .order('reg_plate')
      .then(({ data }) => setVehicles((data ?? []) as VehicleOption[]));
  }, [companyId]);

  const handleUpload = async () => {
    if (!companyId || !form.subjectId || !form.docType || !form.file) {
      setUploadError('Choose the Driver/Vehicle, document category and file.');
      return;
    }
    if (form.file.size > 10 * 1024 * 1024) {
      setUploadError('File must be 10 MB or smaller.');
      return;
    }

    setUploading(true);
    setUploadError('');
    try {
      const { accessToken, error: tokenError } = await getAccessToken();
      if (tokenError || !accessToken) {
        setUploadError(tokenError ?? 'Session expired. Please sign in again.');
        return;
      }

      const body = new FormData();
      body.append('companyId', companyId);
      body.append('kind', form.kind);
      body.append('subjectId', form.subjectId);
      body.append('docType', form.docType);
      body.append('issuedDate', form.issuedDate);
      body.append('expiryDate', form.expiryDate);
      body.append('file', form.file);

      const response = await fetch('/api/admin/documents', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body,
      });
      const payload = await response.json().catch(() => ({} as { error?: string }));
      if (!response.ok) {
        setUploadError(payload.error ?? 'Document upload could not be completed.');
        return;
      }

      const completedKind = form.kind;
      setForm(DEFAULT_UPLOAD);
      if (fileRef.current) fileRef.current.value = '';
      setShowUpload(false);
      setTab(completedKind);
      await loadDocs();
    } finally {
      setUploading(false);
    }
  };

  const openDocument = async (docRow: AdminDocumentRow, download: boolean) => {
    if (!companyId) return;
    setError('');
    const { accessToken, error: tokenError } = await getAccessToken();
    if (tokenError || !accessToken) {
      setError(tokenError ?? 'Session expired. Please sign in again.');
      return;
    }

    const params = new URLSearchParams({
      companyId,
      kind: docRow.kind,
      id: docRow.id,
      ...(download ? { download: '1' } : {}),
    });
    const response = await fetch(`/api/admin/documents/signed-url?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    const payload = await response.json().catch(() => ({} as { error?: string; url?: string; fileName?: string }));
    if (!response.ok || !payload.url) {
      setError(payload.error ?? 'Secure document link could not be created.');
      return;
    }

    if (!download) {
      window.open(payload.url, '_blank', 'noopener,noreferrer');
      return;
    }

    const link = window.document.createElement('a');
    link.href = payload.url;
    link.download = payload.fileName ?? `document-${docRow.id}`;
    link.rel = 'noopener noreferrer';
    window.document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const scopedSubject=requestedType===tab?requestedSubject:null;
  const [reviewSubmission, setReviewSubmission] = useState<{ driverId: string; busy: boolean; message: string }>({ driverId: '', busy: false, message: '' });

  const submitDriverForReview = async (driverId: string) => {
    setReviewSubmission({ driverId, busy: true, message: '' });
    try {
      const { accessToken, error: tokenError } = await getAccessToken();
      if (!accessToken) throw new Error(tokenError ?? 'Please sign in again.');
      const response = await fetch('/api/admin/documents', {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId, driverId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Unable to submit this dossier.');
      setReviewSubmission({ driverId, busy: false, message: result.status === 'approved' ? 'This dossier is already approved.' : 'Dossier sent to Platform Owner review.' });
    } catch (error) {
      setReviewSubmission({ driverId, busy: false, message: error instanceof Error ? error.message : 'Unable to submit this dossier.' });
    }
  };

  const subjectOptions=tab==='driver'?drivers:vehicles;
  const subjectAllowed=fleetDocumentSubjectAllowed(scopedSubject,subjectOptions);
  const visibleDocs=docs.filter(document=>fleetDocumentMatches(document,tab,scopedSubject,pendingOnly));
  const docTypes = form.kind === 'driver' ? DRIVER_DOC_TYPES : VEHICLE_DOC_TYPES;
  const selectedVehicleReadinessDoc = form.kind === 'vehicle' && ['mot', 'insurance'].includes(form.docType); // Dates remain required when submitting these certificates; submission of MOT itself is optional.

  const available = !loading && !error && !!companyId && isSupabaseConfigured;
  const rows = visibleDocs.filter(d=>[d.subject_name,labelForDocType(d.kind,d.doc_type),d.status,d.review_status].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const columns: Column<AdminDocumentRow>[] = [
    {key:'holder',header:tab==='driver'?'Driver':'Vehicle',cell:d=>d.subject_name,sortValue:d=>d.subject_name},
    {key:'document',header:'Document',cell:d=>labelForDocType(d.kind,d.doc_type)},
    {key:'issued',header:'Issued',cell:d=>d.issued_date||'Not recorded',className:'max-md:hidden'},
    {key:'expires',header:'Expires',cell:d=>d.expiry_date||'Not recorded',sortValue:d=>d.expiry_date||''},
    {key:'status',header:'Status',cell:d=><StatusBadge tone={d.status==='approved'?'success':d.status==='pending'?'warning':'danger'}>{d.status}</StatusBadge>},
    {key:'review',header:'Review',cell:d=>d.review_status.replace(/_/g,' ')},
    {key:'actions',header:'Actions',cell:d=>d.file_available?<div className="flex flex-wrap gap-1"><Button size="sm" variant="secondary" onClick={()=>void openDocument(d,false)}>View</Button><Button size="sm" variant="secondary" onClick={()=>void openDocument(d,true)}>Download</Button></div>:'No file'},
  ];
  const fieldClass='h-9 w-full rounded-md border bg-background px-3 text-sm';
  return <ProtectedRoute><PageContainer>
    <PageHeader eyebrow="Business" title="Fleet Compliance Documents" description="Driver identity and vehicle compliance evidence for Platform Owner review." actions={<><Button variant="secondary" disabled={loading} onClick={()=>void loadDocs()}>Refresh</Button><Button disabled={!companyId||Boolean(scopedSubject&&!subjectAllowed)} onClick={()=>{setForm({...DEFAULT_UPLOAD,kind:tab,subjectId:subjectAllowed?scopedSubject||'':''});setUploadError('');setShowUpload(true);}}>Upload Document</Button></>}/>          <AlertBanner tone="info"><strong>Administrative onboarding:</strong> MOT evidence is optional when creating or managing a Driver or Vehicle. Identity approval and operational eligibility are separate checks. Before carrying out transport, each vehicle must have verified suitable motor insurance for the driver and intended use, and meet applicable roadworthiness and operational checks. A driver-owned vehicle does not require a duplicate company fleet policy.</AlertBanner>

          {scopedSubject&&<AlertBanner tone={subjectAllowed?'info':'warning'}>{subjectAllowed?'Documents for the selected '+tab+' only.':'Selected '+tab+' could not be verified in this company.'} <Link href={'/admin/documents?type='+tab}>Show all {tab} documents</Link></AlertBanner>}
          {tab === 'driver' && scopedSubject && subjectAllowed && companyId && (
            <div>
              <Button type="button" disabled={reviewSubmission.busy}
                onClick={() => void submitDriverForReview(scopedSubject)}>
                Submit dossier for review
              </Button>
              {reviewSubmission.driverId === scopedSubject && reviewSubmission.message && (
                <p role="status">{reviewSubmission.message}</p>
              )}
            </div>
          )}
          {!isSupabaseConfigured ? <AlertBanner tone="warning">Supabase is not configured. Database features are disabled.</AlertBanner> : null}
          {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <KpiCard label="Documents" value={available?visibleDocs.length:null} icon={<IdCard className="size-4"/>}/>
      <KpiCard label="Approved" value={available?visibleDocs.filter(d=>d.status==='approved').length:null} icon={<FileCheck2 className="size-4"/>} tone="success"/>
      <KpiCard label="Expired or rejected" value={available?visibleDocs.filter(d=>d.status==='expired'||d.status==='rejected').length:null} icon={<FileWarning className="size-4"/>} tone="danger"/>
      <KpiCard label="Awaiting review" value={available?visibleDocs.filter(d=>d.status==='pending').length:null} icon={<IdCard className="size-4"/>} tone="info"/>
    </div>
    <Panel>
      <TableToolbar search={search} onSearch={setSearch} placeholder="Holder or document" value={tab} onChange={setTab} filters={[{value:'driver',label:'Driver Identity'},{value:'vehicle',label:'Vehicle Compliance'}]}/>
      {loading?<p role="status" className="p-6 text-sm text-muted-foreground">Loading documents...</p>:<DataTable rows={rows} columns={columns} rowKey={d=>d.id} pageSize={DOCS_PER_PAGE} emptyTitle={available?(pendingOnly?'No pending documents found':'No compliance documents found'):'Document data unavailable'}/>}
    </Panel>
    <Dialog.Root open={showUpload} onOpenChange={open=>{if(!uploading){setShowUpload(open);if(!open){setForm(DEFAULT_UPLOAD);setUploadError('');}}}}>
      <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/30"/><Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border bg-card p-5 shadow-lg">
        <Dialog.Title className="text-lg font-semibold">Upload Compliance Document</Dialog.Title><Dialog.Description className="mb-4 text-sm text-muted-foreground">The file is stored privately and submitted for Platform Owner compliance review.</Dialog.Description>
        {uploadError&&<AlertBanner tone="danger">{uploadError}</AlertBanner>}
        <div className="grid gap-3 text-sm">
          <label>Evidence for<select className={fieldClass} value={form.kind} disabled={Boolean(scopedSubject&&subjectAllowed)} onChange={e=>setForm(f=>({...f,kind:e.target.value as DocumentKind,subjectId:'',docType:''}))}><option value="driver">Driver Identity</option><option value="vehicle">Vehicle Compliance</option></select></label>
          <label>{form.kind==='driver'?'Driver':'Vehicle'} *<select className={fieldClass} value={form.subjectId} disabled={Boolean(scopedSubject&&subjectAllowed&&form.kind===tab)} onChange={e=>setForm(f=>({...f,subjectId:e.target.value}))}><option value="">Select</option>{form.kind==='driver'?drivers.map(d=><option key={d.id} value={d.id}>{d.display_name} {d.status||''}</option>):vehicles.map(v=><option key={v.id} value={v.id}>{v.reg_plate||v.registration||'Vehicle'}</option>)}</select></label>
          <label>Document type *<select className={fieldClass} value={form.docType} onChange={e=>setForm(f=>({...f,docType:e.target.value}))}><option value="">Select</option>{docTypes.map(d=><option key={d.value} value={d.value}>{d.label}{d.required?' - required':' - conditional / optional'}</option>)}</select></label>
          <div className="grid grid-cols-2 gap-2"><label>Issued date<input className={fieldClass} type="date" value={form.issuedDate} onChange={e=>setForm(f=>({...f,issuedDate:e.target.value}))}/></label><label>Expiry date {selectedVehicleReadinessDoc?'*':''}<input className={fieldClass} type="date" value={form.expiryDate} onChange={e=>setForm(f=>({...f,expiryDate:e.target.value}))}/></label></div>
          <label>File * (PDF, JPG, PNG, WEBP - max 10 MB)<input ref={fileRef} className="block w-full rounded border p-2" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={e=>setForm(f=>({...f,file:e.target.files?.[0]??null}))}/></label>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Dialog.Close asChild><Button variant="secondary" disabled={uploading}>Cancel</Button></Dialog.Close><Button disabled={uploading} onClick={()=>void handleUpload()}>{uploading?'Uploading...':'Submit for Review'}</Button></div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </PageContainer></ProtectedRoute>;
}