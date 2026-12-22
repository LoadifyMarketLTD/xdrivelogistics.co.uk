'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Clock, MessagesSquare, Package, Phone, Truck, User } from 'lucide-react';
import { canonicalJobStatus } from '../../../lib/driverDashboard';
import { workspaceJobOperationalLabel } from '../../../lib/jobs/workspaceJobStage';
import { supabase } from '../../../lib/supabaseClient';
import { MemberIdentityLink } from './MemberProfile';
// Original Hercules job sheet (src/components/job-sheet.tsx) for both driver workspaces.
// XDrive supplies the assignment-scoped record; execution and POD capture stay on the booking page.
import './hercules/original/hercules-source-scoped.css';
import { driverJobLifecycle } from './hercules/original/adapters/driver-job-lifecycle';
import JobSheet, { InfoTile, JobSheetDetail, JobSheetMessage, StopCard, type JobSheetTab } from './hercules/original/components/job-sheet';
import StatusBadge from './hercules/original/components/status-badge';
import { Button, buttonVariants } from './hercules/original/components/ui/button';
import { formatDateTime } from './hercules/original/lib/format';
import { tone } from './hercules/my-loads-detail-adapter';

type DriverSheet = {
  reference: string;
  loadId: string;
  status: string;
  bookedAt: string | null;
  postingCompanyId: string | null;
  bookedBy: string;
  memberCode: string | null;
  memberPhone: string | null;
  executingCompanyId: string | null;
  driverId: string;
  driverName: string | null;
  agreedRate: number | null;
  agreedGross: number | null;
  vatRate: number | null;
  vatAmount: number | null;
  currency: string;
  paymentTerms: string | null;
  paymentDueDays: number | null;
  commercialSnapshotAvailable: boolean;
  customerName: string | null;
  customerReference: string | null;
  purchaseOrderNumber: string | null;
  bookingReference: string | null;
  distanceMiles: number | null;
  requestedVehicle: string | null;
  allocatedVehicle: {
    id: string | null;
    ref: string | null;
    type: string | null;
    bodyType: string | null;
    make: string | null;
    model: string | null;
    payloadKg: number | null;
    palletsCapacity: number | null;
    hasTailLift: boolean | null;
    source: 'job' | 'none';
  };
  cargo: {
    type: string | null;
    weightKg: number | null;
    pallets: number | null;
    lengthCm: number | null;
    widthCm: number | null;
    heightCm: number | null;
    cargoValueGbp: number | null;
    palletType: string | null;
    stackable: boolean | null;
  };
  requirements: string[];
  hardCopyPod: string;
  podRequired: boolean;
  pickup: {
    address: string | null;
    postcode: string | null;
    dateTime: string | null;
    slot: string | null;
    contactName: string | null;
    contactPhone: string | null;
    notes: string | null;
  };
  delivery: {
    address: string | null;
    postcode: string | null;
    dateTime: string | null;
    slot: string | null;
    contactName: string | null;
    contactPhone: string | null;
    notes: string | null;
    receiverName: string | null;
    signatureRecorded: boolean;
  };
  pod: {
    generated: boolean | null;
    generatedAt: string | null;
    photoCount: number;
    collectionPhotoRecorded: boolean;
    receiverName: string | null;
    signatureRecorded: boolean;
  };
  publicQuoteNotes: string | null;
  executionInstructions: string | null;
  driverNotes: string | null;
  documentChecklist: string[];
  timeline: Array<{ id: string | null; eventType: string; message: string | null; meta?: unknown; createdAt: string | null }>;
  documents: Array<{ id: string | null; type: string; fileName: string | null; filePath: string | null; createdAt: string | null }>;
  invoices: Array<{ id: string | null; number: string | null; status: string | null; paymentStatus: string | null; amount: number | null; currency: string; dueDate: string | null }>;
  partial: boolean;
  unavailable: { bodyType: string | null; extras: string; bookingFooter: string };
};

type ReviewRow = { id: string; rating: number | null; comment: string | null; created_at: string | null };

const valid = (value: string | null | undefined): value is string => Boolean(value) && Number.isFinite(Date.parse(value as string));
const when = (value: string | null | undefined) => (valid(value) ? formatDateTime(value) : 'Not supplied');
const money = (value: number | null | undefined, currency = 'GBP') =>
  typeof value === 'number' && Number.isFinite(value)
    ? new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(value)
    : 'Not supplied';
const human = (value: string | null | undefined) => {
  const text = value?.replace(/_/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Not supplied';
};

function Section({ title, rows }: { title: string; rows: ReadonlyArray<readonly [string, ReactNode]> }) {
  return <section className="space-y-2 rounded-lg border p-3">
    <h3 className="text-xs font-semibold">{title}</h3>
    <dl className="space-y-1.5 text-sm">
      {rows.map(([label, value]) => <div key={label} className="flex items-start justify-between gap-3">
        <dt className="shrink-0 text-muted-foreground">{label}</dt>
        <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
      </div>)}
    </dl>
  </section>;
}

/** Opens the assigned booking in the original slide-over. `showPrice` is Owner Driver only. */
export function DriverJobSheetPanel({ jobId, onClose, showPrice, tab = 'overview' }: {
  jobId: string | null; onClose: () => void; showPrice: boolean; tab?: JobSheetTab;
}) {
  return <JobSheet open={Boolean(jobId)} onClose={onClose}>
    {jobId ? <DriverJobDetail key={jobId} jobId={jobId} showPrice={showPrice} tab={tab} /> : null}
  </JobSheet>;
}

function DriverJobDetail({ jobId, showPrice, tab }: { jobId: string; showPrice: boolean; tab: JobSheetTab }) {
  const [sheet, setSheet] = useState<DriverSheet | null>(null);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const { data: session } = await supabase.auth.getSession();
        const token = session.session?.access_token;
        if (!token) throw new Error('Your session has expired. Sign in again.');
        const [sheetResponse, reviewsResult] = await Promise.all([
          fetch(`/api/driver/jobs/${encodeURIComponent(jobId)}/sheet`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }),
          supabase.from('reviews').select('id, rating, comment, created_at').eq('job_id', jobId).order('created_at', { ascending: false }).limit(20),
        ]);
        const payload = await sheetResponse.json().catch(() => ({})) as { sheet?: DriverSheet; error?: string };
        if (!sheetResponse.ok || !payload.sheet) throw new Error(payload.error || 'The assigned job sheet could not be loaded.');
        if (!cancelled) {
          setSheet(payload.sheet);
          setReviews((reviewsResult.data as ReviewRow[] | null) ?? []);
        }
      } catch (reason) {
        if (!cancelled) {
          setSheet(null);
          setReviews([]);
          setError(reason instanceof Error ? reason.message : 'The assigned job sheet could not be loaded.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [jobId]);

  const dimensions = useMemo(() => {
    if (!sheet) return 'Not supplied';
    const values = [sheet.cargo.lengthCm, sheet.cargo.widthCm, sheet.cargo.heightCm];
    return values.every((value) => value == null)
      ? 'Not supplied'
      : `${values.map((value) => value == null ? '—' : value).join(' × ')} cm`;
  }, [sheet]);

  if (loading) return <JobSheetMessage title="Job details"><p role="status">Loading the assigned job sheet…</p></JobSheetMessage>;
  if (!sheet || error) return <JobSheetMessage title="Job details"><p role="alert">{error || 'Job sheet unavailable.'}</p></JobSheetMessage>;

  const status = canonicalJobStatus(sheet.status, sheet.status);
  const allocatedVehicle = sheet.allocatedVehicle.source === 'none'
    ? 'Not assigned'
    : sheet.allocatedVehicle.ref ?? ([sheet.allocatedVehicle.make, sheet.allocatedVehicle.model].filter(Boolean).join(' ') || human(sheet.allocatedVehicle.type));
  const notes = ([
    ['Public quote notes', sheet.publicQuoteNotes],
    ['Execution instructions', sheet.executionInstructions],
    ['Driver notes', sheet.driverNotes],
  ] as [string, string | null][]).filter((entry): entry is [string, string] => Boolean(entry[1]));
  const contact = (name: string | null, phone: string | null) => [name, phone].filter(Boolean).join(' · ') || 'Contact not supplied';
  const place = (address: string | null, postcode: string | null) => {
    if (!address) return postcode ?? 'Not supplied';
    return postcode && !address.toUpperCase().includes(postcode.toUpperCase()) ? `${address}, ${postcode}` : address;
  };
  const timing = (dateTime: string | null, slot: string | null) => `${when(dateTime)}${slot ? ` · ${slot}` : ''}`;

  return <JobSheetDetail
    status={{ label: workspaceJobOperationalLabel({ status, assigned_driver_id: sheet.driverId }), tone: tone({ status, assigned_driver_id: sheet.driverId } as Parameters<typeof tone>[0]) }}
    reference={sheet.reference}
    description={[sheet.bookedBy, showPrice ? money(sheet.agreedRate, sheet.currency) : null, sheet.distanceMiles != null ? `${sheet.distanceMiles} mi` : null].filter(Boolean).join(' · ')}
    tab={tab}
    notice={sheet.partial ? <p role="alert" className="mt-2 rounded-md bg-xd-warning/10 px-3 py-2 text-xs text-[#8A5A00]">Part of this record is temporarily unavailable. Missing values are left unfilled.</p> : undefined}
    stages={driverJobLifecycle(sheet)}
    activity={[...sheet.timeline].reverse().map((event, index) => ({ id: event.id ?? `${event.eventType}-${index}`, label: human(event.eventType), at: valid(event.createdAt) ? event.createdAt : null, detail: event.message ?? 'Operational update' }))}
    overview={<>
      <div className="grid grid-cols-2 gap-3">
        <InfoTile icon={User} label="Driver" value={sheet.driverName ?? 'Assigned to you'} sub={sheet.allocatedVehicle.type ? human(sheet.allocatedVehicle.type) : undefined} />
        <InfoTile icon={Truck} label="Vehicle" value={allocatedVehicle} sub={human(sheet.requestedVehicle)} />
        <InfoTile icon={Phone} label="Booked by" value={sheet.postingCompanyId ? <MemberIdentityLink companyId={sheet.postingCompanyId}>{sheet.bookedBy}</MemberIdentityLink> : sheet.bookedBy} sub={[sheet.memberCode ? `Member ID ${sheet.memberCode}` : null, sheet.memberPhone].filter(Boolean).join(' · ') || undefined} />
        <InfoTile icon={Clock} label="Collection" value={when(sheet.pickup.dateTime)} sub={sheet.pickup.postcode ?? sheet.pickup.address ?? undefined} />
        <InfoTile icon={Package} label="Cargo" value={human(sheet.cargo.type)} sub={[sheet.cargo.weightKg != null ? `${sheet.cargo.weightKg} kg` : null, sheet.cargo.pallets != null ? `${sheet.cargo.pallets} pallets` : null].filter(Boolean).join(' · ') || undefined} />
        <InfoTile icon={Clock} label="Delivery" value={when(sheet.delivery.dateTime)} sub={sheet.delivery.postcode ?? sheet.delivery.address ?? undefined} />
      </div>
      {sheet.allocatedVehicle.source === 'none' ? <p className="text-xs text-muted-foreground">No persistent job-level execution vehicle is recorded.</p> : null}
      {showPrice ? <Section title="Commercial terms" rows={[
        ['Agreed rate', money(sheet.agreedRate, sheet.currency)],
        ['VAT', money(sheet.vatAmount, sheet.currency)],
        ['Payment terms', `${sheet.paymentTerms ?? 'Not supplied'}${sheet.paymentDueDays != null ? ` · ${sheet.paymentDueDays} days` : ''}`],
      ]} /> : null}
      <Section title="Load and references" rows={[
        ['Customer ref', sheet.customerReference ?? 'Not supplied'],
        ['PO number', sheet.purchaseOrderNumber ?? 'Not supplied'],
        ['Dimensions', dimensions],
        ['Body type', sheet.allocatedVehicle.bodyType ?? 'Not supplied'],
        ...(showPrice ? [['Cargo value', money(sheet.cargo.cargoValueGbp)] as const] : []),
        ...(sheet.requirements.length ? [['Requirements', sheet.requirements.join(' · ')] as const] : []),
        ...(sheet.documentChecklist.length ? [['Paperwork', sheet.documentChecklist.join(' · ')] as const] : []),
      ]} />
      {notes.map(([label, value]) => <section key={label} className="rounded-lg border p-3 text-sm"><h3 className="text-xs font-semibold">{label}</h3><p className="pt-1 break-words">{value}</p></section>)}
      <section className="space-y-2 rounded-lg border p-3 text-sm">
        <h3 className="text-xs font-semibold">Documents</h3>
        {sheet.documents.length ? <ul className="divide-y">{sheet.documents.map((document, index) => <li key={document.id ?? `${document.fileName}-${index}`} className="flex items-center justify-between gap-2 py-2">
          <span className="min-w-0"><span className="block truncate font-medium">{document.fileName ?? document.type}</span><span className="text-xs text-muted-foreground">{human(document.type)} · {when(document.createdAt)}</span></span>
          {document.filePath?.startsWith('http') ? <Button size="sm" variant="secondary" onClick={() => window.open(document.filePath ?? '', '_blank', 'noopener,noreferrer')}>Open</Button> : <span className="text-xs text-muted-foreground">Stored securely</span>}
        </li>)}</ul> : <p className="text-muted-foreground">No job documents attached.</p>}
      </section>
      <section className="space-y-2 rounded-lg border p-3 text-sm">
        <h3 className="text-xs font-semibold">Invoicing</h3>
        {showPrice && sheet.invoices.length ? <ul className="divide-y">{sheet.invoices.map((invoice, index) => <li key={invoice.id ?? `${invoice.number}-${index}`} className="flex items-center justify-between gap-2 py-2">
          <span className="min-w-0"><span className="font-mono font-medium">{invoice.number ?? 'Invoice'}</span> · {money(invoice.amount, invoice.currency)}<span className="block text-xs text-muted-foreground">{valid(invoice.dueDate) ? `Due ${when(invoice.dueDate)}` : 'No due date'}</span></span>
          <StatusBadge tone="neutral">{human(invoice.paymentStatus ?? invoice.status)}</StatusBadge>
        </li>)}</ul> : <p className="text-muted-foreground">{showPrice ? 'No invoice is visible for this job.' : 'Driver assignment does not grant company invoice visibility.'}</p>}
      </section>
      {reviews.length ? <section className="space-y-2 rounded-lg border p-3 text-sm"><h3 className="text-xs font-semibold">Feedback</h3>{reviews.map((review) => <p key={review.id}><strong>{review.rating != null ? `${review.rating}/5` : 'Feedback'}</strong> · {review.comment ?? 'No comment supplied'}<span className="block text-xs text-muted-foreground">{when(review.created_at)}</span></p>)}</section> : null}
      <Link className={buttonVariants({ variant: 'secondary', className: 'w-full' })} href={`/driver/messages?jobId=${encodeURIComponent(jobId)}`}><MessagesSquare className="size-4" /> Message about this booking</Link>
    </>}
    stops={<>
      <StopCard index={1} kind="collection" timing={timing(sheet.pickup.dateTime, sheet.pickup.slot)} place={place(sheet.pickup.address, sheet.pickup.postcode)} contact={contact(sheet.pickup.contactName, sheet.pickup.contactPhone)} note={sheet.pickup.notes}>
        <div className="mt-3 rounded-md bg-muted/40 px-3 py-2 text-xs"><StatusBadge tone={sheet.pod.collectionPhotoRecorded ? 'success' : 'neutral'}>{sheet.pod.collectionPhotoRecorded ? 'Collection photo recorded' : 'No collection photo'}</StatusBadge></div>
      </StopCard>
      <StopCard index={2} kind="delivery" timing={timing(sheet.delivery.dateTime, sheet.delivery.slot)} place={place(sheet.delivery.address, sheet.delivery.postcode)} contact={contact(sheet.delivery.contactName, sheet.delivery.contactPhone)} note={sheet.delivery.notes}>
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs">
          <StatusBadge tone={sheet.pod.generated ? 'success' : 'warning'}>{sheet.pod.generated ? 'POD completed' : 'POD not completed'}</StatusBadge>
          <span className="text-muted-foreground">{[sheet.pod.signatureRecorded ? `Signed by ${sheet.pod.receiverName ?? 'recipient'}` : 'Signature not recorded', `${sheet.pod.photoCount} photos`, valid(sheet.pod.generatedAt) ? when(sheet.pod.generatedAt) : null].filter(Boolean).join(' · ')}</span>
        </div>
      </StopCard>
      <p className="text-xs text-muted-foreground">Digital POD is mandatory for every XDrive job. Hard copy: {sheet.hardCopyPod}</p>
    </>}
    actions={<Link className={buttonVariants({ className: 'flex-1' })} href={`/driver/jobs/${encodeURIComponent(jobId)}`}>Open booking and POD</Link>}
  />;
}
