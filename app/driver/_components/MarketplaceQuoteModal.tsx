'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../components/AuthContext';

import MarketplaceQuoteNowDialog, {
  type MarketplaceQuoteNowExtra,
} from '../../components/workspace/MarketplaceQuoteNowDialog';
import WorkspaceRestrictionBanner from '../../components/workspace/WorkspaceRestrictionBanner';
import { AlertBanner } from '../../components/workspace/WorkspaceUI';

export type MarketplaceQuoteSubmitPayload = {
  totalAmount: number;
  baseAmount: number;
  additionalExtrasGbp: number;
  collectWithinMinutes: number | null;
  message: string;
};

type QuoteTarget = {
  id: string;
  companyId?: string | null;
  reference?: string;
  stops?: {label:string; area:string; when:string}[];
  distanceMiles?: number | null;
  durationMinutes?: number | null;

  memberName: string;
  memberCode?: string | null;
  pickup: string;
  delivery: string;
  pickupAt?: string | null;
  deliveryAt?: string | null;
  vehicle: string;
  pallets?: number | null;
  weight?: string | null;
  dimensions?: string | null;
  cargo?: string | null;
  service?: string | null;
  notes?: string | null;
  paymentTerms?: string | null;
  hardPod?: string | null;
};

type QuoteExtraKind = 'congestion' | 'ferry' | 'tolls' | 'ulez';

const QUOTE_EXTRA_OPTIONS: Array<{ value: QuoteExtraKind; label: string }> = [
  { value: 'congestion', label: 'Congestion Charge' },
  { value: 'ferry', label: 'Ferry Charge' },
  { value: 'tolls', label: 'Tolls' },
  { value: 'ulez', label: 'ULEZ' },
];

const cxWhen = (value?: string | null) => {
  if (!value) return 'ASAP';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'ASAP';
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === 'hour')?.value ?? '';
  const minute = parts.find((part) => part.type === 'minute')?.value ?? '';
  const zone = parts.find((part) => part.type === 'timeZoneName')?.value ?? '';
  return `${hour}:${minute}${zone ? ` (${zone})` : ''} ${date.toLocaleDateString('en-GB')}`;
};

export default function MarketplaceQuoteModal({
  target,
  readOnlyBid,
  amount,
  message,
  working,
  error,
  onAmountChange,
  onMessageChange,
  onSubmit,
  onClose,
}: {
  target: QuoteTarget | null;
  readOnlyBid?: { status: string | null; amount: number | null; message: string | null };
  amount: string;
  message: string;
  working: boolean;
  error?: string;
  onAmountChange: (value: string) => void;
  onMessageChange: (value: string) => void;
  onSubmit: (payload: MarketplaceQuoteSubmitPayload) => void;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [extras, setExtras] = useState<MarketplaceQuoteNowExtra[]>([]);

  useEffect(() => {
    setExtras([]);
  }, [target?.id]);

  const baseAmount = Number(amount);
  const safeBaseAmount = Number.isFinite(baseAmount) && baseAmount > 0 ? baseAmount : 0;
  const extrasTotal = useMemo(
    () => extras.reduce((sum, extra) => {
      const value = Number(extra.amount);
      return sum + (Number.isFinite(value) && value > 0 ? value : 0);
    }, 0),
    [extras],
  );
  const total = safeBaseAmount + extrasTotal;

  if (!target) return null;

  return (
    <div className="xd-driver-quote-fullscreen">
      <style>{".xd-driver-quote-fullscreen .xdrive3150-live-quote .xd-quote-panel{width:100vw!important;max-width:none!important;height:100%;border-radius:0;box-shadow:none}"}</style>
    <MarketplaceQuoteNowDialog
      target={{
        id: target.id, companyId: target.companyId,
        reference: target.reference, stops: target.stops, distanceMiles: target.distanceMiles, durationMinutes: target.durationMinutes,
        memberName: target.memberName,
        memberCode: target.memberCode,
        requestedVehicle: target.vehicle,
        pickup: target.pickup,
        delivery: target.delivery,
        pickupWhen: cxWhen(target.pickupAt),
        deliveryWhen: cxWhen(target.deliveryAt),
        pickupDate: target.pickupAt ? cxWhen(target.pickupAt) : 'ASAP',
        deliveryDate: target.deliveryAt ? cxWhen(target.deliveryAt) : 'TBC',
        pickupStart: cxWhen(target.pickupAt),
        deliveryTime: cxWhen(target.deliveryAt),
        pallets: target.pallets,
        weight: target.weight,
        dimensions: target.dimensions,
        cargo: target.cargo,
        service: target.service,
        notes: target.notes,
        paymentTerms: target.paymentTerms,
        hardPod: target.hardPod,
      }}
      fleetPresentation
      working={working}
      readOnlyContent={readOnlyBid ? <><h3>Your existing quote</h3><p>Status: {readOnlyBid.status ?? 'Unknown'}</p><p>Amount: {readOnlyBid.amount == null ? 'Not supplied' : new Intl.NumberFormat('en-GB', {style:'currency',currency:'GBP'}).format(readOnlyBid.amount)}</p>{readOnlyBid.message && <p>{readOnlyBid.message}</p>}<p>Use the available quote action on the load board to change your quotation.</p></> : undefined}
      errorContent={error ? (
        <div className="xdrive-quote-modal__error">
          <AlertBanner tone="danger">{error}</AlertBanner>
          <WorkspaceRestrictionBanner operation="quote" inline />
        </div>
      ) : null}
      vehicleValue=""
      vehicleOptions={[]}
      onVehicleChange={() => undefined}
      currencyValue="GBP"
      currencyOptions={[{ value: 'GBP', label: 'GBP - Pounds' }]}
      onCurrencyChange={() => undefined}
      currencySymbol={'\u00a3'}
      amount={amount}
      onAmountChange={onAmountChange}
      extras={extras}
      extraOptions={QUOTE_EXTRA_OPTIONS}
      onAddExtra={() => setExtras((current) => [
        ...current,
        { id: `${Date.now()}-${current.length}`, kind: 'congestion', amount: '' },
      ])}
      onExtraKindChange={(id, kind) => setExtras((current) => current.map((item) => (
        item.id === id ? { ...item, kind: kind as QuoteExtraKind } : item
      )))}
      onExtraAmountChange={(id, extraAmount) => setExtras((current) => current.map((item) => (
        item.id === id ? { ...item, amount: extraAmount } : item
      )))}
      onRemoveExtra={(id) => setExtras((current) => current.filter((item) => item.id !== id))}
      onRestoreExtras={setExtras}
      total={total}
      extrasTotal={extrasTotal}
      message={message}
      onMessageChange={onMessageChange}
      onClose={onClose}
      draftOwnerId={user?.id}
      onSubmit={(meta) => onSubmit({
        totalAmount: total,
        baseAmount: safeBaseAmount,
        additionalExtrasGbp: extrasTotal,
        collectWithinMinutes: /^\d+$/.test(meta.etaToCollection) ? Number(meta.etaToCollection) : null,
        message: [message.trim(), `Service: ${meta.service}`, `ETA to Collection: ${meta.etaToCollection === 'ONTIME' ? 'On Time' : meta.etaToCollection === 'ASAP' ? 'ASAP' : `${meta.etaToCollection} minutes`}`, `Quote valid for: ${meta.validityHours} hours`].filter(Boolean).join('\n'),
      })}
    />
    </div>
  );
}
