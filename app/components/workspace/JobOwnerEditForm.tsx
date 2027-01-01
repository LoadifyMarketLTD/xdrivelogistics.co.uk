'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabaseClient';
import PostcodeAddressField from './PostcodeAddressField';
import Panel from './hercules/original/components/panel';
import EmptyState from './hercules/original/components/workspace-empty-state';
import { Alert } from './hercules/original/components/ui/alert';
import { Button } from './hercules/original/components/ui/button';
import { Input } from './hercules/original/components/ui/input';
import { Textarea } from './hercules/original/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from './hercules/original/components/ui/native-select';
import './hercules/original/hercules-source-scoped.css';

import { POST_LOAD_VEHICLES as VEHICLES, POST_LOAD_CARGO as CARGO } from '../../../lib/postLoadCatalog';
const QUARTER_HOUR_SLOTS = Array.from({ length: 96 }, (_, index) => `${String(Math.floor(index / 4)).padStart(2, '0')}:${String((index % 4) * 15).padStart(2, '0')}`);
const normalizePostcode = (value: string) => {
  const compact = value.toUpperCase().replace(/\s+/g, '').trim();
  return compact.length > 3 ? `${compact.slice(0, -3)} ${compact.slice(-3)}` : compact;
};
const isFullUkPostcode = (value: string) => /^(GIR 0AA|(?:[A-Z]{1,2}\d[A-Z\d]?|[A-Z]{1,2}\d{1,2}) \d[A-Z]{2})$/i.test(normalizePostcode(value));
const numberOrNull = (value: string) => {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};
const dateTime = (date: string, time: string) => date && time ? `${date}T${time}:00` : null;
const asInput = (value: number | null | undefined) => value == null ? '' : String(value);

export type OwnerEditCapabilities = {
  canEdit: boolean;
  canDelete: boolean;
  editReason: string | null;
  deleteReason: string | null;
  bidCount: number;
};

type AdditionalStop = {
  id: string;
  type: 'collection' | 'delivery';
  date: string;
  time: string;
  postcode: string;
  address: string;
  contact: string;
  phone: string;
  company: string;
  email: string;
  contactNotes: string;
  instructions: string;
  locked?: boolean;
};

type Snapshot = {
  pickupTown?: string; deliveryTown?: string;
  id: string;
  reference: string;
  status: string;
  publish: boolean;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  pickupDate: string;
  pickupTime: string;
  pickupAddress: string;
  pickupPostcode: string;
  collectionContact: string;
  collectionPhone: string;
  collectionCompany: string; collectionEmail: string; collectionContactNotes: string;
  deliveryDate: string;
  deliveryTime: string;
  deliveryAddress: string;
  deliveryPostcode: string;
  deliveryContact: string;
  deliveryPhone: string;
  deliveryCompany: string; deliveryEmail: string; deliveryContactNotes: string;
  additionalStops: AdditionalStop[];
  vehicle: string;
  cargo: string;
  weight: number | null;
  pallets: number | null;
  length: number | null;
  width: number | null;
  height: number | null;
  cargoValue: number | null;
  customerReference: string;
  purchaseOrder: string;
  bookingReference: string;
  customerPrice: number | null;
  targetCarrierCost: number | null;
  tailLift: boolean;
  forklift: boolean;
  handball: boolean;
  adr: boolean;
  temperatureControlled: boolean;
  fragile: boolean;
  publicQuoteNotes: string;
  executionInstructions: string;
  capabilities: OwnerEditCapabilities;
};

type FormState = {
  clientName: string; clientEmail: string; clientPhone: string;
  pickupDate: string; pickupTime: string; pickupAddress: string; pickupTown: string; pickupPostcode: string; collectionContact: string; collectionPhone: string; collectionCompany: string; collectionEmail: string; collectionContactNotes: string;
  deliveryDate: string; deliveryTime: string; deliveryAddress: string; deliveryTown: string; deliveryPostcode: string; deliveryContact: string; deliveryPhone: string; deliveryCompany: string; deliveryEmail: string; deliveryContactNotes: string;
  vehicle: string; cargo: string; weight: string; pallets: string; length: string; width: string; height: string; cargoValue: string;
  customerReference: string; purchaseOrder: string; bookingReference: string; customerPrice: string; targetCarrierCost: string;
  tailLift: boolean; forklift: boolean; handball: boolean; adr: boolean; temperatureControlled: boolean; fragile: boolean;
  publicQuoteNotes: string; executionInstructions: string;
};

const EMPTY_FORM: FormState = {
  clientName: '', clientEmail: '', clientPhone: '',
  pickupDate: '', pickupTime: '', pickupAddress: '', pickupTown: '', pickupPostcode: '', collectionContact: '', collectionPhone: '', collectionCompany: '', collectionEmail: '', collectionContactNotes: '',
  deliveryDate: '', deliveryTime: '', deliveryAddress: '', deliveryTown: '', deliveryPostcode: '', deliveryContact: '', deliveryPhone: '', deliveryCompany: '', deliveryEmail: '', deliveryContactNotes: '',
  vehicle: 'LWB Van', cargo: 'Pallets', weight: '', pallets: '', length: '', width: '', height: '', cargoValue: '',
  customerReference: '', purchaseOrder: '', bookingReference: '', customerPrice: '', targetCarrierCost: '',
  tailLift: false, forklift: false, handball: false, adr: false, temperatureControlled: false, fragile: false,
  publicQuoteNotes: '', executionInstructions: '',
};

function StopFields({
  title, date, time, postcode, address, contact, phone, company, email, contactNotes, onCompany, onEmail, onContactNotes, onDate, onTime, onPostcode, onAddress, onTown, town, onContact, onPhone, showErrors,
}: {
  title: string; date: string; time: string; postcode: string; address: string; contact: string; phone: string; company: string; email: string; contactNotes: string;
  onCompany: (value:string)=>void; onEmail: (value:string)=>void; onContactNotes: (value:string)=>void;
  onDate: (value: string) => void; onTime: (value: string) => void; onPostcode: (value: string) => void; onAddress: (value: string) => void; onTown?: (value: string) => void; town?: string; onContact: (value: string) => void; onPhone: (value: string) => void; showErrors: boolean;
}) {
  const postcodeError = showErrors && (!postcode.trim() ? 'Required' : !isFullUkPostcode(postcode) ? 'Enter a full UK postcode' : '');
  const addressError = showErrors && !address.trim() ? 'Required' : '';
  return <div className="grid gap-3">
    <strong className="text-sm font-semibold">{title}</strong>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1.5 text-sm font-medium">Date *<Input aria-invalid={showErrors&&!date} type="date" value={date} onChange={(event) => onDate(event.target.value)} />{showErrors && !date ? <span className="text-xs font-medium text-destructive">Required</span> : null}</label>
      <label className="grid min-w-0 gap-1.5 text-sm font-medium">Time *<NativeSelect className="w-full" aria-invalid={showErrors&&!time} value={time} onChange={(event) => onTime(event.target.value)}><NativeSelectOption value="">Select time</NativeSelectOption>{QUARTER_HOUR_SLOTS.map((slot) => <NativeSelectOption key={slot} value={slot}>{slot}</NativeSelectOption>)}</NativeSelect>{showErrors && !time ? <span className="text-xs font-medium text-destructive">Required</span> : null}</label>
    </div>
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">Postcode *<Input aria-invalid={Boolean(postcodeError)} value={postcode} onChange={(event) => onPostcode(event.target.value.toUpperCase())} />{postcodeError ? <span className="text-xs font-medium text-destructive">{postcodeError}</span> : null}</label>
    <PostcodeAddressField postcode={postcode} address={address} onAddress={onAddress} onTown={onTown} onPostcodeResolved={onPostcode} error={addressError || undefined} />
    {onTown ? <div className="text-xs text-muted-foreground">Public town: {town || "Select an address or enter the town below"}</div> : null}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1.5 text-sm font-medium">Contact company<Input value={company ?? ''} maxLength={200} onChange={(event) => onCompany(event.target.value)} /></label>
      <label className="grid min-w-0 gap-1.5 text-sm font-medium">Contact email<Input type="email" maxLength={254} value={email ?? ''} onChange={(event) => onEmail(event.target.value)} /></label>
      <label className="grid min-w-0 gap-1.5 text-sm font-medium">Contact notes<Textarea maxLength={2000} value={contactNotes ?? ''} onChange={(event) => onContactNotes(event.target.value)} /></label>
      <label className="grid min-w-0 gap-1.5 text-sm font-medium">Contact<Input value={contact} onChange={(event) => onContact(event.target.value)} /></label>
      <label className="grid min-w-0 gap-1.5 text-sm font-medium">Phone<Input value={phone} onChange={(event) => onPhone(event.target.value)} /></label>
    </div>
  </div>;
}

export default function JobOwnerEditForm({ jobId, mode = 'customer' }: { jobId: string; mode?: 'customer' | 'broker' | 'admin' }) {
  const router = useRouter();
  const jobDetailsHref = (updated = false) => mode === 'broker'
    ? `/broker/jobs?job=${encodeURIComponent(jobId)}${updated ? '&updated=1' : ''}`
    : mode === 'admin'
      ? `/admin/jobs/${encodeURIComponent(jobId)}${updated ? '?updated=1' : ''}`
      : `/customer/jobs/${encodeURIComponent(jobId)}${updated ? '?updated=1' : ''}`;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [additionalStops, setAdditionalStops] = useState<AdditionalStop[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true); setError('');
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error('Your session has expired. Sign in again.');
        const response = await fetch(`/api/workspace/jobs/${encodeURIComponent(jobId)}/owner`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        const payload = await response.json().catch(() => ({})) as { job?: Snapshot; error?: string };
        if (!response.ok || !payload.job) throw new Error(payload.error || 'The load could not be opened for editing.');
        if (cancelled) return;
        const job = payload.job;
        setSnapshot(job);
        setAdditionalStops(job.additionalStops ?? []);
        setForm({
          clientName: job.clientName ?? '', clientEmail: job.clientEmail ?? '', clientPhone: job.clientPhone ?? '',
          pickupDate: job.pickupDate ?? '', pickupTime: job.pickupTime ?? '', pickupAddress: job.pickupAddress ?? '', pickupTown: job.pickupTown ?? '', pickupPostcode: job.pickupPostcode ?? '', collectionContact: job.collectionContact ?? '', collectionPhone: job.collectionPhone ?? '', collectionCompany: job.collectionCompany ?? '', collectionEmail: job.collectionEmail ?? '', collectionContactNotes: job.collectionContactNotes ?? '',
          deliveryDate: job.deliveryDate ?? '', deliveryTime: job.deliveryTime ?? '', deliveryAddress: job.deliveryAddress ?? '', deliveryTown: job.deliveryTown ?? '', deliveryPostcode: job.deliveryPostcode ?? '', deliveryContact: job.deliveryContact ?? '', deliveryPhone: job.deliveryPhone ?? '', deliveryCompany: job.deliveryCompany ?? '', deliveryEmail: job.deliveryEmail ?? '', deliveryContactNotes: job.deliveryContactNotes ?? '',
          vehicle: job.vehicle || 'LWB Van', cargo: job.cargo || 'Pallets', weight: asInput(job.weight), pallets: asInput(job.pallets), length: asInput(job.length), width: asInput(job.width), height: asInput(job.height), cargoValue: asInput(job.cargoValue),
          customerReference: job.customerReference ?? '', purchaseOrder: job.purchaseOrder ?? '', bookingReference: job.bookingReference ?? '', customerPrice: asInput(job.customerPrice), targetCarrierCost: asInput(job.targetCarrierCost),
          tailLift: Boolean(job.tailLift), forklift: Boolean(job.forklift), handball: Boolean(job.handball), adr: Boolean(job.adr), temperatureControlled: Boolean(job.temperatureControlled), fragile: Boolean(job.fragile),
          publicQuoteNotes: job.publicQuoteNotes ?? '', executionInstructions: job.executionInstructions ?? '',
        });
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'The load could not be opened for editing.');
      } finally { if (!cancelled) setLoading(false); }
    };
    void load();
    return () => { cancelled = true; };
  }, [jobId]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }));
  const addStop = () => setAdditionalStops((current) => current.length >= 8 ? current : [...current, { id: crypto.randomUUID(), type: 'delivery', date: '', time: '', postcode: '', address: '', contact: '', phone: '', company: '', email: '', contactNotes: '', instructions: '', locked: false }]);
  const updateStop = (id: string, patch: Partial<AdditionalStop>) => setAdditionalStops((current) => current.map((stop) => stop.id === id ? { ...stop, ...patch } : stop));
  const removeStop = (id: string) => setAdditionalStops((current) => current.some((stop) => stop.id === id && stop.locked) ? current : current.filter((stop) => stop.id !== id));
  const moveStop = (id: string, delta: -1 | 1) => setAdditionalStops((current) => {
    const index = current.findIndex((stop) => stop.id === id); const nextIndex = index + delta;
    if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
    if (current[index]?.locked || current[nextIndex]?.locked) return current;
    const next = [...current]; [next[index], next[nextIndex]] = [next[nextIndex], next[index]]; return next;
  });

  const invalid = () => {
    const mainInvalid = !form.pickupDate || !form.pickupTime || !isFullUkPostcode(form.pickupPostcode) || !form.pickupAddress.trim() || !form.pickupTown.trim() || !form.deliveryTown.trim() || !form.deliveryDate || !form.deliveryTime || !isFullUkPostcode(form.deliveryPostcode) || !form.deliveryAddress.trim();
    const stopsInvalid = additionalStops.some((stop) => !stop.date || !stop.time || !isFullUkPostcode(stop.postcode) || !stop.address.trim());
    const dimensionsInvalid = [form.length, form.width, form.height].some((value) => value.trim() && (numberOrNull(value) == null || Number(value) > 2000));
    return mainInvalid || stopsInvalid || dimensionsInvalid;
  };

  const save = async (publish: boolean) => {
    setShowErrors(true); setError('');
    if (invalid()) { setError('Load details are incomplete or invalid. Complete the fields highlighted in red.'); return; }
    setSaving(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch(`/api/workspace/jobs/${encodeURIComponent(jobId)}/owner`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publish,
          clientName: form.clientName || null, clientEmail: form.clientEmail || '', clientPhone: form.clientPhone || null,
          pickupDateTime: dateTime(form.pickupDate, form.pickupTime), pickupTimeSlot: form.pickupTime, pickupAddress: form.pickupAddress.trim(), pickupTown: form.pickupTown.trim(), pickupPostcode: normalizePostcode(form.pickupPostcode), collectionContact: form.collectionContact || null, collectionPhone: form.collectionPhone || null, collectionCompany: form.collectionCompany || null, collectionEmail: form.collectionEmail || null, collectionContactNotes: form.collectionContactNotes || null,
          deliveryDateTime: dateTime(form.deliveryDate, form.deliveryTime), deliveryTimeSlot: form.deliveryTime, deliveryAddress: form.deliveryAddress.trim(), deliveryTown: form.deliveryTown.trim(), deliveryPostcode: normalizePostcode(form.deliveryPostcode), deliveryContact: form.deliveryContact || null, deliveryPhone: form.deliveryPhone || null, deliveryCompany: form.deliveryCompany || null, deliveryEmail: form.deliveryEmail || null, deliveryContactNotes: form.deliveryContactNotes || null,
          additionalStops: additionalStops.map((stop) => ({ type: stop.type, address: stop.address.trim(), postcode: normalizePostcode(stop.postcode), contact: stop.contact || null, phone: stop.phone || null, company: stop.company || null, email: stop.email || null, contactNotes: stop.contactNotes || null, dateTime: dateTime(stop.date, stop.time), instructions: stop.instructions || null })),
          vehicleLabel: form.vehicle, cargoLabel: form.cargo, weightKg: numberOrNull(form.weight), pallets: numberOrNull(form.pallets), lengthCm: numberOrNull(form.length), widthCm: numberOrNull(form.width), heightCm: numberOrNull(form.height), cargoValueGbp: numberOrNull(form.cargoValue),
          customerReference: form.customerReference || null, purchaseOrder: form.purchaseOrder || null, bookingReference: form.bookingReference || null, customerPrice: numberOrNull(form.customerPrice), targetCarrierCost: numberOrNull(form.targetCarrierCost),
          tailLift: form.tailLift, forklift: form.forklift, handball: form.handball, adr: form.adr, temperatureControlled: form.temperatureControlled, fragile: form.fragile,
          publicQuoteNotes: form.publicQuoteNotes || null, executionInstructions: form.executionInstructions || null,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'The load could not be updated.');
      router.push(jobDetailsHref(true));
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The load could not be updated.');
    } finally { setSaving(false); }
  };

  if (loading) return <EmptyState compact title="Loading editable load…" />;
  if (error && !snapshot) return <Alert variant="destructive">{error}</Alert>;
  if (!snapshot) return <EmptyState title="Load unavailable" />;
  if (!snapshot.capabilities.canEdit) return <Alert>{snapshot.capabilities.editReason ?? 'This load is no longer editable.'}</Alert>;

  return <div className="hercules-original-surface grid gap-4">
    {error ? <Alert variant="destructive">{error}</Alert> : null}
    <Panel bodyClassName="p-4" title="Load identity" description="The XDrive reference and posting company ownership do not change when you edit this load.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><label className="grid min-w-0 gap-1.5 text-sm font-medium">XDrive reference<div className="flex min-h-9 items-center rounded-md border bg-muted px-3 py-1 text-sm">{snapshot.reference}</div></label><label className="grid min-w-0 gap-1.5 text-sm font-medium">Current status<div className="flex min-h-9 items-center rounded-md border bg-muted px-3 py-1 text-sm capitalize">{snapshot.status.replace(/_/g, ' ')}</div></label></div>
    </Panel>

    <Panel bodyClassName="p-4" title="Collection and delivery" description="Update the route whenever required. Existing lifecycle status, award/allocation and operational evidence remain preserved.">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid gap-3">
          <StopFields title="Collection" date={form.pickupDate} time={form.pickupTime} postcode={form.pickupPostcode} address={form.pickupAddress} contact={form.collectionContact} phone={form.collectionPhone} company={form.collectionCompany} email={form.collectionEmail} contactNotes={form.collectionContactNotes} onCompany={(v) => set('collectionCompany', v)} onEmail={(v) => set('collectionEmail', v)} onContactNotes={(v) => set('collectionContactNotes', v)} onDate={(v) => set('pickupDate', v)} onTime={(v) => set('pickupTime', v)} onPostcode={(v) => setForm(current => ({...current,pickupPostcode:v,pickupTown:''}))} onAddress={(v) => set('pickupAddress', v)} onTown={(v) => set('pickupTown', v)} onContact={(v) => set('collectionContact', v)} onPhone={(v) => set('collectionPhone', v)} showErrors={showErrors} town={form.pickupTown} />
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">Collection town *<Input required value={form.pickupTown} onChange={(e) => set('pickupTown', e.target.value)} placeholder="Select an address or enter town" /></label>
        </div>
        <div className="grid gap-3">
          <StopFields title="Delivery" date={form.deliveryDate} time={form.deliveryTime} postcode={form.deliveryPostcode} address={form.deliveryAddress} contact={form.deliveryContact} phone={form.deliveryPhone} company={form.deliveryCompany} email={form.deliveryEmail} contactNotes={form.deliveryContactNotes} onCompany={(v) => set('deliveryCompany', v)} onEmail={(v) => set('deliveryEmail', v)} onContactNotes={(v) => set('deliveryContactNotes', v)} onDate={(v) => set('deliveryDate', v)} onTime={(v) => set('deliveryTime', v)} onPostcode={(v) => setForm(current => ({...current,deliveryPostcode:v,deliveryTown:''}))} onAddress={(v) => set('deliveryAddress', v)} onTown={(v) => set('deliveryTown', v)} onContact={(v) => set('deliveryContact', v)} onPhone={(v) => set('deliveryPhone', v)} showErrors={showErrors} town={form.deliveryTown} />
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">Delivery town *<Input required value={form.deliveryTown} onChange={(e) => set('deliveryTown', e.target.value)} placeholder="Select an address or enter town" /></label>
        </div>      </div>
      <div className="mt-4 grid gap-3 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><strong className="text-sm font-semibold">Additional stops</strong><div className="text-xs text-muted-foreground">Corrections are allowed at any stage. A progressed stop can be corrected, but its executed position/type cannot be removed or reordered.</div></div><Button variant="secondary" disabled={saving || additionalStops.length >= 8} onClick={addStop}>{additionalStops.length >= 8 ? 'Maximum 8 stops' : 'Add stop'}</Button></div>
        {additionalStops.map((stop, index) => <div key={stop.id} className="grid gap-3 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm font-semibold">Stop {index + 2}{stop.locked ? ' · Executed position locked' : ''}</strong><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="secondary" disabled={index === 0 || saving || stop.locked || Boolean(additionalStops[index - 1]?.locked)} onClick={() => moveStop(stop.id, -1)}>Move up</Button><Button type="button" size="sm" variant="secondary" disabled={index === additionalStops.length - 1 || saving || stop.locked || Boolean(additionalStops[index + 1]?.locked)} onClick={() => moveStop(stop.id, 1)}>Move down</Button><Button type="button" size="sm" variant="secondary" disabled={saving || stop.locked} onClick={() => removeStop(stop.id)}>Remove</Button></div></div>
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">Stop type<NativeSelect className="w-full" value={stop.type} disabled={Boolean(stop.locked)} onChange={(event) => updateStop(stop.id, { type: event.target.value as 'collection' | 'delivery' })}><NativeSelectOption value="collection">Collection</NativeSelectOption><NativeSelectOption value="delivery">Delivery</NativeSelectOption></NativeSelect></label>
          <StopFields title={stop.type === 'collection' ? 'Collection stop' : 'Delivery stop'} date={stop.date} time={stop.time} postcode={stop.postcode} address={stop.address} contact={stop.contact} phone={stop.phone} company={stop.company} email={stop.email} contactNotes={stop.contactNotes} onCompany={(v) => updateStop(stop.id, {company: v})} onEmail={(v) => updateStop(stop.id, {email: v})} onContactNotes={(v) => updateStop(stop.id, {contactNotes: v})} onDate={(v) => updateStop(stop.id, { date: v })} onTime={(v) => updateStop(stop.id, { time: v })} onPostcode={(v) => updateStop(stop.id, { postcode: v })} onAddress={(v) => updateStop(stop.id, { address: v })} onContact={(v) => updateStop(stop.id, { contact: v })} onPhone={(v) => updateStop(stop.id, { phone: v })} showErrors={showErrors} />
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">Private stop instructions<Textarea value={stop.instructions} onChange={(event) => updateStop(stop.id, { instructions: event.target.value })} /></label>
        </div>)}
      </div>
    </Panel>

    <Panel bodyClassName="p-4" title="Cargo and vehicle" description="Update the transport requirement whenever the posting company needs to correct or amend the load.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Vehicle<NativeSelect className="w-full" value={form.vehicle} onChange={(event) => set('vehicle', event.target.value)}>{VEHICLES.map((value) => <NativeSelectOption key={value}>{value}</NativeSelectOption>)}</NativeSelect></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Cargo<NativeSelect className="w-full" value={form.cargo} onChange={(event) => set('cargo', event.target.value)}>{CARGO.map((value) => <NativeSelectOption key={value}>{value}</NativeSelectOption>)}</NativeSelect></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Weight (kg)<Input inputMode="decimal" value={form.weight} onChange={(event) => set('weight', event.target.value)} /></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Pallets<Input inputMode="numeric" value={form.pallets} onChange={(event) => set('pallets', event.target.value)} /></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Length (cm)<Input inputMode="decimal" value={form.length} onChange={(event) => set('length', event.target.value)} /></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Width (cm)<Input inputMode="decimal" value={form.width} onChange={(event) => set('width', event.target.value)} /></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Height (cm)<Input inputMode="decimal" value={form.height} onChange={(event) => set('height', event.target.value)} /></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Cargo value (£)<Input inputMode="decimal" value={form.cargoValue} onChange={(event) => set('cargoValue', event.target.value)} /></label>
      </div>
      <div className="mt-4 flex flex-wrap gap-3 text-sm">
        <label><input className="size-4 accent-primary" type="checkbox" checked={form.tailLift} onChange={(event) => set('tailLift', event.target.checked)} /> Tail lift required</label>
        <label><input className="size-4 accent-primary" type="checkbox" checked={form.forklift} onChange={(event) => set('forklift', event.target.checked)} /> Forklift available at collection</label>
        <label><input className="size-4 accent-primary" type="checkbox" checked={form.handball} onChange={(event) => set('handball', event.target.checked)} /> Handball required</label>
        <label><input className="size-4 accent-primary" type="checkbox" checked={form.adr} onChange={(event) => set('adr', event.target.checked)} /> ADR load</label>
        <label><input className="size-4 accent-primary" type="checkbox" checked={form.temperatureControlled} onChange={(event) => set('temperatureControlled', event.target.checked)} /> Temperature controlled</label>
        <label><input className="size-4 accent-primary" type="checkbox" checked={form.fragile} onChange={(event) => set('fragile', event.target.checked)} /> Fragile goods</label>
      </div>
    </Panel>

    <Panel bodyClassName="p-4" title="Commercial references" description="These remain owned by the posting company.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Customer reference<Input value={form.customerReference} onChange={(event) => set('customerReference', event.target.value)} /></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">PO number<Input value={form.purchaseOrder} onChange={(event) => set('purchaseOrder', event.target.value)} /></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Customer booking reference<Input value={form.bookingReference} onChange={(event) => set('bookingReference', event.target.value)} /></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Budget (£)<Input inputMode="decimal" value={form.customerPrice} onChange={(event) => set('customerPrice', event.target.value)} /></label>
      </div>
    </Panel>

    <Panel bodyClassName="p-4" title="Marketplace notes & execution instructions" description="Pre-award public notes remain separate from private execution instructions.">
      <div className="grid gap-3 lg:grid-cols-2">
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Public quote notes<Textarea value={form.publicQuoteNotes} onChange={(event) => set('publicQuoteNotes', event.target.value)} /></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Private execution instructions<Textarea value={form.executionInstructions} onChange={(event) => set('executionInstructions', event.target.value)} /></label>
      </div>
    </Panel>

    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" disabled={saving} onClick={() => router.push(jobDetailsHref())}>Cancel</Button>
      <Button disabled={saving} onClick={() => void save(snapshot.publish)}>{saving ? 'Saving…' : 'Save changes'}</Button>
      {!snapshot.publish ? <Button variant="commercial" disabled={saving} onClick={() => void save(true)}>{saving ? 'Publishing…' : 'Save & Publish'}</Button> : null}
    </div>
  </div>;
}
