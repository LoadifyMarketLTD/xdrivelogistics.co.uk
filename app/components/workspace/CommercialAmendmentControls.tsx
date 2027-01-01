'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import Panel from './hercules/original/components/panel';
import StatusBadge from './hercules/original/components/status-badge';
import {Button} from './hercules/original/components/ui/button';
import {Input} from './hercules/original/components/ui/input';
import {Textarea} from './hercules/original/components/ui/textarea';
import {Switch} from './hercules/original/components/ui/switch';
import {AlertBanner, EmptyState} from './WorkspaceUI';

type RoutePoint = {
  address: string | null;
  postcode: string | null;
  dateTime: string | null;
  slot: string | null;
  contactName: string | null;
  contactPhone: string | null;
  notes?: string | null;
};

type AmendmentRow = {
  id: string;
  version_number: number;
  proposed_by_company_id: string;
  counterparty_company_id: string;
  reason: string;
  change_summary: Record<string, unknown> | null;
  effective_agreed_amount: number | string;
  currency: string;
  status: string;
  proposed_at: string | null;
  decided_at: string | null;
};
type Props = {
  jobId: string;
  mode: 'customer' | 'broker' | 'carrier';
  viewerCompanyId: string | null;
  ownerCompanyId: string;
  carrierCompanyId: string | null;
  currentAmount: number | null;
  currency: string;
  paymentTerms: string | null;
  pickup: RoutePoint;
  delivery: RoutePoint;
};

const localDateTime = (value: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    date.getFullYear(), '-', pad(date.getMonth() + 1), '-', pad(date.getDate()),
    'T', pad(date.getHours()), ':', pad(date.getMinutes()),
  ].join('');
};

const isoFromLocal = (value: string) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
};

const numberValue = (value: unknown) => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const displayMoney = (value: unknown, currency = 'GBP') => {
  const amount = numberValue(value);
  return amount == null ? 'Amount unchanged' : new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency,
  }).format(amount);
};

const humanTime = (value: string | null) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Pending';

const CHANGE_LABELS: Record<string, string> = {
  'pickup.address': 'Collection address',
  'pickup.postcode': 'Collection postcode',
  'pickup.dateTime': 'Collection date / time',
  'pickup.contactName': 'Collection contact',
  'pickup.contactPhone': 'Collection phone',
  'pickup.notes': 'Collection notes',
  'delivery.address': 'Delivery address',
  'delivery.postcode': 'Delivery postcode',
  'delivery.dateTime': 'Delivery date / time',
  'delivery.contactName': 'Delivery contact',
  'delivery.contactPhone': 'Delivery phone',
  'delivery.notes': 'Delivery notes',
  'cargo.weightKg': 'Weight',
  'cargo.pallets': 'Pallets',
  'cargo.type': 'Cargo type',
  'references.customerReference': 'Customer reference',
  'references.purchaseOrder': 'Purchase order',
  'references.bookingReference': 'Booking reference',
};

const printable = (value: unknown) => {
  if (value == null || value === '') return 'Not supplied';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

const amendmentChangeLines = (row: AmendmentRow) => {
  const summary = row.change_summary ?? {};
  const lines: Array<{ label: string; from: string; to: string }> = [];
  const jobChanges = summary.jobChanges;
  if (jobChanges && typeof jobChanges === 'object' && !Array.isArray(jobChanges)) {
    for (const [section, rawFields] of Object.entries(jobChanges as Record<string, unknown>)) {
      if (!rawFields || typeof rawFields !== 'object' || Array.isArray(rawFields)) continue;
      for (const [field, rawChange] of Object.entries(rawFields as Record<string, unknown>)) {
        if (!rawChange || typeof rawChange !== 'object' || Array.isArray(rawChange)) continue;
        const change = rawChange as Record<string, unknown>;
        lines.push({
          label: CHANGE_LABELS[section + '.' + field] ?? (section + ' ' + field).replace(/([A-Z])/g, ' $1'),
          from: printable(change.from),
          to: printable(change.to),
        });
      }
    }
  }
  for (const [key, label] of [['paymentTerms', 'Payment terms']] as const) {
    const raw = summary[key];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const change = raw as Record<string, unknown>;
    lines.push({ label, from: printable(change.from), to: printable(change.to) });
  }
  return lines;
};

const priceAdjustment = (row: AmendmentRow) => {
  const raw = row.change_summary?.agreedAmount;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const change = raw as Record<string, unknown>;
  const from = numberValue(change.from);
  const to = numberValue(change.to);
  if (from == null || to == null) return null;
  return { from, to, delta: to - from };
};

const signedMoney = (value: number, currency: string) =>
  (value >= 0 ? '+' : '-') + displayMoney(Math.abs(value), currency);
export default function CommercialAmendmentControls(props: Props) {
  const [rows, setRows] = useState<AmendmentRow[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');
  const [verbalAgreementConfirmed, setVerbalAgreementConfirmed] = useState(false);
  const [verbalAgreementNote, setVerbalAgreementNote] = useState('');
  const [agreedAmount, setAgreedAmount] = useState(
    props.currentAmount == null ? '' : String(props.currentAmount),
  );
  const [pickupAddress, setPickupAddress] = useState(props.pickup.address ?? '');
  const [pickupPostcode, setPickupPostcode] = useState(props.pickup.postcode ?? '');
  const [pickupDateTime, setPickupDateTime] = useState(localDateTime(props.pickup.dateTime));
  const [pickupContactName, setPickupContactName] = useState(props.pickup.contactName ?? '');
  const [pickupContactPhone, setPickupContactPhone] = useState(props.pickup.contactPhone ?? '');
  const [pickupNotes, setPickupNotes] = useState(props.pickup.notes ?? '');
  const [deliveryAddress, setDeliveryAddress] = useState(props.delivery.address ?? '');
  const [deliveryPostcode, setDeliveryPostcode] = useState(props.delivery.postcode ?? '');
  const [deliveryDateTime, setDeliveryDateTime] = useState(localDateTime(props.delivery.dateTime));
  const [deliveryContactName, setDeliveryContactName] = useState(props.delivery.contactName ?? '');
  const [deliveryContactPhone, setDeliveryContactPhone] = useState(props.delivery.contactPhone ?? '');
  const [deliveryNotes, setDeliveryNotes] = useState(props.delivery.notes ?? '');
  const canPropose = (props.mode === 'customer' || props.mode === 'broker')
    && props.viewerCompanyId === props.ownerCompanyId
    && Boolean(props.carrierCompanyId);

  const pendingForViewer = useMemo(
    () => rows.filter((row) =>
      row.status === 'proposed'
      && row.counterparty_company_id === props.viewerCompanyId,
    ),
    [rows, props.viewerCompanyId],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch(
        `/api/workspace/jobs/${encodeURIComponent(props.jobId)}/amendments`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' },
      );
      const payload = await response.json().catch(() => ({})) as { amendments?: AmendmentRow[]; error?: string };
      if (!response.ok) throw new Error(payload.error || 'Amendments could not be loaded.');
      setRows(payload.amendments ?? []);
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'Amendments could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [props.jobId]);

  useEffect(() => { void load(); }, [load]);

  const buildJobPatch = () => {
    const pickup: Record<string, unknown> = {};
    const delivery: Record<string, unknown> = {};
    if (pickupAddress.trim() !== (props.pickup.address ?? '').trim()) pickup.address = pickupAddress.trim();
    if (pickupPostcode.trim().toUpperCase() !== (props.pickup.postcode ?? '').trim().toUpperCase()) {
      pickup.postcode = pickupPostcode.trim().toUpperCase();
    }
    if (pickupDateTime !== localDateTime(props.pickup.dateTime)) pickup.dateTime = isoFromLocal(pickupDateTime);
    if (pickupContactName.trim() !== (props.pickup.contactName ?? '').trim()) pickup.contactName = pickupContactName.trim();
    if (pickupContactPhone.trim() !== (props.pickup.contactPhone ?? '').trim()) pickup.contactPhone = pickupContactPhone.trim();
    if (pickupNotes.trim() !== (props.pickup.notes ?? '').trim()) pickup.notes = pickupNotes.trim();
    if (deliveryAddress.trim() !== (props.delivery.address ?? '').trim()) delivery.address = deliveryAddress.trim();
    if (deliveryPostcode.trim().toUpperCase() !== (props.delivery.postcode ?? '').trim().toUpperCase()) {
      delivery.postcode = deliveryPostcode.trim().toUpperCase();
    }
    if (deliveryDateTime !== localDateTime(props.delivery.dateTime)) delivery.dateTime = isoFromLocal(deliveryDateTime);
    if (deliveryContactName.trim() !== (props.delivery.contactName ?? '').trim()) delivery.contactName = deliveryContactName.trim();
    if (deliveryContactPhone.trim() !== (props.delivery.contactPhone ?? '').trim()) delivery.contactPhone = deliveryContactPhone.trim();
    if (deliveryNotes.trim() !== (props.delivery.notes ?? '').trim()) delivery.notes = deliveryNotes.trim();

    const patch: Record<string, unknown> = {};
    if (Object.keys(pickup).length) patch.pickup = pickup;
    if (Object.keys(delivery).length) patch.delivery = delivery;
    return patch;
  };

  const submitProposal = async () => {
    setError('');
    setMessage('');
    if (reason.trim().length < 3) {
      setError('Enter the reason for the job change.');
      return;
    }
    const nextAmount = agreedAmount.trim() ? Number(agreedAmount) : props.currentAmount;
    if (nextAmount == null || !Number.isFinite(nextAmount) || nextAmount <= 0) {
      setError('Enter a valid agreed carrier amount.');
      return;
    }

    const jobPatch = buildJobPatch();
    const amountChanged = props.currentAmount == null || Math.abs(nextAmount - props.currentAmount) > 0.009;
    if (!amountChanged && !Object.keys(jobPatch).length) {
      setError('Change the route, schedule or agreed carrier amount before sending an amendment.');
      return;
    }

    setBusyId('proposal');
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const body: Record<string, unknown> = {
        actingCompanyId: props.viewerCompanyId,
        reason: reason.trim(),
        verbalAgreementConfirmed,
        verbalAgreementNote: verbalAgreementConfirmed ? verbalAgreementNote.trim() || undefined : undefined,
      };
      if (amountChanged) body.agreedAmount = nextAmount;
      if (Object.keys(jobPatch).length) body.jobPatch = jobPatch;
      const response = await fetch(
        `/api/workspace/jobs/${encodeURIComponent(props.jobId)}/amendments`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'The amendment could not be proposed.');
      setMessage('Job change sent. It is pending carrier / assigned-driver acceptance.');
      setOpen(false);
      setReason('');
      setVerbalAgreementConfirmed(false);
      setVerbalAgreementNote('');
      await load();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'The amendment could not be proposed.');
    } finally {
      setBusyId(null);
    }
  };

  const decide = async (amendmentId: string, action: 'accept' | 'reject') => {
    setError('');
    setMessage('');
    setBusyId(amendmentId);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch(
        `/api/workspace/jobs/${encodeURIComponent(props.jobId)}/amendments/${encodeURIComponent(amendmentId)}/decision`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        },
      );
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'The amendment decision could not be recorded.');
      setMessage(action === 'accept' ? 'Job change accepted. Contract version updated.' : 'Job change rejected. Original contract remains active.');
      await load();
      if (action === 'accept') window.location.reload();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'The amendment decision could not be recorded.');
    } finally {
      setBusyId(null);
    }
  };

  const verbalSummary = (row: AmendmentRow) => {
    const value = row.change_summary?.verbalAgreement;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const entry = value as Record<string, unknown>;
    return entry.confirmed === true
      ? String(entry.note ?? '').trim() || 'Poster recorded verbal agreement before sending this amendment.'
      : null;
  };

  return <Panel bodyClassName="space-y-4 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <strong>Job changes / amendments</strong>
        <div className="mt-1 text-xs text-muted-foreground">
          Accepted booking terms remain versioned. A proposed change is not active until the counterparty accepts it.
        </div>
      </div>
      {canPropose ? (
        <Button variant="commercial" onClick={() => setOpen((value) => !value)}>
          {open ? 'Close amendment' : 'Amend Job'}
        </Button>
      ) : null}
    </div>

    {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
    {message ? <AlertBanner tone="success">{message}</AlertBanner> : null}

    {pendingForViewer.map((row) => (
      <Panel key={row.id} bodyClassName="space-y-3 p-3">
        <div className="flex flex-wrap justify-between gap-2">
          <strong>Job Change Request · v{row.version_number}</strong>
          <StatusBadge tone="warning">PENDING ACCEPTANCE</StatusBadge>
        </div>
        <div className="text-sm"><strong>Reason:</strong> {row.reason}</div>
        <div className="text-sm"><strong>Proposed carrier total:</strong> {displayMoney(row.effective_agreed_amount, row.currency)}</div>
        {priceAdjustment(row) ? (
          <div className="text-sm">
            <strong>Price adjustment:</strong> {signedMoney(priceAdjustment(row)!.delta, row.currency)}
            {' '}({displayMoney(priceAdjustment(row)!.from, row.currency)} → {displayMoney(priceAdjustment(row)!.to, row.currency)})
          </div>
        ) : null}
        {amendmentChangeLines(row).length ? (
          <div className="grid gap-2 border-t pt-2">
            {amendmentChangeLines(row).map((change, index) => (
              <div key={row.id + '-change-' + index} className="text-xs text-muted-foreground">
                <strong>{change.label}:</strong> {change.from} → {change.to}
              </div>
            ))}
          </div>
        ) : null}
        {verbalSummary(row) ? (
          <div className="text-xs text-muted-foreground">
            <strong>Verbal agreement recorded by poster:</strong> {verbalSummary(row)}
            <div>App acceptance is still required before this change becomes active.</div>
          </div>
        ) : null}
        <div className="text-xs text-muted-foreground">Proposed {humanTime(row.proposed_at)}</div>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busyId === row.id}
            onClick={() => void decide(row.id, 'accept')}
          >
            {busyId === row.id ? 'Recording…' : 'Accept Changes'}
          </Button>
          <Button variant="danger"
            disabled={busyId === row.id}
            onClick={() => void decide(row.id, 'reject')}
          >
            Reject Changes
          </Button>
        </div>
      </Panel>
    ))}

    {open && canPropose ? (
      <Panel bodyClassName="space-y-4 p-4">
        <strong>Propose a change to the accepted booking</strong>
        <label className="grid gap-2 text-sm font-medium">
          Reason for change *
          <Textarea

            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Example: consignee changed the delivery address by phone."
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium">
            Collection address
            <Input value={pickupAddress} onChange={(event) => setPickupAddress(event.target.value)} />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Collection postcode
            <Input value={pickupPostcode} onChange={(event) => setPickupPostcode(event.target.value.toUpperCase())} />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Collection date / time
            <Input type="datetime-local" value={pickupDateTime} onChange={(event) => setPickupDateTime(event.target.value)} />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Collection contact
            <Input value={pickupContactName} onChange={(event) => setPickupContactName(event.target.value)} />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Collection phone
            <Input value={pickupContactPhone} onChange={(event) => setPickupContactPhone(event.target.value)} />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Delivery address
            <Input value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Delivery postcode
            <Input value={deliveryPostcode} onChange={(event) => setDeliveryPostcode(event.target.value.toUpperCase())} />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Delivery date / time
            <Input type="datetime-local" value={deliveryDateTime} onChange={(event) => setDeliveryDateTime(event.target.value)} />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Delivery contact
            <Input value={deliveryContactName} onChange={(event) => setDeliveryContactName(event.target.value)} />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Delivery phone
            <Input value={deliveryContactPhone} onChange={(event) => setDeliveryContactPhone(event.target.value)} />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium">Collection notes<Textarea value={pickupNotes} onChange={(event) => setPickupNotes(event.target.value)} /></label>
          <label className="grid gap-2 text-sm font-medium">Delivery notes<Textarea value={deliveryNotes} onChange={(event) => setDeliveryNotes(event.target.value)} /></label>
        </div>
        <label className="grid gap-2 text-sm font-medium">
          New agreed carrier total ({props.currency})
          <Input

            inputMode="decimal"
            value={agreedAmount}
            onChange={(event) => setAgreedAmount(event.target.value)}
          />
        </label>

        <label className="flex items-start gap-2 text-sm font-medium">
          <Switch aria-label="Carrier verbally agreed" checked={verbalAgreementConfirmed} onCheckedChange={setVerbalAgreementConfirmed}/>
          Carrier / assigned driver verbally agreed to these proposed changes.
        </label>

        {verbalAgreementConfirmed ? (
          <label className="grid gap-2 text-sm font-medium">
            Verbal agreement note
            <Textarea

              value={verbalAgreementNote}
              onChange={(event) => setVerbalAgreementNote(event.target.value)}
              placeholder="Optional: who you spoke to and what was agreed."
            />
          </label>
        ) : null}
        <div className="text-xs text-muted-foreground">
          The verbal-agreement tick records the poster's declaration only. The change becomes active only after the carrier or assigned driver accepts it in XDrive.
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={busyId === 'proposal'} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button disabled={busyId === 'proposal'} onClick={() => void submitProposal()}>
            {busyId === 'proposal' ? 'Sending…' : 'Send for Acceptance'}
          </Button>
        </div>
      </Panel>
    ) : null}

    {loading ? <EmptyState compact title="Loading amendment history…" /> : null}
    {!loading && rows.length === 0 ? <EmptyState compact title="No job amendments recorded" /> : null}
    {!loading && rows.length > 0 ? (
      <div className="space-y-2">
        <strong className="text-sm">Change history</strong>
        {rows.map((row) => (
          <Panel key={'history-' + row.id} bodyClassName="space-y-2 p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span><strong>v{row.version_number}</strong> · {row.status.replace(/_/g, ' ')}</span>
              <span>{row.reason}</span>
              <span>{displayMoney(row.effective_agreed_amount, row.currency)}</span>
              <span>{humanTime(row.decided_at ?? row.proposed_at)}</span>
            </div>
            {priceAdjustment(row) ? (
              <div className="text-xs text-muted-foreground">
                <strong>Price:</strong> {displayMoney(priceAdjustment(row)!.from, row.currency)}
                {' '}→ {displayMoney(priceAdjustment(row)!.to, row.currency)}
                {' '}({signedMoney(priceAdjustment(row)!.delta, row.currency)})
              </div>
            ) : null}
            {amendmentChangeLines(row).map((change, index) => (
              <div key={row.id + '-history-change-' + index} className="text-xs text-muted-foreground">
                <strong>{change.label}:</strong> {change.from} → {change.to}
              </div>
            ))}
            {verbalSummary(row) ? (
              <div className="text-xs text-muted-foreground">
                <strong>Verbal agreement declaration:</strong> {verbalSummary(row)}
              </div>
            ) : null}
          </Panel>
        ))}
      </div>
    ) : null}
  </Panel>;
}
