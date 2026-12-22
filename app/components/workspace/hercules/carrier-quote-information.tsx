'use client';
// Load facts shown beside a carrier quote, on the original Hercules load sheet composition
// (src/routes/_app/-components/load-detail-sheet.tsx): info tiles, stop timeline and notes.
// Only quote-safe fields are received; full addresses stay private until award.
import type { ReactNode } from 'react';
import QuoteCompanyProfile from '../QuoteCompanyProfile';
import QuotePublicRouteMap from '../QuotePublicRouteMap';
import { buttonVariants } from './original/components/ui/button';
import { cn } from './original/lib/utils';

export type CarrierQuoteTab = 'Quote' | 'Load Details' | 'Route & Map' | 'Company';
export const CARRIER_QUOTE_TABS: CarrierQuoteTab[] = ['Quote', 'Load Details', 'Route & Map', 'Company'];

export type CarrierQuoteLoad = {
  id: string;
  companyId?: string | null;
  reference?: string;
  memberCode?: string | null;
  stops?: { label: string; area: string; when: string }[];
  distanceMiles?: number | null;
  durationMinutes?: number | null;
  from: string;
  to: string;
  customer: string;
  vehicle: string;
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

const display = (value: string | number | null | undefined) => value == null || String(value).trim() === '' ? 'Not provided' : String(value);

export function Info({ label, value }: { label: string; value: ReactNode }) {
  return <div className="min-w-0 rounded-lg border p-2.5"><p className="text-muted-foreground">{label}</p><p className="break-words pt-0.5 font-medium text-foreground">{value}</p></div>;
}
function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{children}</h3>;
}

export default function CarrierQuoteInformation({ tab, load }: { tab: CarrierQuoteTab; load: CarrierQuoteLoad }) {
  if (tab === 'Company') return <QuoteCompanyProfile key={load.companyId ?? load.id} companyId={load.companyId} jobTerms={load.paymentTerms} />;

  const schedule = (date?: string | null, time?: string | null) => [...new Set([date, time].filter(Boolean))].join(' · ') || 'Not provided';
  const stops = load.stops?.length ? load.stops : [
    { label: 'Collection', area: load.from, when: schedule(load.pickupDate, load.pickupStart) },
    { label: 'Delivery', area: load.to, when: schedule(load.deliveryDate, load.deliveryTime) },
  ];
  const distance = load.distanceMiles != null ? `${load.distanceMiles} miles${load.durationMinutes != null ? ` / ${load.durationMinutes} min` : ''}` : 'Not provided';
  const journey = <section className="space-y-2">
    <SectionTitle>Stops ({stops.length})</SectionTitle>
    <ol className="relative space-y-2 border-l pl-4">
      {stops.map((stop, index) => <li key={index} className="relative">
        <span className={cn('absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-2 ring-card', index === 0 ? 'bg-xd-royal' : 'bg-xd-gold')} />
        <p className="text-sm font-medium">{stop.label} · {stop.area}</p>
        <p className="text-sm text-muted-foreground">{stop.when}</p>
      </li>)}
    </ol>
    <p className="text-sm text-muted-foreground">Full addresses are available after award to authorised parties.</p>
  </section>;

  if (tab === 'Route & Map') {
    const maps = new URLSearchParams({ api: '1', origin: load.from, destination: load.to, travelmode: 'driving' });
    if (stops.length > 2) maps.set('waypoints', stops.slice(1, -1).map(stop => stop.area).join('|'));
    return <>
      <section className="space-y-2">
        <SectionTitle>Route and operational map</SectionTitle>
        <p className="text-sm text-muted-foreground">Approximate public postcode areas only. Map estimates are not the booked distance.</p>
        <QuotePublicRouteMap stops={stops} />
        <a className={buttonVariants({ variant: 'secondary', size: 'sm' })} href={'https://www.google.com/maps/dir/?' + maps.toString()} target="_blank" rel="noopener noreferrer">Open Google Maps</a>
      </section>
      <div className="grid grid-cols-2 gap-2 text-sm"><Info label="Official job distance" value={distance} /></div>
      {journey}
    </>;
  }

  return <>
    <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
      <Info label="Vehicle" value={load.vehicle} />
      <Info label="Weight" value={display(load.weight)} />
      <Info label="Pallets" value={display(load.pallets)} />
      <Info label="Cargo" value={display(load.cargo)} />
      <Info label="Dimensions" value={display(load.dimensions)} />
      <Info label="Payment terms" value={display(load.paymentTerms)} />
      {tab === 'Load Details' && <>
        <Info label="Service" value={display(load.service)} />
        <Info label="Hard-copy POD" value={display(load.hardPod)} />
        <Info label="Official job distance" value={distance} />
      </>}
    </div>
    {journey}
    <p className="rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">{display(load.notes)}</p>
  </>;
}
