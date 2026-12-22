'use client';
// Driver and vehicle record on the original Hercules sheet and line-tab composition
// (src/components/job-sheet.tsx), showing recorded XDrive data only.
import './original/hercules-source-scoped.css';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { classifyWorkspaceJobStage, isCompanyExecutionJob, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';
import { canonicalPodEvidence } from '../../../../lib/pod/canonicalPodEvidence';
import { fleetDocumentHref } from '../companyFleetDocumentScope';
import { driverLabel, vehicleLabel } from '../companyFleetRegister';
import { companyJobReference } from '../companyOperationalOverview';
import type { WorkspaceDataState, WorkspaceDatasetKey, WorkspaceDocument, WorkspaceJob, WorkspaceVehicle } from '../useCompanyWorkspaceData';
import { fleetRegister, fleetRoute, fleetTone, fleetTruth, isExpiredDocument, type FleetReadiness, type FleetSelection } from './fleet-register-model';
import DataTable, { type Column } from './original/components/data-table';
import StatusBadge from './original/components/status-badge';
import { Button, buttonVariants } from './original/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './original/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './original/components/ui/tabs';

export const DRIVER_SECTIONS = ['Overview', 'Identity & Contacts', 'Employment & RTW', 'Licences & Qualifications', 'Documents', 'Vehicles', 'Availability & Shifts', 'Bookings & POD', 'Performance & Incidents', 'Compliance & Expiry', 'Audit History'] as const;
export const VEHICLE_SECTIONS = ['Overview', 'Specifications', 'Documents', 'Compliance'] as const;
const recorded = (value: unknown) => value == null || value === '' ? 'Not recorded' : String(value);

function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className="grid grid-cols-2 gap-3">{items.map(([label, value]) => <div key={label} className="min-w-0 rounded-lg border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words pt-1 text-sm font-medium">{value}</dd></div>)}</dl>;
}
const Note = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

export default function HerculesFleetDossier({ data, selection, onSelect, onClose, readiness, driverWorkspace = false }: {
  data: WorkspaceDataState; selection: FleetSelection | null; onSelect: (selection: FleetSelection) => void; onClose: () => void;
  readiness?: FleetReadiness[]; driverWorkspace?: boolean;
}) {
  return <Sheet open={selection !== null} onOpenChange={open => { if (!open) onClose(); }}>
    <SheetContent closeLabel="Close fleet record" style={{ maxWidth: 'min(100vw, 48rem)' }} className="w-full gap-0 overflow-x-hidden overflow-y-auto p-0">
      {selection ? <Record key={selection.kind + selection.id} data={data} selection={selection} onSelect={onSelect} readiness={readiness} driverWorkspace={driverWorkspace} /> : null}
    </SheetContent>
  </Sheet>;
}

function Record({ data, selection, onSelect, readiness, driverWorkspace }: {
  data: WorkspaceDataState; selection: FleetSelection; onSelect: (selection: FleetSelection) => void; readiness?: FleetReadiness[]; driverWorkspace: boolean;
}) {
  const [section, setSection] = useState('Overview');
  const truth = (...keys: WorkspaceDatasetKey[]) => fleetTruth(data, keys);
  const link = (href: string, label: string) => <Link className={buttonVariants({ variant: 'outline', size: 'sm' })} href={fleetRoute(href, driverWorkspace)} prefetch={false}>{label}</Link>;
  const register = fleetRegister(data, readiness);
  const jobsFor = (match: (job: WorkspaceJob) => boolean) => data.jobs.filter(job => Boolean(data.companyId) && isCompanyExecutionJob(job, data.companyId) && match(job));

  const documentColumns: Column<WorkspaceDocument>[] = [
    { key: 'document', header: 'Document', cell: document => recorded(document.doc_type) },
    { key: 'status', header: 'Status', cell: document => { const label = isExpiredDocument(document) ? 'Expired' : recorded(document.status); return <StatusBadge tone={label === 'approved' ? 'success' : label === 'pending' ? 'warning' : fleetTone(label)}>{label}</StatusBadge>; } },
    { key: 'expiry', header: 'Expiry', sortValue: document => document.expiry_date ?? null, cell: document => recorded(document.expiry_date) },
  ];
  const documents = (rows: WorkspaceDocument[]) => <div className="space-y-3">
    {truth(selection.kind === 'driver' ? 'driverDocuments' : 'vehicleDocuments')
      ? <div className="rounded-lg border"><DataTable rows={rows} columns={documentColumns} rowKey={document => document.id} emptyTitle="No matching document records" emptyDescription="Uploaded evidence appears here." /></div>
      : <p role="status" className="text-sm">Document records unavailable or incomplete.</p>}
    {link(fleetDocumentHref(selection.kind, selection.id), 'Manage documents for this record')}
  </div>;
  const bookingColumns: Column<WorkspaceJob>[] = [
    { key: 'reference', header: 'Reference', cell: job => <span className="font-mono text-xs font-medium">{companyJobReference(job)}</span> },
    { key: 'route', header: 'Route', cell: job => [job.pickup_location || job.pickup_postcode, job.delivery_location || job.delivery_postcode].filter(Boolean).join(' → ') || 'Not recorded' },
    { key: 'status', header: 'Status', cell: job => <StatusBadge tone="neutral">{workspaceJobOperationalLabel(job)}</StatusBadge> },
    { key: 'pod', header: 'POD', cell: job => canonicalPodEvidence(job).state },
    { key: 'open', header: '', align: 'right', cell: job => link('/admin/diary?job=' + encodeURIComponent(job.id), 'View booking') },
  ];
  const bookings = (rows: WorkspaceJob[]) => truth('jobs')
    ? <div className="rounded-lg border"><DataTable rows={rows} columns={bookingColumns} rowKey={job => job.id} emptyTitle="No assigned bookings" emptyDescription="Allocated work appears here." /></div>
    : <p role="status" className="text-sm">Booking records unavailable or incomplete.</p>;

  const frame = (title: string, description: string, badges: string[], sections: readonly string[], render: (section: string) => ReactNode) => <>
    <SheetHeader className="border-b p-5">
      <div className="flex flex-wrap items-center gap-2 pr-8">{badges.map(badge => <StatusBadge key={badge} tone={fleetTone(badge)}>{badge}</StatusBadge>)}</div>
      <SheetTitle className="pt-2 text-lg">{title}</SheetTitle>
      <SheetDescription>{description}</SheetDescription>
    </SheetHeader>
    <Tabs value={section} onValueChange={setSection} className="gap-0">
      <TabsList variant="line" aria-label="Record sections" style={{ height: 'auto' }} className="flex w-full flex-wrap justify-start rounded-none border-b px-3 py-2">
        {sections.map(item => <TabsTrigger key={item} value={item} className="h-8 flex-none cursor-pointer px-2 text-sm">{item}</TabsTrigger>)}
      </TabsList>
      <TabsContent value={section} className="space-y-5 p-5">{render(section)}</TabsContent>
    </Tabs>
  </>;

  if (selection.kind === 'driver') {
    const driver = data.drivers.find(row => row.id === selection.id);
    const row = register.drivers.find(item => item.id === selection.id);
    if (!driver || !row) return <Missing />;
    const own = data.driverDocuments.filter(document => document.driver_id === driver.id);
    const vehicles = data.vehicles.filter(vehicle => vehicle.assigned_driver_id === driver.id);
    const jobs = jobsFor(job => job.assigned_driver_id === driver.id);
    const jobCount = (stage?: string) => truth('jobs') ? jobs.filter(job => !stage || classifyWorkspaceJobStage(job) === stage).length : 'Unavailable';
    const vehicleColumns: Column<WorkspaceVehicle>[] = [
      { key: 'vehicle', header: 'Vehicle', cell: vehicle => <span className="font-medium">{vehicleLabel(vehicle)}</span> },
      { key: 'type', header: 'Type', cell: vehicle => recorded(vehicle.type) },
      { key: 'open', header: '', align: 'right', cell: vehicle => <Button size="sm" variant="outline" onClick={() => onSelect({ kind: 'vehicle', id: vehicle.id })}>View vehicle</Button> },
    ];
    return frame(driverLabel(driver), `Driver ID: ${driver.id} · Assigned vehicle: ${row.registration}`, [...new Set([row.status, row.compliance])], DRIVER_SECTIONS, name => {
      switch (name) {
        case 'Overview': return <>
          <Facts items={[
            ['Vehicle', `${row.registration} · ${row.vehicle}`], ['Availability', row.status], ['Bookings', jobCount()],
            ['Documents requiring action', truth('driverDocuments') ? own.filter(document => document.status !== 'approved' || isExpiredDocument(document)).length : 'Unavailable'],
            ['Licence', row.licence], ['CPC', row.cpc], ['Identity', row.identity], ['Compliance', row.compliance],
          ]} />
          <div className="space-y-2 rounded-lg border p-4">
            <p className="text-sm font-medium">Assignment eligibility: {row.ready?.operationally_ready ? 'Ready according to fleet readiness service' : 'Review required / not verified'}</p>
            {row.ready?.blockers.length ? <ul className="space-y-1 text-sm text-xd-danger">{row.ready.blockers.map(blocker => <li key={blocker}>{blocker}</li>)}</ul> : null}
            <Note>Compliance is never inferred from a filename or an uploaded document.</Note>
            <Button size="sm" variant="outline" onClick={() => setSection('Documents')}>Review document checklist</Button>
          </div>
        </>;
        case 'Identity & Contacts': return <>
          <Facts items={[['Full name', driverLabel(driver)], ['Phone', driver.phone ? <a href={`tel:${driver.phone.replace(/\s+/g, '')}`}>{driver.phone}</a> : 'Not recorded'], ['Email', recorded(driver.email)], ['Account status', recorded(driver.status)]]} />
          <Note>Date of birth, address, emergency contact and nationality are not supplied by this register.</Note>
          {link('/admin/drivers?manage=1&edit=' + encodeURIComponent(driver.id), 'Manage driver record')}
        </>;
        case 'Employment & RTW': return <>
          {documents(own.filter(document => /right.to.work|rtw|employment/i.test(document.doc_type ?? '')))}
          <Note>Employment terms, start date and right-to-work check details are not supplied by this register.</Note>
        </>;
        case 'Licences & Qualifications': return <>
          <Facts items={[['Driving licence', row.licence], ['Driver CPC', row.cpc]]} />
          {documents(own.filter(document => /licen[cs]e|qualification|cpc|training|dqc|tachograph/i.test(document.doc_type ?? '')))}
          <Note>Licence number, categories, DVLA check date and endorsements must be reviewed in the supporting evidence.</Note>
        </>;
        case 'Documents': return documents(own);
        case 'Vehicles': return truth('vehicles')
          ? <div className="rounded-lg border"><DataTable rows={vehicles} columns={vehicleColumns} rowKey={vehicle => vehicle.id} emptyTitle="No assigned vehicles" emptyDescription="Assign a vehicle from the vehicle register." /></div>
          : <p role="status" className="text-sm">Vehicle records unavailable.</p>;
        case 'Availability & Shifts': return <>
          <Facts items={[['Availability', recorded(driver.availability_status)], ['Future position', recorded(driver.future_position)], ['From', recorded(driver.future_position_date)], ['Until', recorded(driver.future_position_until)], ['Notes', recorded(driver.future_availability_notes)]]} />
          {link('/admin/fleet/future-availability', 'Manage future availability')}
          <Note>Shift history is not provided by this register.</Note>
        </>;
        case 'Bookings & POD': return bookings(jobs);
        case 'Performance & Incidents': return <>
          <Facts items={[['Completed bookings', jobCount('completed')], ['In progress', jobCount('in_progress')]]} />
          {link('/admin/incidents', 'Open incident register')}
          <Note>No on-time performance score is inferred without actual completion timestamps.</Note>
        </>;
        case 'Compliance & Expiry': return <>{documents(own.filter(document => document.expiry_date))}{link('/admin/fleet/compliance', 'Open compliance register')}</>;
        default: return <><Note>Individual audit events are not supplied by this register. Open the authoritative event log.</Note>{link('/admin/event-log', 'Event log')}</>;
      }
    });
  }

  const vehicle = data.vehicles.find(row => row.id === selection.id);
  const row = register.vehicles.find(item => item.id === selection.id);
  if (!vehicle || !row) return <Missing />;
  const own = data.vehicleDocuments.filter(document => document.vehicle_id === vehicle.id);
  const assigned = data.drivers.find(driver => driver.id === vehicle.assigned_driver_id);
  const manage = link('/admin/vehicles?edit=' + encodeURIComponent(vehicle.id), 'Manage vehicle record');
  return frame(vehicleLabel(vehicle), [row.type, row.make].filter(Boolean).join(' · '), [...new Set([row.status, row.compliance])], VEHICLE_SECTIONS, name => {
    switch (name) {
      case 'Overview': return <>
        <Facts items={[['Driver', assigned ? driverLabel(assigned) : truth('drivers') ? 'Unassigned' : 'Driver records unavailable'], ['Availability', row.status], ['Evidence', truth('vehicleDocuments') ? `${own.length} records` : 'Unavailable'], ['Compliance', row.compliance]]} />
        <div className="flex flex-wrap gap-2">{assigned ? <Button size="sm" variant="outline" onClick={() => onSelect({ kind: 'driver', id: assigned.id })}>View driver profile</Button> : null}{manage}</div>
        {bookings(jobsFor(job => job.vehicle_id === vehicle.id))}
      </>;
      case 'Specifications': return <>
        <Facts items={[['Registration', vehicleLabel(vehicle)], ['Type', recorded(vehicle.type)], ['Make', recorded(vehicle.make)], ['Model', recorded(vehicle.model)], ['Year', recorded(vehicle.manufacture_year)], ['Payload (kg)', recorded(vehicle.payload_kg)], ['Pallet capacity', recorded(vehicle.pallets_capacity)], ['Body type', recorded(vehicle.body_type)], ['Tail lift', vehicle.has_tail_lift == null ? 'Not recorded' : vehicle.has_tail_lift ? 'Yes' : 'No']]} />
        {manage}
      </>;
      case 'Documents': return documents(own);
      default: return <>
        <Note>Compliance requires verified evidence.</Note>
        {documents(own.filter(document => document.expiry_date))}
        <div className="flex flex-wrap gap-2">{link('/admin/fleet/compliance', 'Compliance register')}{link('/admin/fleet/maintenance', 'Maintenance register')}{link('/admin/event-log', 'Audit history')}</div>
      </>;
    }
  });
}

function Missing() {
  return <SheetHeader className="p-5"><SheetTitle>Selected record unavailable</SheetTitle><SheetDescription>Refresh the fleet register and open the record again.</SheetDescription></SheetHeader>;
}
