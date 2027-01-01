'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../../components/workspace/hercules/original/components/ui/dialog';

export default function DriverInvoicePreviewModal({
  invoiceId,
  invoiceNumber,
  onClose,
}: {
  invoiceId: string | null;
  invoiceNumber?: string | null;
  onClose: () => void;
}) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;

    const loadPreview = async () => {
      if (!invoiceId) {
        setPdfUrl(null);
        setError('');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      setPdfUrl(null);
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error('Your session has expired. Sign in again.');
        const response = await fetch(`/api/driver/finance/invoices/${encodeURIComponent(invoiceId)}/preview`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({})) as { error?: string };
          throw new Error(payload.error || 'Invoice preview could not be generated.');
        }
        const blob = await response.blob();
        if (!blob.size || !blob.type.includes('pdf')) throw new Error('The invoice preview response is not a valid PDF.');
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Invoice preview could not be generated.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadPreview();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [invoiceId]);

  if (!invoiceId) return null;

  return (
    <Dialog open={Boolean(invoiceId)} onOpenChange={open=>{if(!open)onClose()}}>
      <DialogContent showCloseButton={false} className="flex h-[90dvh] max-h-[90dvh] w-full max-w-[calc(100%-1.5rem)] flex-col gap-3 overflow-hidden sm:max-w-5xl">
        <DialogHeader className="flex shrink-0 flex-row flex-wrap items-center justify-between gap-2">
          <div><DialogTitle>Invoice preview{invoiceNumber ? ` \u00b7 ${invoiceNumber}` : ''}</DialogTitle>
            <DialogDescription>Secure invoice PDF preview. No invoice is sent from this view.</DialogDescription></div>
          <Button variant="secondary" onClick={onClose}>Return to Diary</Button>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border">
          {loading && <div className="p-4 text-sm text-muted-foreground" role="status">Generating secure invoice preview...</div>}
          {error && <div className="p-4 text-sm text-destructive" role="alert">{error}</div>}
          {pdfUrl && <iframe className="min-h-0 w-full flex-1 border-0" src={pdfUrl} title={invoiceNumber ? `Invoice ${invoiceNumber}` : 'Invoice preview'} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
