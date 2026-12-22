'use client';

import { useState, type ReactNode } from 'react';
import './hercules/original/hercules-source-scoped.css';
import CarrierQuoteInformation, { CARRIER_QUOTE_TABS, type CarrierQuoteTab } from './hercules/carrier-quote-information';
import StatusBadge from './hercules/original/components/status-badge';
import { Button } from './hercules/original/components/ui/button';
import { Input } from './hercules/original/components/ui/input';
import { NativeSelect, NativeSelectOption } from './hercules/original/components/ui/native-select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './hercules/original/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './hercules/original/components/ui/tabs';
import { Textarea } from './hercules/original/components/ui/textarea';

/** Carrier quote on the original Hercules load sheet: routes/_app/-components/load-detail-sheet.tsx (LoadDetail and CarrierQuote). */
export type MarketplaceQuoteNowTarget = {
  id: string;
  companyId?: string | null;
  reference?: string;
  stops?: {label:string; area:string; when:string}[];
  distanceMiles?: number | null;
  durationMinutes?: number | null;

  memberName: string;
  memberCode?: string | null;
  requestedVehicle: string;
  pickup: string;
  delivery: string;
  pickupWhen: ReactNode;
  deliveryWhen: ReactNode;
  pickupDate?: string | null;
  deliveryDate?: string | null;
  pickupStart?: string | null;
  deliveryTime?: string | null;
  pallets?: number | null;
  weight?: string | null;
  dimensions?: string | null;
  cargo?: string | null;
  service?: string | null;
  notes?: string | null;
  paymentTerms?: string | null;
  hardPod?: string | null;
};
export type MarketplaceQuoteNowOption = { value: string; label: string };
export type MarketplaceQuoteNowExtra = { id: string; kind: string; amount: string };
export type MarketplaceQuoteMeta = { service: string; etaToCollection: string; validityHours: string };

type QuoteProps = {
  target: MarketplaceQuoteNowTarget;
  working: boolean;
  errorContent?: ReactNode;
  readOnlyContent?: ReactNode;
  vehicleValue: string;
  vehiclePlaceholder?: string;
  vehicleOptions?: MarketplaceQuoteNowOption[];
  vehicleLoading?: boolean;
  onVehicleChange: (value: string) => void;
  selectedVehicleImageSrc?: string | null;
  currencyValue: string;
  currencyOptions: MarketplaceQuoteNowOption[];
  onCurrencyChange: (value: string) => void;
  currencySymbol: string;
  amount: string;
  onAmountChange: (value: string) => void;
  extras: MarketplaceQuoteNowExtra[];
  extraOptions: MarketplaceQuoteNowOption[];
  onAddExtra: () => void;
  onExtraKindChange: (id: string, kind: string) => void;
  onExtraAmountChange: (id: string, amount: string) => void;
  onRemoveExtra: (id: string) => void;
  onRestoreExtras: (extras: MarketplaceQuoteNowExtra[]) => void;
  total: number;
  extrasTotal: number;
  message: string;
  onMessageChange: (value: string) => void;
  onClose: () => void;
  onSubmit: (meta: MarketplaceQuoteMeta) => void;
  draftOwnerId?: string | null;
  fleetPresentation?: boolean;
};

export default function MarketplaceQuoteNowDialog({
  target, working, errorContent, readOnlyContent, vehicleValue, vehiclePlaceholder = 'Choose vehicle later',
  vehicleOptions = [], vehicleLoading = false, onVehicleChange, selectedVehicleImageSrc,
  currencyValue, currencyOptions, onCurrencyChange, currencySymbol, amount, onAmountChange,
  extras, extraOptions, onAddExtra, onExtraKindChange, onExtraAmountChange, onRemoveExtra, onRestoreExtras,
  total, extrasTotal, message, onMessageChange, onClose, onSubmit, draftOwnerId, fleetPresentation = false,
}: QuoteProps) {
  const [activeTab, setActiveTab] = useState<CarrierQuoteTab>('Quote');
  const [service, setService] = useState('Standard');
  const [eta, setEta] = useState('');
  const [validity, setValidity] = useState('24');
  const [draftNotice, setDraftNotice] = useState('');
  const load = {
    id: target.id, companyId: target.companyId, reference: target.reference, memberCode: target.memberCode, stops: target.stops, distanceMiles: target.distanceMiles, durationMinutes: target.durationMinutes, from: target.pickup, to: target.delivery, customer: target.memberName,
    vehicle: target.requestedVehicle, pickupDate: target.pickupDate, deliveryDate: target.deliveryDate,
    pickupStart: target.pickupStart, deliveryTime: target.deliveryTime, pallets: target.pallets,
    weight: target.weight, dimensions: target.dimensions, cargo: target.cargo, service: target.service,
    notes: target.notes, paymentTerms: target.paymentTerms, hardPod: target.hardPod,
  };
  const draftScope = draftOwnerId ? `${draftOwnerId}:${target.id}` : null;
  const draftKey = draftScope ? `xdrive-quote-draft:${draftScope}` : null;
  const saveDraft = () => {
    if (!draftKey) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify({ amount, vehicleValue, currencyValue, message, service, eta, validity, extras }));
      setDraftNotice('Draft saved on this device. Not submitted.');
    } catch { setDraftNotice('Unable to save draft on this device.'); }
  };
  const restoreDraft = () => {
    if (!draftKey) return;
    try {
      // Drafts saved before the Hercules sheet used the previous key; they stay restorable.
      const draft = JSON.parse(localStorage.getItem(draftKey) || localStorage.getItem(`xdrive-3150-quote-draft:${draftScope}`) || 'null') as (Record<string,string> & { extras?: unknown }) | null;
      if (!draft) { setDraftNotice('No draft saved for this load.'); return; }
      onAmountChange(draft.amount || '');
      onVehicleChange(draft.vehicleValue || '');
      if (currencyOptions.some((item) => item.value === draft.currencyValue)) onCurrencyChange(draft.currencyValue);
      onMessageChange(draft.message || '');
      // Restore the commercial snapshot, never retain unrelated extra charges.
      const restoredExtras = Array.isArray(draft.extras) ? draft.extras.filter((item): item is MarketplaceQuoteNowExtra => Boolean(item && typeof item.id === 'string' && typeof item.kind === 'string' && typeof item.amount === 'string' && extraOptions.some(option => option.value === item.kind) && Number.isFinite(Number(item.amount)) && Number(item.amount) >= 0)) : [];
      onRestoreExtras(restoredExtras);
      setService(draft.service || 'Standard'); setEta(draft.eta || ''); setValidity(draft.validity || '24');
      setDraftNotice('Draft restored.');
    } catch { setDraftNotice('Saved draft is unavailable.'); }
  };
  const submit = () => {
    if (readOnlyContent || working || !(Number(amount) > 0) || !(total > 0) || !eta) return;
    onSubmit({ service, etaToCollection: eta, validityHours: validity });
  };
  const price = <Field label={fleetPresentation ? `My Quotes (${currencySymbol}) *` : `Your Price (${currencyValue}) *`}>
    <span className="flex items-center gap-2"><span className="text-sm text-muted-foreground">{currencySymbol}</span><Input id="marketplace-quote-amount" type="number" inputMode="decimal" min="0.01" step="0.01" required placeholder="0.00" value={amount} onChange={(event) => onAmountChange(event.target.value)} /></span>
  </Field>;
  const currency = <Field label={fleetPresentation ? 'Choose currency' : 'Currency'}><NativeSelect className="w-full" value={currencyValue} onChange={(event) => onCurrencyChange(event.target.value)}>{currencyOptions.map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}</NativeSelect></Field>;
  const notes = <Field label="Notes to Customer (Optional)">
    <Textarea maxLength={250} rows={3} value={message} onChange={(event) => onMessageChange(event.target.value)} placeholder="Vehicle availability, equipment, collection ETA and other information" />
    <span className="block pt-1 text-right text-xs text-muted-foreground">{message.length} / 250</span>
  </Field>;
  const form = <form className="space-y-3 rounded-lg border p-3" onSubmit={(event) => { event.preventDefault(); submit(); }}>
    <h3 className="text-sm font-semibold">Your Quote</h3>
    {errorContent}
    {!fleetPresentation && price}
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Service Type *"><NativeSelect className="w-full" value={service} onChange={(event) => setService(event.target.value)}>{['Standard', 'Same Day', 'Next Day', 'Express'].map(value => <NativeSelectOption key={value}>{value}</NativeSelectOption>)}</NativeSelect></Field>
      <Field label="ETA to Collection *"><NativeSelect className="w-full" value={eta} required onChange={(event) => setEta(event.target.value)}><NativeSelectOption value="">Select ETA</NativeSelectOption>{ETA_OPTIONS.map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}</NativeSelect></Field>
      <Field label="Quote Valid For *"><NativeSelect className="w-full" value={validity} onChange={(event) => setValidity(event.target.value)}>{VALIDITY_OPTIONS.map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}</NativeSelect></Field>
      {vehicleOptions.length > 0 && <Field label="Vehicle *"><NativeSelect className="w-full" id="marketplace-quote-vehicle" disabled={vehicleLoading} value={vehicleValue} onChange={(event) => onVehicleChange(event.target.value)}>
        <NativeSelectOption value="">{vehicleLoading ? 'Loading active fleet' : vehiclePlaceholder}</NativeSelectOption>
        {vehicleOptions.map((option) => <NativeSelectOption value={option.value} key={option.value}>{option.label}</NativeSelectOption>)}
      </NativeSelect></Field>}
    </div>
    {vehicleOptions.length === 0 && <div className="rounded-lg bg-muted/60 p-3 text-sm" role="note">
      <strong className="font-medium">Verified vehicle</strong>
      <p className="text-muted-foreground">Your assigned active vehicle is checked automatically when you submit. An unavailable or incompatible vehicle will prevent the quote.</p>
    </div>}
    {selectedVehicleImageSrc ? <img className="h-16 w-full object-contain" src={selectedVehicleImageSrc} alt="" aria-hidden="true" /> : null}
    {!fleetPresentation && notes}
    {fleetPresentation && <>{currency}{price}</>}
    <details className="rounded-lg border p-3" open={fleetPresentation ? true : undefined}><summary className="cursor-pointer text-sm font-medium">{fleetPresentation ? 'Extras' : 'Additional charges & currency'}</summary>
      <div className="space-y-3 pt-3">
        {!fleetPresentation && currency}
        {extras.map((extra) => <div key={extra.id} className="flex flex-wrap items-center gap-2">
          <NativeSelect aria-label="Additional charge type" value={extra.kind} onChange={(event) => onExtraKindChange(extra.id, event.target.value)}>{extraOptions.map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}</NativeSelect>
          <Input className="max-w-36" aria-label="Additional charge amount" type="number" min="0" step="0.01" value={extra.amount} onChange={(event) => onExtraAmountChange(extra.id, event.target.value)} />
          <Button size="sm" variant="ghost" aria-label="Remove extra" onClick={() => onRemoveExtra(extra.id)}>Remove</Button>
        </div>)}
        <div className="flex flex-wrap items-center justify-between gap-2"><Button size="sm" variant="secondary" onClick={onAddExtra}>Add Extra</Button><p className="text-sm">Additional charges: {currencySymbol}{extrasTotal.toFixed(2)}</p></div>
      </div>
    </details>
    {fleetPresentation && notes}
    <p className="text-2xl font-semibold" role="status">Total: {currencySymbol}{total.toFixed(2)}</p>
    {draftNotice && <p role="status" className="text-sm text-muted-foreground">{draftNotice}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="commercial" disabled={working || !(total > 0) || !eta}>{working ? 'Submitting...' : 'Submit Quote'}</Button>
      <Button variant="secondary" disabled={!draftKey || working} onClick={saveDraft}>Save Draft</Button>
      <Button variant="secondary" disabled={!draftKey || working} onClick={restoreDraft}>Restore Draft</Button>
      <Button variant="ghost" disabled={working} onClick={onClose}>Cancel</Button>
    </div>
  </form>;
  return <Sheet open onOpenChange={(open) => { if (!open && !working) onClose(); }}>
    <SheetContent aria-labelledby={undefined} aria-label={readOnlyContent ? 'View marketplace load details' : 'Submit marketplace quote'} closeLabel="Close quote panel" style={{ maxWidth: 'min(100vw, 42rem)' }} className="w-full gap-0 overflow-x-hidden overflow-y-auto p-0">
      <SheetHeader className="border-b p-5">
        <div className="flex flex-wrap items-center gap-2 pr-8"><StatusBadge tone={readOnlyContent ? 'accent' : 'primary'}>{readOnlyContent ? 'Load Details' : 'Open'}</StatusBadge>{load.service && <StatusBadge tone="info">{load.service}</StatusBadge>}</div>
        <SheetTitle className="pt-2 text-lg">{load.from} → {load.to}</SheetTitle>
        <SheetDescription><span className="font-mono">{target.reference ?? target.id}</span> · {load.customer}{load.memberCode ? ` (${load.memberCode})` : ''}{load.distanceMiles != null ? ` · ${load.distanceMiles} mi` : ''} · {load.pickupDate || 'Date TBC'}</SheetDescription>
      </SheetHeader>
      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as CarrierQuoteTab)} className="gap-0">
        <TabsList variant="line" aria-label="Quote details sections" className="grid w-full grid-cols-4 rounded-none border-b px-3 sm:px-5">
          {CARRIER_QUOTE_TABS.map((tab) => <TabsTrigger key={tab} value={tab} className="min-w-0 cursor-pointer px-1 text-xs sm:text-sm">{tab}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="Quote" className="space-y-5 p-5">
          <CarrierQuoteInformation tab="Quote" load={load} />
          {readOnlyContent ? <section className="space-y-2 rounded-lg border p-3" aria-label="Existing quotation">{readOnlyContent}</section> : form}
        </TabsContent>
        {CARRIER_QUOTE_TABS.filter((tab) => tab !== 'Quote').map((tab) => <TabsContent key={tab} value={tab} className="space-y-5 p-5">
          <CarrierQuoteInformation tab={tab} load={load} />
          <Button variant="secondary" onClick={() => setActiveTab('Quote')}>Return to Quote</Button>
        </TabsContent>)}
      </Tabs>
    </SheetContent>
  </Sheet>;
}

const ETA_OPTIONS = [['ASAP', 'ASAP'], ['ONTIME', 'On Time'], ['15', '15 Minutes'], ['30', '30 Minutes'], ['45', '45 Minutes'], ['60', '1 Hour'], ['90', '1 Hour 30 Minutes'], ['120', '2 Hours']] as const;
const VALIDITY_OPTIONS = [['1', '1 Hour'], ['4', '4 Hours'], ['12', '12 Hours'], ['24', '24 Hours'], ['48', '48 Hours']] as const;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block min-w-0 text-sm"><span className="block pb-1 text-muted-foreground">{label}</span>{children}</label>;
}
