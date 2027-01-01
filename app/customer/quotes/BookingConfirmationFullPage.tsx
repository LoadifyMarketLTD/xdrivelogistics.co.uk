'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';
import { BOOKING_PAYMENT_OBLIGATION_ACKNOWLEDGEMENT_TEXT } from '../../../lib/legal/paymentObligation';
import styles from './BookingConfirmationFullPage.module.css';

export type BookingConfirmationDetails = {
  jobId: string;
  amount: number;
  currency: string;
  pickup: string;
  delivery: string;
  pickupDate: string | null;
  deliveryDate: string | null;
  vehicle: string;
  pallets: number | null;
  vehicleCapacityPallets?: number | null;
  loadWeightKg?: number | null;
  tailLift: boolean;
  paymentTerms: string | null;
  carrierName: string;
  companyName: string | null;
  memberId: string | null;
  phone: string | null;
  availability: string | null;
  memberSince?: string | null;
  completedJobs?: number | null;
  customerRating?: number | null;
  documentStatuses?: Array<{ name: string; status: string; expiryDate: string | null }>;
  verificationUnavailable?: boolean;
  ownerDriver: boolean;
  message: string | null;
};

function displayDate(value: string | null) {
  if (!value) return 'Not specified';
  const d = new Date(value);
  return Number.isNaN(d.valueOf()) ? 'Not specified' : d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function BookingConfirmationFullPage({ details, working, error, onCancel, onConfirm }: {
  details: BookingConfirmationDetails;
  working: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [detailsAccepted, setDetailsAccepted] = useState(false);
  const [paymentAccepted, setPaymentAccepted] = useState(false);
  const [availabilityAcknowledged, setAvailabilityAcknowledged] = useState(false);
  const acknowledgementsComplete = detailsAccepted && paymentAccepted && availabilityAcknowledged;
  const ready = detailsAccepted && paymentAccepted && availabilityAcknowledged && !working;
  const sendOrShowRequirements = () => {
    if (working) return;
    if (acknowledgementsComplete) { onConfirm(); return; }
    document.getElementById(!detailsAccepted ? 'award-collection-confirm' : !paymentAccepted ? 'award-payment-confirm' : 'award-availability-confirm')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !working) onCancel(); };
    document.addEventListener('keydown', onEscape);
    return () => { document.body.style.overflow = previous; document.removeEventListener('keydown', onEscape); };
  }, [onCancel, working]);

  const price = new Intl.NumberFormat('en-GB', { style: 'currency', currency: details.currency || 'GBP' }).format(details.amount);
  const compliance = ['Driving licence', 'Driver insurance', 'Goods in Transit', 'Vehicle insurance', 'MOT', 'Identity verification'];

  const documents = details.documentStatuses ?? [];
  const documentFor = (label: string) => {
    const match = (scope: string, term: RegExp) => documents.find((doc) => {
      const name = doc.name.toLowerCase().replace(/[_-]+/g, ' ');
      return name.startsWith(scope.toLowerCase() + ' · ') && term.test(name);
    });
    if (label === 'Driving licence') return match('Driver', /driving licence|driving license/);
    if (label === 'Driver insurance') return match('Driver', /insurance|hire.*reward/);
    if (label === 'Goods in Transit') return documents.find((doc) => /goods[\s._-]*in[\s._-]*transit|\bgit\b/i.test(doc.name));
    if (label === 'Vehicle insurance') return match('Vehicle', /insurance/);
    if (label === 'MOT') return match('Vehicle', /\bmot\b/);
    if (label === 'Identity verification') return match('Driver', /identity|right.to.work|passport/);
    return undefined;
  };
  const documentStatusText = (doc?: {status:string;expiryDate:string|null}) => doc ?
    (doc.status + (doc.expiryDate ? ' · Expires ' + doc.expiryDate : '')) : details.verificationUnavailable ? 'Verification temporarily unavailable' : 'No matching verification record';
  const mappedDocuments = new Set(compliance.map((name) => documentFor(name)?.name).filter(Boolean));
  const otherDocuments = documents.filter((doc) => !mappedDocuments.has(doc.name));

  const fact=(label:string,value:React.ReactNode)=><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="break-words font-medium">{value}</p></div>;
  return (
    <div className={'hercules-original-surface '+styles.backdrop} role="dialog" aria-modal="true" aria-label="Confirm booking offer">
      <div className={styles.page}>
        <header className={styles.header}><PageContainer className="gap-3 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Image src="/xdrive-logo-horizontal.png" alt="XDrive Logistics" width={204} height={52} priority className="max-w-36 sm:max-w-none"/>
            <span className="font-mono text-xs text-muted-foreground">XDL-{details.jobId.slice(0,8).toUpperCase()}</span>
          </div>
          <PageHeader eyebrow="Review & confirm booking offer" title={<>{details.pickup} to {details.delivery}</>}
            description={<>{details.vehicle.replace(/\b\w/g, letter => letter.toUpperCase())}{details.tailLift && !/tail[\s_-]*lift/i.test(details.vehicle)?' · Tail-lift':''}{details.pallets!=null?' · '+details.pallets+' pallets':''}</>}
            actions={<div className="flex flex-wrap items-center gap-3">
              <div><p className="text-xs text-muted-foreground">Agreed quote</p><p className="text-xl font-semibold">{price}</p><StatusBadge tone="warning">Carrier acceptance required</StatusBadge></div>
              <Button variant="commercial" onClick={sendOrShowRequirements} disabled={working}>{working?'Sending...':'Award Job · Send Offer'}</Button>
            </div>}/>
        </PageContainer></header>
        <main className={styles.content}>
          <PageContainer>
            <div className="grid gap-4 xl:grid-cols-3">
              <Panel title="Transport & Schedule" description="Load details" bodyClassName="space-y-3 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {fact('Collection',<>{displayDate(details.pickupDate)}<br/>{details.pickup}</>)}
                  {fact('Delivery',<>{displayDate(details.deliveryDate)}<br/>{details.delivery}</>)}
                  {fact('Vehicle',details.vehicle.replace(/\b\w/g,letter=>letter.toUpperCase()))}
                  {fact('Cargo',details.pallets!=null?details.pallets+' pallets':'Pallet quantity not supplied')}
                  {details.loadWeightKg!=null&&fact('Load weight',details.loadWeightKg+' kg')}
                  {details.vehicleCapacityPallets!=null&&fact('Vehicle capacity','Up to '+details.vehicleCapacityPallets+' pallets')}
                  {fact('Payment terms',details.paymentTerms||'Refer to agreed booking terms')}
                  {fact('Offer status','Awaiting send')}
                </div>
              </Panel>
              <Panel title="Selected Transport Partner" description={details.ownerDriver?'Owner Driver':'Carrier profile'} bodyClassName="space-y-3 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-lg bg-muted text-lg font-semibold">{(details.carrierName||'?').trim().split(/\s+/).slice(0,2).map(s=>s[0]?.toUpperCase()).join('')}</span>
                  <div className="min-w-0 flex-1"><p className="font-semibold">{details.carrierName}</p>{details.companyName&&details.companyName.trim().toLocaleLowerCase()!==details.carrierName.trim().toLocaleLowerCase()&&<p>{details.companyName}</p>}<p className="text-xs text-muted-foreground">{[details.memberId,details.phone].filter(Boolean).join(' · ')||'Contact details unavailable'}</p></div>
                  {details.availability&&<StatusBadge tone="neutral">{details.availability.replaceAll('_',' ')}</StatusBadge>}
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {fact('Member since',details.memberSince?new Date(details.memberSince).toLocaleDateString('en-GB',{month:'short',year:'numeric'}):'Not available')}
                  {fact('Completed jobs',details.completedJobs??'Not available')}
                  {fact('Customer rating',details.customerRating!=null?details.customerRating.toFixed(1)+' / 5':'Not rated')}
                </div>
                <p className="text-xs text-muted-foreground">Member history, completed jobs and ratings are shown only when verified XDrive records are available. No rating is assumed.</p>
                {details.message&&<div className="rounded-lg border p-3 text-sm"><strong>Carrier message:</strong> {details.message}</div>}
              </Panel>
              <Panel title="Documents & Compliance" description="Records from XDrive" bodyClassName="space-y-3 p-4">
                <div className="grid gap-2 sm:grid-cols-2">{compliance.map(name=><div key={name}>{fact(name,documentStatusText(documentFor(name)))}</div>)}{otherDocuments.map(doc=><div key={doc.name}>{fact(doc.name,documentStatusText(doc))}</div>)}</div>
                <p className="text-xs text-muted-foreground">Document status reflects available verification records, including expiry dates. Missing or unverified records are never assumed approved.</p>
              </Panel>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="Collection & Delivery Responsibility" description="Customer / Broker" bodyClassName="space-y-3 p-4">
                <p className="text-sm">The Customer / Broker approving this booking must supply the carrier with <strong>complete, correct and up-to-date</strong> collection and delivery information upon booking acceptance, before collection, and communicate any changes promptly.</p>
                <ul className="grid gap-2 sm:grid-cols-2">{['Full collection address','Full delivery address','Contact names & numbers','Confirmed dates & time windows','Cargo, access & handling details','References & site instructions'].map(t=><li key={t} className="rounded-md border p-2 text-sm">{t}</li>)}</ul>
                <label id="award-collection-confirm" className={styles.confirm}><input type="checkbox" checked={detailsAccepted} onChange={e=>setDetailsAccepted(e.target.checked)}/><span>I confirm that my company is responsible for supplying all required full collection and delivery details.</span></label>
              </Panel>
              <Panel title="Payment & Legal Agreement" description="Required acknowledgement" bodyClassName="space-y-3 p-4">
                <Alert><strong>Agreed price: {price}.</strong> Customer / Broker is responsible for paying the selected carrier under the agreed booking terms. A transport agreement is formed only when the carrier accepts this offer.</Alert>
                <p className="text-sm">{BOOKING_PAYMENT_OBLIGATION_ACKNOWLEDGEMENT_TEXT}</p>
                <label id="award-payment-confirm" className={styles.confirm}><input type="checkbox" checked={paymentAccepted} onChange={e=>setPaymentAccepted(e.target.checked)}/><span>I acknowledge my company&apos;s obligation to pay the selected carrier under the agreed booking terms.</span></label>
                <p className="text-xs text-muted-foreground">Sending the offer creates a pending carrier acceptance request, not an accepted booking.</p>
              </Panel>
            </div>
            <Panel title={<>Carrier Availability &amp; Booking Acceptance</>} description="Required acknowledgement" bodyClassName="space-y-3 p-4">
              <p className="text-sm">The selected carrier may have submitted quotations for other transport jobs and may have accepted another booking since submitting this quotation. If availability has not been confirmed directly with the carrier, including by telephone where appropriate, I understand that the carrier may already be committed to other work. Sending this booking offer does not guarantee the carrier&apos;s current availability or constitute acceptance by the carrier. The transport remains subject to confirmation by an authorised representative of the carrier.</p>
              <label id="award-availability-confirm" className={styles.confirm}><input type="checkbox" checked={availabilityAcknowledged} onChange={event=>setAvailabilityAcknowledged(event.target.checked)}/><span>I understand that this offer requires carrier acceptance and that the carrier may no longer be available.</span></label>
            </Panel>
          </PageContainer>
        </main>
        <footer className={styles.footer}>
          <div className="min-w-0">
            <StatusBadge tone={ready?'success':'neutral'}>{ready?'All three acknowledgements completed':'All three acknowledgements required before sending'}</StatusBadge>
            {error&&<p role="alert" className="mt-1 text-sm text-destructive">{error}</p>}
          </div>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={onCancel} disabled={working}>Cancel</Button>
            <Button variant="positive" onClick={onConfirm} disabled={!ready}>{working?'Sending...':'Award Job · Send Offer →'}</Button>
          </div>
        </footer>
      </div>
    </div>
  );
}