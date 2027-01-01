'use client';

import { ChangeEvent, useMemo, useState } from 'react';
import { useAuth } from '../AuthContext';
import { resolveActiveCompanyId } from '../../../lib/activeCompany';
import { downloadXlsx, readXlsxSheetRows } from '../../../lib/spreadsheetExport';
import { supabase } from '../../../lib/supabaseClient';
import { FileSpreadsheet, CheckCircle2, AlertTriangle, ClipboardList } from 'lucide-react';
import PageContainer from './hercules/original/components/page-container';
import PageHeader from './hercules/original/components/page-header';
import Panel from './hercules/original/components/panel';
import KpiCard from './hercules/original/components/kpi-card';
import DataTable, { type Column } from './hercules/original/components/data-table';
import StatusBadge from './hercules/original/components/status-badge';
import { Button } from './hercules/original/components/ui/button';
import { Input } from './hercules/original/components/ui/input';
import { Alert } from './hercules/original/components/ui/alert';
import { formatNumber } from './hercules/original/lib/format';
import './hercules/original/hercules-source-scoped.css';

type ImportMode = 'customer' | 'broker' | 'admin';

type BookingRow = {
  rowNumber: number;
  idempotencyKey: string;
  pickupDate: string;
  pickupTime: string;
  pickupAddress: string;
  pickupPostcode: string;
  deliveryDate: string;
  deliveryTime: string;
  deliveryAddress: string;
  deliveryPostcode: string;
  vehicle: string;
  cargo: string;
  weightKg: number | null;
  pallets: number | null;
  customerName: string;
  customerReference: string;
  bookingReference: string;
  customerPrice: number | null;
  tailLift: boolean;
  forklift: boolean;
  handball: boolean;
  notes: string;
  errors: string[];
  status: 'ready' | 'created' | 'failed';
  result?: string;
};

const HEADERS = [
  'Pickup Date',
  'Pickup Time',
  'Pickup Address',
  'Pickup Postcode',
  'Delivery Date',
  'Delivery Time',
  'Delivery Address',
  'Delivery Postcode',
  'Vehicle',
  'Cargo',
  'Weight KG',
  'Pallets',
  'Customer Name',
  'Customer Reference',
  'Booking Reference',
  'Customer Price GBP',
  'Tail Lift',
  'Forklift',
  'Handball',
  'Notes',
] as const;

const REQUIRED = new Set([
  'Pickup Date',
  'Pickup Time',
  'Pickup Address',
  'Pickup Postcode',
  'Delivery Address',
  'Delivery Postcode',
  'Vehicle',
  'Cargo',
]);

const normalise = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
const postcode = (value: string) => {
  const compact = value.toUpperCase().replace(/\s+/g, '');
  return compact.length > 3 ? `${compact.slice(0, -3)} ${compact.slice(-3)}` : compact;
};
const isPostcode = (value: string) =>
  /^(GIR 0AA|(?:[A-Z]{1,2}\d[A-Z\d]?|[A-Z]{1,2}\d{1,2}) \d[A-Z]{2})$/i.test(postcode(value));

const bool = (value: string) => ['yes', 'y', 'true', '1', 'required'].includes(value.trim().toLowerCase());
const numeric = (value: string, integer = false) => {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(/,/g, ''));
  if (!Number.isFinite(parsed) || parsed < 0 || (integer && !Number.isInteger(parsed))) return Number.NaN;
  return parsed;
};
const isoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
const quarterHour = (value: string) => /^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/.test(value.trim());

const stableImportRowUuid = (digest: Uint8Array, rowNumber: number) => {
  const bytes = new Uint8Array(16);
  bytes.set(digest.slice(0, 16));
  new DataView(bytes.buffer).setUint32(12, rowNumber, false);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (entry) => entry.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const templateSheets = (mode: ImportMode) => [
  {
    name: 'Instructions',
    title: 'XDrive Bulk Booking Import',
    subtitle: 'Complete the Bookings sheet. Required date format: YYYY-MM-DD. Required time format: HH:MM in 15-minute slots.',
    columns: [
      { header: 'Rule', key: 'rule', width: 34 },
      { header: 'Requirement', key: 'requirement', width: 80 },
    ],
    rows: [
      { rule: 'Required fields', requirement: mode === 'broker'
        ? 'Pickup Date, Pickup Time, Pickup Address, Pickup Postcode, Delivery Address, Delivery Postcode, Vehicle, Cargo and Customer Name.'
        : 'Pickup Date, Pickup Time, Pickup Address, Pickup Postcode, Delivery Address, Delivery Postcode, Vehicle and Cargo.' },
      { rule: 'Dates', requirement: 'Use YYYY-MM-DD, for example 2026-10-05.' },
      { rule: 'Times', requirement: 'Use 15-minute slots such as 09:00, 09:15, 09:30 or 09:45.' },
      { rule: 'Postcodes', requirement: 'Use full UK postcodes.' },
      { rule: 'Handling flags', requirement: 'Use Yes or No for Tail Lift, Forklift and Handball.' },
      { rule: 'Safety', requirement: 'The file is validated before creation. XDrive uses the same server-side compliance, legal, Stripe, risk and audit controls as manual Post Load.' },
    ],
  },
  {
    name: 'Bookings',
    title: 'Bulk Booking Import Template',
    subtitle: 'Enter one booking per row below the headers. Do not rename header columns.',
    columns: HEADERS.map((header) => ({
      header,
      key: normalise(header).replace(/ /g, '_'),
      width: header.includes('Address') ? 34 : header.includes('Reference') ? 22 : 18,
    })),
    rows: [],
  },
];

export default function BulkBookingImport({ mode }: { mode: ImportMode }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<BookingRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState('');
  const [running, setRunning] = useState(false);
  const [publish, setPublish] = useState(false);
  const [summary, setSummary] = useState('');

  const invalid = useMemo(() => rows.filter((row) => row.errors.length > 0), [rows]);
  const ready = useMemo(() => rows.filter((row) => row.errors.length === 0 && row.status === 'ready'), [rows]);
  const created = useMemo(() => rows.filter((row) => row.status === 'created'), [rows]);

  const downloadTemplate = () =>
    downloadXlsx('xdrive-bulk-booking-import-template.xlsx', templateSheets(mode));

  const parseFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setParseError('');
    setSummary('');
    setRows([]);
    setFileName(file.name);

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setParseError('Use the XDrive .xlsx template. CSV and legacy .xls files are not accepted for bulk booking import.');
      return;
    }

    try {
      const fileBytes = await file.arrayBuffer();
      const fileDigest = new Uint8Array(await crypto.subtle.digest('SHA-256', fileBytes));
      const workbookRows = await readXlsxSheetRows(fileBytes, 'Bookings');
      const headerValues = workbookRows[3] ?? [];
      const headerMap = new Map<string, number>();
      headerValues.forEach((header, index) => {
        if (header.trim()) headerMap.set(normalise(header), index);
      });

      const missing = HEADERS.filter((header) => REQUIRED.has(header) && !headerMap.has(normalise(header)));
      if (missing.length) throw new Error(`Required columns are missing: ${missing.join(', ')}.`);

      const value = (rowNumber: number, header: typeof HEADERS[number]) => {
        const column = headerMap.get(normalise(header));
        return column == null ? '' : workbookRows[rowNumber - 1]?.[column]?.trim() ?? '';
      };

      const parsedRows: BookingRow[] = [];
      for (let rowNumber = 5; rowNumber <= workbookRows.length; rowNumber += 1) {
        const rawValues = HEADERS.map((header) => value(rowNumber, header));
        if (rawValues.every((entry) => !entry)) continue;

        const pickupDate = value(rowNumber, 'Pickup Date');
        const pickupTime = value(rowNumber, 'Pickup Time');
        const pickupAddress = value(rowNumber, 'Pickup Address');
        const pickupPostcode = value(rowNumber, 'Pickup Postcode');
        const deliveryDate = value(rowNumber, 'Delivery Date');
        const deliveryTime = value(rowNumber, 'Delivery Time');
        const deliveryAddress = value(rowNumber, 'Delivery Address');
        const deliveryPostcode = value(rowNumber, 'Delivery Postcode');
        const vehicle = value(rowNumber, 'Vehicle');
        const cargo = value(rowNumber, 'Cargo');
        const customerName = value(rowNumber, 'Customer Name');
        const weightKg = numeric(value(rowNumber, 'Weight KG'));
        const pallets = numeric(value(rowNumber, 'Pallets'), true);
        const customerPrice = numeric(value(rowNumber, 'Customer Price GBP'));

        const errors: string[] = [];
        if (!isoDate(pickupDate)) errors.push('Pickup Date must use YYYY-MM-DD');
        if (!quarterHour(pickupTime)) errors.push('Pickup Time must use a 15-minute HH:MM slot');
        if (!pickupAddress) errors.push('Pickup Address is required');
        if (!isPostcode(pickupPostcode)) errors.push('Pickup Postcode must be a full UK postcode');
        if (deliveryDate && !isoDate(deliveryDate)) errors.push('Delivery Date must use YYYY-MM-DD');
        if (deliveryDate && !deliveryTime) errors.push('Delivery Time is required when Delivery Date is supplied');
        if (deliveryTime && !deliveryDate) errors.push('Delivery Date is required when Delivery Time is supplied');
        if (deliveryTime && !quarterHour(deliveryTime)) errors.push('Delivery Time must use a 15-minute HH:MM slot');
        if (!deliveryAddress) errors.push('Delivery Address is required');
        if (!isPostcode(deliveryPostcode)) errors.push('Delivery Postcode must be a full UK postcode');
        if (!vehicle) errors.push('Vehicle is required');
        if (!cargo) errors.push('Cargo is required');
        if (mode === 'broker' && !customerName) errors.push('Customer Name is required for Broker bulk import');
        if (Number.isNaN(weightKg)) errors.push('Weight KG must be a positive number');
        if (Number.isNaN(pallets)) errors.push('Pallets must be a whole positive number');
        if (Number.isNaN(customerPrice)) errors.push('Customer Price GBP must be a positive number');

        const pickup = new Date(`${pickupDate}T${pickupTime || '00:00'}:00`);
        if (isoDate(pickupDate) && quarterHour(pickupTime) && pickup.getTime() <= Date.now()) {
          errors.push('Pickup must be in the future');
        }
        if (deliveryDate && deliveryTime) {
          const delivery = new Date(`${deliveryDate}T${deliveryTime}:00`);
          if (delivery.getTime() < pickup.getTime()) errors.push('Delivery cannot be before collection');
        }

        parsedRows.push({
          rowNumber,
          idempotencyKey: stableImportRowUuid(fileDigest, rowNumber),
          pickupDate,
          pickupTime,
          pickupAddress,
          pickupPostcode: postcode(pickupPostcode),
          deliveryDate,
          deliveryTime,
          deliveryAddress,
          deliveryPostcode: postcode(deliveryPostcode),
          vehicle,
          cargo,
          weightKg: Number.isNaN(weightKg) ? null : weightKg,
          pallets: Number.isNaN(pallets) ? null : pallets,
          customerName,
          customerReference: value(rowNumber, 'Customer Reference'),
          bookingReference: value(rowNumber, 'Booking Reference'),
          customerPrice: Number.isNaN(customerPrice) ? null : customerPrice,
          tailLift: bool(value(rowNumber, 'Tail Lift')),
          forklift: bool(value(rowNumber, 'Forklift')),
          handball: bool(value(rowNumber, 'Handball')),
          notes: value(rowNumber, 'Notes'),
          errors,
          status: 'ready',
        });
      }

      if (!parsedRows.length) throw new Error('No booking rows were found below the Bookings headers.');
      setRows(parsedRows);
    } catch (error) {
      setParseError(error instanceof Error ? error.message : 'The workbook could not be read.');
    }
  };

  const importRows = async () => {
    if (!user?.id || ready.length === 0 || invalid.length > 0) return;
    setRunning(true);
    setSummary('');
    try {
      const companyId = await resolveActiveCompanyId({ userId: user.id, fallbackCompanyId: user.companyId ?? null });
      if (!companyId) throw new Error('This account is not linked to a company.');
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) throw new Error('Your session has expired. Please sign in again.');

      let successful = 0;
      for (const row of rows) {
        if (row.errors.length || row.status !== 'ready') continue;
        const body = {
          idempotencyKey: row.idempotencyKey,
          companyId,
          mode,
          publish,
          directInviteCompanyId: null,
          clientName: mode === 'customer' ? null : row.customerName || null,
          clientEmail: '',
          clientPhone: null,
          pickupDateTime: `${row.pickupDate}T${row.pickupTime}:00`,
          pickupTimeSlot: row.pickupTime,
          pickupAddress: row.pickupAddress,
          pickupPostcode: row.pickupPostcode,
          collectionContact: null,
          collectionPhone: null,
          deliveryDateTime: row.deliveryDate && row.deliveryTime ? `${row.deliveryDate}T${row.deliveryTime}:00` : null,
          deliveryTimeSlot: row.deliveryTime,
          deliveryAddress: row.deliveryAddress,
          deliveryPostcode: row.deliveryPostcode,
          deliveryContact: null,
          deliveryPhone: null,
          additionalStops: [],
          vehicleLabel: row.vehicle,
          cargoLabel: row.cargo,
          weightKg: row.weightKg,
          pallets: row.pallets,
          itemCount: null,
          palletType: null,
          palletStackable: null,
          lengthCm: null,
          widthCm: null,
          heightCm: null,
          cargoValueGbp: null,
          customerReference: row.customerReference || null,
          purchaseOrder: null,
          bookingReference: row.bookingReference || null,
          customerPrice: row.customerPrice,
          targetCarrierCost: null,
          tailLift: row.tailLift,
          forklift: row.forklift,
          handball: row.handball,
          deliveryTailLift: false,
          deliveryForklift: false,
          deliveryHandball: false,
          adr: false,
          temperatureControlled: false,
          fragile: false,
          documentChecklist: [],
          collectionAccessRestrictions: [],
          deliveryAccessRestrictions: [],
          specialRequirementsList: [],
          isFixedPrice: false,
          publicQuoteNotes: null,
          executionInstructions: row.notes || null,
        };

        const response = await fetch('/api/jobs/create', {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const payload = await response.json().catch(() => null) as {
          job?: { id: string };
          error?: string;
          reason?: string;
          resolution?: string;
          referenceId?: string;
        } | null;

        if (!response.ok || !payload?.job?.id) {
          const message = [
            payload?.error || 'The booking could not be created.',
            payload?.reason ? `Cause: ${payload.reason}` : '',
            payload?.resolution ? `Resolution: ${payload.resolution}` : '',
            payload?.referenceId ? `Reference: ${payload.referenceId}` : '',
          ].filter(Boolean).join(' ');
          setRows((current) => current.map((item) =>
            item.rowNumber === row.rowNumber ? { ...item, status: 'failed', result: message } : item
          ));
          setSummary(`${successful} booking(s) created. Import stopped at Excel row ${row.rowNumber} so the failure can be resolved safely before continuing.`);
          return;
        }

        successful += 1;
        setRows((current) => current.map((item) =>
          item.rowNumber === row.rowNumber
            ? { ...item, status: 'created', result: `XDL-${payload.job!.id.slice(0, 8).toUpperCase()}` }
            : item
        ));
      }
      setSummary(`${successful} booking(s) ${publish ? 'published' : 'saved as drafts'} successfully.`);
    } catch (error) {
      setSummary(error instanceof Error ? error.message : 'Bulk import could not be completed.');
    } finally {
      setRunning(false);
    }
  };

  const columns:Column<BookingRow>[]=[
    {key:'row',header:'Excel row',cell:r=>r.rowNumber,sortValue:r=>r.rowNumber},
    {key:'route',header:'Route',cell:r=><strong>{r.pickupPostcode} to {r.deliveryPostcode}</strong>},
    {key:'pickup',header:'Pickup',cell:r=>r.pickupDate+' '+r.pickupTime},
    {key:'vehicle',header:'Vehicle / cargo',cell:r=>r.vehicle+' · '+r.cargo},
    {key:'ref',header:'Reference',cell:r=>r.bookingReference||r.customerReference||'Not supplied'},
    {key:'validation',header:'Validation',cell:r=>r.errors.length?<span className="text-destructive text-xs">{r.errors.join('; ')}</span>:<StatusBadge tone={r.status==='failed'?'danger':'success'}>{r.status==='created'?'created':r.status==='failed'?'failed':'ready'}</StatusBadge>},
    {key:'result',header:'Result',cell:r=>r.result||'Not supplied'}
  ];
  return <div className="hercules-original-surface"><PageContainer>
    <PageHeader eyebrow="Reports & Data / spreadsheet import" title="Bulk Booking Import" description="Create transport bookings from the controlled XDrive Excel template. Every booking passes through the same server-side membership, legal, risk, Stripe, compliance, idempotency and audit controls as manual Post Load." actions={<Button variant="secondary" onClick={()=>void downloadTemplate()}>Download XLSX Template</Button>}/>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <KpiCard label="Rows loaded" value={formatNumber(rows.length)} icon={FileSpreadsheet} tone="info"/>
      <KpiCard label="Ready" value={formatNumber(ready.length)} icon={CheckCircle2} tone="success"/>
      <KpiCard label="Needs correction" value={formatNumber(invalid.length)} icon={AlertTriangle} tone={invalid.length?'warning':'neutral'}/>
      <KpiCard label="Created" value={formatNumber(created.length)} icon={ClipboardList} tone="success"/>
    </div>
    {parseError&&<Alert variant="destructive">{parseError}</Alert>}{summary&&<Alert role="status">{summary}</Alert>}
    <Panel title="1. Prepare and validate workbook" description="Download the controlled template, complete one booking per row, then upload the .xlsx file for validation. Nothing is created during validation." bodyClassName="p-4">
      <label className="grid gap-2 text-sm">Choose XLSX<Input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={event=>void parseFile(event)}/></label><p className="text-sm text-muted-foreground">{fileName||'No workbook selected'}</p>
    </Panel>
    <Panel title="2. Review validated rows" description="XDrive blocks the import until every row is valid. Error details refer to the original Excel row number.">
      <DataTable rows={rows} columns={columns} rowKey={r=>String(r.rowNumber)} emptyTitle="No workbook validated yet" emptyDescription="Download the XDrive template and upload the completed .xlsx file."/>
    </Panel>
    <Panel title="3. Create bookings" description="Draft is the safer default. Publishing uses the same marketplace readiness controls as manual Post Load." bodyClassName="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm font-medium"><input className="size-4 accent-primary" type="checkbox" checked={publish} onChange={event=>setPublish(event.target.checked)} disabled={running||created.length>0}/> Publish valid bookings to the Exchange immediately</label>
        <Button variant={publish?'commercial':'default'} disabled={running||rows.length===0||invalid.length>0||ready.length===0} onClick={()=>void importRows()}>{running?'Importing...':publish?'Publish '+ready.length+' Booking(s)':'Save '+ready.length+' Draft Booking(s)'}</Button>
      </div>
      {invalid.length>0&&<p role="status" className="text-sm text-xd-danger">Correct all {invalid.length} invalid row(s) in Excel and upload the workbook again before import.</p>}
    </Panel>
  </PageContainer></div>;
}