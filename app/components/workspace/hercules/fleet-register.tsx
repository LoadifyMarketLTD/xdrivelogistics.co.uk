'use client';
// Transferred from Hercules src/routes/_app/fleet.tsx and shared by My Fleet and Drivers.
import './original/hercules-source-scoped.css';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { CalendarClock, ShieldAlert, ShieldCheck, Truck, UserCheck, Users } from 'lucide-react';
import { getAccessToken } from '../../../admin/_lib/getAccessToken';
import type { WorkspaceDataState } from '../useCompanyWorkspaceData';
import HerculesFleetDossier from './fleet-dossier';
import { driverInTab, EMPTY_FLEET_FILTERS, fleetRegister, fleetRoute, fleetTone, fleetTruth, matchesDriver, matchesVehicle, type FleetDriverRow, type FleetFilters, type FleetReadiness, type FleetSelection, type FleetTab, type FleetVehicleRow } from './fleet-register-model';
import DataTable, { type Column } from './original/components/data-table';
import KpiCard from './original/components/kpi-card';
import PageContainer from './original/components/page-container';
import PageHeader from './original/components/page-header';
import Panel from './original/components/panel';
import StatusBadge from './original/components/status-badge';
import TableToolbar from './original/components/table-toolbar';
import { Avatar, AvatarFallback } from './original/components/ui/avatar';
import { Button, buttonVariants } from './original/components/ui/button';
import { NativeSelect, NativeSelectOption } from './original/components/ui/native-select';
import { formatNumber } from './original/lib/format';

/** Readiness stays undefined, never "ready", until the fleet readiness service answers for this company. */
export function useFleetReadiness(data: WorkspaceDataState, enabled: boolean) {
  const [result, setResult] = useState<{ companyId: string; rows: FleetReadiness[] } | null>(null);
  const { companyId, drivers, driverDocuments, vehicleDocuments } = data;
  useEffect(() => {
    let cancelled = false;
    setResult(null);
    if (!companyId || !enabled) return;
    void (async () => {
      try {
        const { accessToken } = await getAccessToken();
        if (!accessToken) return;
        const response = await fetch('/api/admin/fleet/readiness?companyId=' + encodeURIComponent(companyId), { headers: { Authorization: 'Bearer ' + accessToken }, cache: 'no-store', signal: AbortSignal.timeout(12_000) });
        if (!response.ok) return;
        const payload = await response.json();
        if (!cancelled && Array.isArray(payload.rows)) setResult({ companyId, rows: payload.rows });
      } catch { /* Unknown readiness remains unknown. */ }
    })();
    return () => { cancelled = true; };
  }, [companyId, drivers, driverDocuments, vehicleDocuments, enabled]);
  return result && result.companyId === companyId ? result.rows : undefined;
}

const DRIVER_STATUSES = ['Available', 'On Job', 'Off Duty', 'Inactive', 'Not published', 'Not verified'];
const VEHICLE_STATUSES = ['Available', 'In Use', 'Not published', 'Not verified'];
const DRIVER_COMPLIANCE = ['Compliant', 'Expiring Soon', 'Not Compliant', 'Not verified'];
const VEHICLE_COMPLIANCE = ['Expired evidence', 'Expiring Soon', 'Not verified'];
const LICENCES = ['category b', 'category c1', 'category c'];

export default function HerculesFleetRegister({ data, standalone = false, onLive, onManageDrivers, onAddDriver, driverWorkspace = false, routeTabs }: {
  data: WorkspaceDataState; /** Drivers page: no vehicle tab, adds expiring and archived views. */ standalone?: boolean;
  onLive?: () => void; onManageDrivers?: () => void; onAddDriver?: () => void; driverWorkspace?: boolean; routeTabs?: ReactNode;
}) {
  const [tab, setTab] = useState<FleetTab>('all');
  const [filters, setFilters] = useState<FleetFilters>(EMPTY_FLEET_FILTERS);
  const [page, setPage] = useState(0);
  const [selection, setSelection] = useState<FleetSelection | null>(null);
  const readiness = useFleetReadiness(data, !driverWorkspace);
  const { drivers, vehicles } = fleetRegister(data, readiness);
  const vehicleMode = tab === 'vehicles';
  const known = { drivers: fleetTruth(data, ['drivers']), jobs: fleetTruth(data, ['drivers', 'jobs']), vehicles: fleetTruth(data, ['vehicles']), documents: fleetTruth(data, ['drivers', 'driverDocuments']) };
  const tabKnown = (id: FleetTab) => id === 'vehicles' ? known.vehicles : id === 'all' || id === 'archived' ? known.drivers : id === 'expiring' ? known.documents : known.jobs;
  const count = (id: FleetTab) => id === 'vehicles' ? vehicles.length : drivers.filter(driver => driverInTab(driver, id)).length;
  const metric = (ok: boolean, value: number) => ok ? formatNumber(value) : null;
  const update = (patch: Partial<FleetFilters>) => { setFilters(current => ({ ...current, ...patch })); setPage(0); };
  const route = (href: string) => fleetRoute(href, driverWorkspace);

  const tabs: [FleetTab, string][] = [['all', 'All Drivers'], ['available', 'Available'], ['on-job', 'On Job'], ['off-duty', 'Off Duty'],
    ...(standalone ? [['expiring', 'Expiring Docs'], ['archived', 'Archived']] : [['vehicles', 'Vehicles']]) as [FleetTab, string][]];
  const select = (label: string, key: 'status' | 'compliance' | 'licence' | 'type', options: string[]) =>
    <NativeSelect size="sm" aria-label={label} value={filters[key]} onChange={event => update({ [key]: event.target.value })}>
      <NativeSelectOption value="all">Any {label.toLowerCase()}</NativeSelectOption>
      {options.map(option => <NativeSelectOption key={option} value={option}>{option}</NativeSelectOption>)}
    </NativeSelect>;

  const driverColumns: Column<FleetDriverRow>[] = [
    { key: 'name', header: 'Driver', sortValue: driver => driver.name, cell: driver => <div className="flex items-center gap-3">
      <Avatar className="size-8"><AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">{driver.name.split(' ').slice(0, 2).map(part => part[0]).join('')}</AvatarFallback></Avatar>
      <div className="flex flex-col"><span className="font-medium">{driver.name}</span><span className="text-xs text-muted-foreground">ID {driver.id.slice(0, 8).toUpperCase()}</span></div>
    </div> },
    { key: 'vehicle', header: 'Vehicle', className: 'max-md:hidden', cell: driver => <div className="flex flex-col"><span className="font-mono text-xs">{driver.registration}</span><span className="text-xs text-muted-foreground">{driver.vehicle}</span></div> },
    { key: 'evidence', header: 'Evidence', className: 'max-lg:hidden', cell: driver => <div className="flex flex-col text-xs"><span>Licence: {driver.licence}</span><span>CPC: {driver.cpc}</span><span>ID: {driver.identity}</span></div> },
    { key: 'compliance', header: 'Compliance', className: 'max-sm:hidden', sortValue: driver => driver.compliance, cell: driver => <StatusBadge tone={fleetTone(driver.compliance)}>{driver.compliance}</StatusBadge> },
    { key: 'status', header: 'Status', sortValue: driver => driver.status, cell: driver => <StatusBadge tone={fleetTone(driver.status)}>{driver.status}</StatusBadge> },
    { key: 'open', header: '', align: 'right', cell: driver => <Button size="sm" variant="ghost" onClick={event => { event.stopPropagation(); setSelection({ kind: 'driver', id: driver.id }); }}>View Profile</Button> },
  ];
  const vehicleColumns: Column<FleetVehicleRow>[] = [
    { key: 'reg', header: 'Registration', sortValue: vehicle => vehicle.registration, cell: vehicle => <span className="rounded border-2 border-slate-800 bg-yellow-300 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-900">{vehicle.registration}</span> },
    { key: 'type', header: 'Type', sortValue: vehicle => vehicle.type, cell: vehicle => <div className="flex flex-col"><span className="font-medium">{vehicle.type}{vehicle.tailLift ? ' / Tail Lift' : ''}</span><span className="text-xs text-muted-foreground">{vehicle.make || 'Make not recorded'}</span></div> },
    { key: 'payload', header: 'Payload', align: 'right', className: 'max-md:hidden', sortValue: vehicle => vehicle.payloadKg, cell: vehicle => vehicle.payloadKg === null ? 'Not recorded' : `${formatNumber(vehicle.payloadKg)} kg` },
    { key: 'pallets', header: 'Pallets', align: 'right', className: 'max-lg:hidden', sortValue: vehicle => vehicle.pallets, cell: vehicle => vehicle.pallets ?? 'Not recorded' },
    { key: 'driver', header: 'Driver', className: 'max-lg:hidden', sortValue: vehicle => vehicle.driver, cell: vehicle => vehicle.driver },
    { key: 'compliance', header: 'Compliance', className: 'max-sm:hidden', sortValue: vehicle => vehicle.compliance, cell: vehicle => <StatusBadge tone={fleetTone(vehicle.compliance)}>{vehicle.compliance}</StatusBadge> },
    { key: 'status', header: 'Status', sortValue: vehicle => vehicle.status, cell: vehicle => <StatusBadge tone={fleetTone(vehicle.status)}>{vehicle.status}</StatusBadge> },
    { key: 'open', header: '', align: 'right', cell: vehicle => <div className="flex flex-wrap justify-end gap-1.5" onClick={event => event.stopPropagation()}>
      <Button size="sm" variant="ghost" onClick={() => setSelection({ kind: 'vehicle', id: vehicle.id })}>View Details</Button>
      <Link className={buttonVariants({ size: 'sm', variant: 'ghost' })} href={route('/admin/vehicles?edit=' + encodeURIComponent(vehicle.id))}>Edit</Link>
    </div> },
  ];

  const compliant = (value: string) => metric(readiness !== undefined && known.drivers, drivers.filter(driver => driver.compliance === value).length);
  const table = { pageSize: 12, pageIndex: page, onPageIndexChange: setPage, emptyDescription: 'Try a different search or filter.' };
  return <>
    {routeTabs}
    <PageContainer className="hercules-original-surface">
      <PageHeader
        eyebrow="Resources"
        title={standalone ? 'Drivers' : 'My Fleet'}
        description={standalone ? 'Manage your drivers, licences, documents and availability.' : "Your company's drivers and vehicles, with recorded availability, assignment and evidence."}
        actions={<>
          {onLive ? <Button variant="outline" onClick={onLive}>Live Availability</Button> : null}
          {standalone
            ? <><Button variant="outline" onClick={onManageDrivers}>Manage Drivers</Button><Button onClick={onAddDriver ?? onManageDrivers}>Add Driver</Button></>
            : <Link className={buttonVariants({ variant: 'outline' })} href={route(vehicleMode ? '/admin/vehicles' : '/admin/drivers?manage=1')}>{vehicleMode ? 'Manage Vehicles' : 'Manage Drivers'}</Link>}
        </>}
      />
      {standalone ? <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard label="Total Drivers" value={metric(known.drivers, count('all'))} icon={Users} hint={known.jobs ? `${count('available')} available` : 'Availability unavailable'} />
        <KpiCard label="On Job" value={metric(known.jobs, count('on-job'))} icon={Truck} tone="info" hint="Currently working" />
        <KpiCard label="Compliant" value={compliant('Compliant')} icon={ShieldCheck} tone="success" hint="Operational readiness" />
        <KpiCard label="Expiring Soon" value={metric(known.documents, count('expiring'))} icon={CalendarClock} tone="warning" hint="Within 30 days" />
        <KpiCard label="Not Compliant" value={compliant('Not Compliant')} icon={ShieldAlert} tone="danger" hint="Action required" />
      </div> : <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Drivers" value={metric(known.drivers, count('all'))} icon={Users} hint={known.jobs ? `${count('on-job')} on jobs` : undefined} />
        <KpiCard label="Available" value={metric(known.jobs, count('available'))} icon={UserCheck} tone="success" />
        <KpiCard label="Vehicles" value={metric(known.vehicles, vehicles.length)} icon={Truck} tone="info" />
        <KpiCard label="Driver documents expiring" value={metric(known.documents, count('expiring'))} icon={CalendarClock} tone="warning" hint="Within 30 days" />
      </div>}
      <Panel>
        <TableToolbar search={filters.search} onSearch={search => update({ search })} placeholder={vehicleMode ? 'Registration, type, driver…' : 'Name, ID, registration…'}
          filters={tabs.map(([value, label]) => ({ value, label, count: tabKnown(value) ? count(value) : undefined }))} value={tab}
          onChange={next => { setTab(next); setFilters(EMPTY_FLEET_FILTERS); setPage(0); }} />
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3" role="group" aria-label={vehicleMode ? 'Vehicle filters' : 'Driver filters'}>
          {vehicleMode ? select('Type', 'type', [...new Set(vehicles.map(vehicle => vehicle.type))].sort()) : select('Licence type', 'licence', LICENCES)}
          {select('Status', 'status', vehicleMode ? VEHICLE_STATUSES : DRIVER_STATUSES)}
          {select('Compliance', 'compliance', vehicleMode ? VEHICLE_COMPLIANCE : DRIVER_COMPLIANCE)}
          <Button size="sm" variant="ghost" onClick={() => update(EMPTY_FLEET_FILTERS)}>Clear Filters</Button>
        </div>
        {!tabKnown(tab) ? <p role="status" className="p-10 text-center text-sm text-muted-foreground">{data.loading ? 'Loading fleet…' : 'Fleet records unavailable or incomplete.'}</p>
          : vehicleMode
            ? <DataTable key="vehicles" {...table} rows={vehicles.filter(vehicle => matchesVehicle(vehicle, filters))} columns={vehicleColumns} rowKey={vehicle => vehicle.id} onRowClick={vehicle => setSelection({ kind: 'vehicle', id: vehicle.id })} initialSort={{ key: 'reg', dir: 'asc' }} emptyTitle="No matching vehicles" />
            : <DataTable key="drivers" {...table} rows={drivers.filter(driver => matchesDriver(driver, tab, filters))} columns={driverColumns} rowKey={driver => driver.id} onRowClick={driver => setSelection({ kind: 'driver', id: driver.id })} initialSort={{ key: 'name', dir: 'asc' }} emptyTitle="No matching drivers" />}
      </Panel>
    </PageContainer>
    <HerculesFleetDossier data={data} selection={selection} onSelect={setSelection} onClose={() => setSelection(null)} readiness={readiness} driverWorkspace={driverWorkspace} />
  </>;
}

/** Record sheet for registers that render their own list. */
export function HerculesFleetProfile({ data, profile, onClose }: { data: WorkspaceDataState; profile: FleetSelection; onClose: () => void }) {
  const [selection, setSelection] = useState(profile);
  return <HerculesFleetDossier data={data} selection={selection} onSelect={setSelection} onClose={onClose} readiness={useFleetReadiness(data, true)} />;
}
