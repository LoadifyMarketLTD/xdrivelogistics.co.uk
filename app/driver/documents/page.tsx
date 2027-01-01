'use client';

import Link from 'next/link';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../../components/workspace/hercules/original/components/ui/dialog';

import { useEffect, useMemo, useRef, useState } from 'react';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/workspace/hercules/original/components/ui/table';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';

import { Button, buttonVariants } from '../../components/workspace/hercules/original/components/ui/button';

import { Empty, EmptyHeader, EmptyTitle } from '../../components/workspace/hercules/original/components/ui/empty';

interface DriverDoc {
  id: string;
  doc_type: string;
  file_path: string | null;
  issued_date: string | null;
  expiry_date: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  rejection_reason: string | null;
  created_at: string;
}

const DOC_TYPES = [
  { value: 'Driving Licence', label: 'Driving Licence' },
  { value: 'Insurance', label: 'Insurance' },
  { value: 'Hire & Reward', label: 'Hire & Reward' },
] as const;
type DocumentType = typeof DOC_TYPES[number]['value'];

const STATUS_TONES: Record<DriverDoc['status'], 'warning' | 'success' | 'danger' | 'neutral'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  expired: 'neutral',
};

const MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function fmtDate(value: string | null) {
  if (!value) return 'Not supplied';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not supplied' : date.toLocaleDateString('en-GB');
}

function daysUntil(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / 86_400_000);
}

function canonicalDocumentType(value: string) {
  const normalized = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (normalized === 'driving licence' || normalized === 'driver licence' || normalized === 'drivers licence') return 'Driving Licence';
  if (normalized === 'insurance' || normalized === 'insurance certificate') return 'Insurance';
  if (
    normalized === 'hire reward'
    || normalized === 'hire and reward'
    || normalized === 'hire reward insurance'
    || normalized === 'hire and reward insurance'
  ) return 'Hire & Reward';
  return value;
}

export default function DriverDocumentsPage() {
  const { user } = useAuth();
  const ownerDriver = resolveWorkspaceRole(user) === 'owner_driver';
  const [driverId, setDriverId] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [docs, setDocs] = useState<DriverDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [showUpload, setShowUpload] = useState(false);
  const [docType, setDocType] = useState<DocumentType>(DOC_TYPES[0].value);
  const [issuedDate, setIssuedDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [loadError, setLoadError] = useState('');
  const openingDocument = useRef(false);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  const loadDocs = async () => {
    const accessToken = readRouteAuthAccessToken();
    if (!accessToken) {
      setLoadError('Your session has expired. Please sign in again.');
      setDocs([]);
      return;
    }

    const response = await fetch('/api/driver/documents', {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }).catch(() => null);

    if (!response) {
      setLoadError('Your compliance documents could not be loaded.');
      setDocs([]);
      return;
    }

    const payload = await response.json().catch(() => ({})) as {
      documents?: DriverDoc[];
      driverId?: string;
      companyId?: string | null;
      error?: string;
    };

    if (!response.ok) {
      setLoadError(payload.error || 'Your compliance documents could not be loaded.');
      setDocs([]);
      return;
    }

    setLoadError('');
    setDriverId(payload.driverId ?? null);
    setCompanyId(payload.companyId ?? null);
    setDocs(payload.documents ?? []);
  };

  const loadDriver = async () => {
    if (!isSupabaseConfigured || !user?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError('');
    // Resolve the authorized driver and company IDs via the same server endpoint
    // that reads their documents. Client-side drivers RLS can differ from the
    // server's validated driver context, and must not hide valid records.
    await loadDocs();
    setLoading(false);
  };

  useEffect(() => {
    void loadDriver();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const canonicalDocs = useMemo(() => {
    const latest = new Map<string, DriverDoc>();
    for (const document of docs) {
      const type = canonicalDocumentType(document.doc_type);
      if (!DOC_TYPES.some((item) => item.value === type)) continue;
      if (!latest.has(type)) latest.set(type, { ...document, doc_type: type });
    }
    return latest;
  }, [docs]);

  const requiredReady = DOC_TYPES.filter((item) => canonicalDocs.get(item.value)?.status === 'approved').length;
  const attentionCount = DOC_TYPES.filter((item) => {
    const document = canonicalDocs.get(item.value);
    if (!document) return true;
    const days = daysUntil(document.expiry_date);
    return document.status !== 'approved' || (days != null && days <= 30);
  }).length;

  const handleUpload = async () => {
    setUploadError('');
    setUploadSuccess('');
    if (!file) return setUploadError('Select a PDF or image before submitting.');
    if (!driverId) return setUploadError('Driver profile not found.');
    if (file.size <= 0 || file.size > 10 * 1024 * 1024) return setUploadError('File must be 10 MB or smaller.');

    const extension = MIME_EXTENSIONS[file.type.toLowerCase()];
    if (!extension) return setUploadError('Use a PDF, JPG, PNG or WEBP document.');
    if (issuedDate && expiryDate && expiryDate < issuedDate) return setUploadError('Expiry date cannot be before the issue date.');

    setUploading(true);
    const accessToken = readRouteAuthAccessToken();
    if (!accessToken) {
      setUploading(false);
      setUploadError('Your session has expired. Please sign in again.');
      return;
    }

    const tenantAnchor = companyId ?? driverId;
    const uploadId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const storagePath = `${tenantAnchor}/${driverId}/${uploadId}.${extension}`;
    const { error: storageError } = await supabase.storage
      .from('driver-docs')
      .upload(storagePath, file, { contentType: file.type, upsert: false });

    if (storageError) {
      setUploading(false);
      setUploadError('The file upload failed. Please try again.');
      return;
    }

    const response = await fetch('/api/driver/documents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ storagePath, docType, issuedDate, expiryDate, mimeType: file.type }),
    }).catch(() => null);

    const recoverPersistedRecord = async () => {
      const { data, error } = await supabase
        .from('driver_documents')
        .select('id')
        .eq('driver_id', driverId)
        .eq('file_path', storagePath)
        .maybeSingle();
      return !error && Boolean(data?.id);
    };

    if (!response) {
      const persisted = await recoverPersistedRecord();
      if (!persisted) await supabase.storage.from('driver-docs').remove([storagePath]);
      setUploading(false);
      if (!persisted) {
        setUploadError('The document record could not be confirmed. The uploaded file was removed safely.');
        return;
      }
    } else {
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        const persisted = await recoverPersistedRecord();
        if (!persisted) await supabase.storage.from('driver-docs').remove([storagePath]);
        setUploading(false);
        if (!persisted) {
          setUploadError(payload.error || 'The document could not be submitted. Please try again.');
          return;
        }
      } else {
        setUploading(false);
      }
    }

    setUploadSuccess(`${docType} submitted for review.`);
    setFile(null);
    setIssuedDate('');
    setExpiryDate('');
    setDocType(DOC_TYPES[0].value);
    if (fileRef.current) fileRef.current.value = '';
    setShowUpload(false);
    await loadDocs();
  };

  const getSignedUrl = async (filePath: string, docId: string) => {
    if (!ownerDriver) {
      if (signedUrls[docId]) {
        window.open(signedUrls[docId], '_blank', 'noopener,noreferrer');
        return;
      }
      const { data, error } = await supabase.storage.from('driver-docs').createSignedUrl(filePath, 3600);
      if (error || !data?.signedUrl) { setLoadError('That document could not be opened.'); return; }
      setSignedUrls(previous => ({ ...previous, [docId]: data.signedUrl }));
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (openingDocument.current) return;
    const accessToken = readRouteAuthAccessToken();
    if (!accessToken) { setLoadError('Your session has expired. Please sign in again.'); return; }
    const tab = window.open('about:blank', '_blank');
    if (!tab) { setLoadError('Allow pop-ups to view your document.'); return; }
    tab.opener = null;
    openingDocument.current = true;
    setLoadError('');
    try {
      const response = await fetch('/api/driver/documents/' + encodeURIComponent(docId) + '/download', { headers: { Authorization: 'Bearer ' + accessToken }, cache: 'no-store' });
      const result = await response.json().catch(() => null) as {url?: string;error?: string} | null;
      if (!response.ok || !result?.url) throw Error(result?.error ?? 'That document could not be opened.');
      const url = new URL(result.url);
      if (url.protocol !== 'https:' || !url.hostname.endsWith('.supabase.co') || !url.pathname.startsWith('/storage/v1/object/sign/driver-docs/')) throw Error('Unexpected secure document URL.');
      tab.location.replace(url.toString());
    } catch (error) {
      tab.close(); setLoadError(error instanceof Error ? error.message : 'That document could not be opened.');
    } finally { openingDocument.current = false; }
  };

  const openUploadFor = (type: string) => {
    setDocType(type as DocumentType);
    setShowUpload(true);
    setUploadError('');
    setUploadSuccess('');
  };

  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <div className="hercules-original-surface" data-hercules-driver-compliance><PageContainer>
        <PageHeader eyebrow="Driver workspace" title="Documents"
        toolbar={<nav className="flex flex-wrap gap-2" aria-label="Fleet resources"><Link className={buttonVariants({variant:"secondary",size:"sm"})} href="/driver/drivers-vehicles">Drivers &amp; Vehicles</Link><Link className={buttonVariants({size:"sm"})} href="/driver/documents" aria-current="page">Documents</Link></nav>}
        description="Manage current Driver compliance documents and access retained upload history, including expired and replaced records."
        actions={<Button variant="secondary" size="sm" onClick={() => void loadDriver()} disabled={loading}>Refresh</Button>}
      />
        <p><Link href="/onboarding/documents" style={{ fontWeight: 700 }}>View or replace my onboarding documents</Link> - including Right to work and proof of address.</p>
        {loadError && <Alert variant="destructive">{loadError}</Alert>}
        {uploadError && <Alert variant="destructive">{uploadError}</Alert>}
        {uploadSuccess && <Alert role="status">{uploadSuccess}</Alert>}

        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <strong>Required documents</strong>
              <span>{requiredReady}/3 approved · {attentionCount} requiring attention</span>
            </div>
            {!showUpload && <Button variant="positive" size="sm" onClick={() => openUploadFor(DOC_TYPES[0].value)}>+ Upload document</Button>}
          </div>

          <Dialog open={showUpload} onOpenChange={(open) => { if (!uploading) { setShowUpload(open); if (!open) setUploadError(''); } }}>
            <DialogContent showCloseButton={!uploading}><DialogTitle className="text-lg font-semibold">Upload document</DialogTitle><DialogDescription className="mb-4 text-sm text-muted-foreground">Submit a compliance document for review.</DialogDescription>{uploadError && <p role="alert" className="mb-3 text-sm text-red-700">{uploadError}</p>}<div className="grid gap-4 sm:grid-cols-2">
              <label>Document type
                <select value={docType} onChange={(event) => setDocType(event.target.value as DocumentType)}>
                  {DOC_TYPES.map((document) => <option key={document.value} value={document.value}>{document.label}</option>)}
                </select>
              </label>
              <label>Issue date<input type="date" value={issuedDate} onChange={(event) => setIssuedDate(event.target.value)} /></label>
              <label>Expiry date<input type="date" value={expiryDate} onChange={(event) => setExpiryDate(event.target.value)} /></label>
              <label>File<input ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button variant="secondary" size="sm" disabled={uploading} onClick={() => { setShowUpload(false); setUploadError(''); }}>Cancel</Button>
                <Button variant="positive" size="sm" onClick={() => void handleUpload()} disabled={uploading || !file}>{uploading ? 'Uploading…' : 'Submit document'}</Button>
              </div>
            </div></DialogContent></Dialog>

          {loading ? (
            <Empty role="status"><EmptyHeader><EmptyTitle>Loading documents…</EmptyTitle></EmptyHeader></Empty>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Document</TableHead>
                    <TableHead>Issue date</TableHead>
                    <TableHead>Expiry date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Attention</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {DOC_TYPES.map((required) => {
                    const document = canonicalDocs.get(required.value);
                    const days = daysUntil(document?.expiry_date ?? null);
                    const expiryLabel = days == null ? 'No expiry supplied' : days <= 30 ? (days < 0 ? 'Expired' : `${days} days`) : 'In date';
                    const attention = !document
                      ? 'Missing'
                      : document.status !== 'approved'
                        ? document.status
                        : days != null && days <= 30
                          ? expiryLabel
                          : 'Ready';
                    const tone = !document || document.status === 'rejected' || (days != null && days < 0)
                      ? 'danger'
                      : document.status === 'pending' || (days != null && days <= 30)
                        ? 'warning'
                        : 'success';

                    return (
                      <TableRow key={required.value}>
                        <TableCell><strong>{required.label}</strong>{document && <small>Uploaded {fmtDate(document.created_at)}</small>}</TableCell>
                        <TableCell>{document ? fmtDate(document.issued_date) : '—'}</TableCell>
                        <TableCell>{document ? fmtDate(document.expiry_date) : '—'}</TableCell>
                        <TableCell>{document ? <StatusBadge tone={STATUS_TONES[document.status]}>{document.status}</StatusBadge> : <StatusBadge tone="danger">Missing</StatusBadge>}</TableCell>
                        <TableCell><StatusBadge tone={tone}>{attention}</StatusBadge></TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-2">
                            {document?.file_path && <Button variant="secondary" size="sm" onClick={() => void getSignedUrl(document.file_path as string, document.id)}>View</Button>}
                            <Button variant={document ? 'secondary' : 'positive'} size="sm" onClick={() => openUploadFor(required.value)}>{document ? 'Replace' : 'Upload'}</Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </Panel>
        {!loading && (
          <Panel title="Uploaded document history">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <strong>Uploaded document history</strong>
                <span>{docs.length} stored record(s). Expired and replaced documents remain accessible.</span>
              </div>
            </div>
            {docs.length === 0
              ? <Empty role="status"><EmptyHeader><EmptyTitle>No previously uploaded Driver documents found</EmptyTitle></EmptyHeader></Empty>
              : <div className="overflow-x-auto">
                  <Table>
                    <TableHeader><TableRow><TableHead>Document</TableHead><TableHead>Uploaded</TableHead><TableHead>Expiry</TableHead><TableHead>Status</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
                    <TableBody>{docs.map((document) => (
                      <TableRow key={document.id}>
                        <TableCell><strong>{document.doc_type}</strong></TableCell>
                        <TableCell>{fmtDate(document.created_at)}</TableCell>
                        <TableCell>{fmtDate(document.expiry_date)}</TableCell>
                        <TableCell><StatusBadge tone={STATUS_TONES[document.status]}>{document.status}</StatusBadge></TableCell>
                        <TableCell>{document.file_path
                          ? <Button variant="secondary" size="sm" onClick={() => void getSignedUrl(document.file_path as string, document.id)}>View</Button>
                          : 'File not available'}</TableCell>
                      </TableRow>
                    ))}</TableBody>
                  </Table>
                </div>}
          </Panel>
        )}
      </PageContainer></div>
    </ProtectedRoute>
  );
}
