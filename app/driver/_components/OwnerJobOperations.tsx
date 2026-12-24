'use client';

import type { ReactNode } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/workspace/hercules/original/components/ui/tabs';
import './owner-job-operations.css';

export const OWNER_JOB_TABS = [
  ['overview', 'Overview'], ['booking', 'Booking'], ['route', 'Route & tracking'],
  ['pod', 'POD'], ['documents', 'Documents'], ['finance', 'Finance'], ['history', 'History'],
] as const;
export type OwnerJobTab = typeof OWNER_JOB_TABS[number][0];

type Props = {
  active: OwnerJobTab;
  onChange: (tab: OwnerJobTab) => void;
  header: ReactNode;
  alerts?: ReactNode;
  panels: Record<OwnerJobTab, ReactNode>;
  historyCount: number;
  podPending: boolean;
};

export default function OwnerJobOperations({active,onChange,header,alerts,panels,historyCount,podPending}: Props) {
  return <section className="xd-job-ops" aria-label="Owner Driver job operations">
    {header}
    {alerts && <div className="xd-job-alerts" aria-live="polite">{alerts}</div>}
    <Tabs value={active} onValueChange={value => {
      if (OWNER_JOB_TABS.some(([key]) => key === value)) onChange(value as OwnerJobTab);
    }}>
      <TabsList aria-label="Job details" className="h-auto w-full flex-wrap">
        {OWNER_JOB_TABS.map(([key,label]) => <TabsTrigger key={key} value={key}>
          {label}{key==='history' && <span>{historyCount}</span>}{key==='pod' && podPending && <span aria-label="POD outstanding">?</span>}
        </TabsTrigger>)}
      </TabsList>
      {OWNER_JOB_TABS.map(([key]) => <TabsContent key={key} value={key} forceMount hidden={active!==key} data-job-panel={key}>
        {panels[key]}
      </TabsContent>)}
    </Tabs>
  </section>;
}

/** Display only: never changes the original job or its reference fields. */
export function ownerJobAddress(address: string | null | undefined, postcode: string | null | undefined): string {
  const a = address?.trim() ?? '';
  const p = postcode?.trim() ?? '';
  const normal = (value:string) => value.toUpperCase().replace(/\s+/g,'');
  if (!p) return a || 'Not supplied';
  if (!a) return p;
  const parts = a.split(',').map(value=>value.trim()).filter(Boolean);
  let seen=false;
  const unique=parts.filter(part=>{if(normal(part)!==normal(p))return true;if(seen)return false;seen=true;return true;});
  const clean=unique.join(', ');
  return seen || normal(clean).endsWith(normal(p)) ? clean : clean+', '+p;
}

/** Presentation-only locality, excluding country and postcode tokens. */
export function ownerJobArea(address: string | null | undefined, postcode: string | null | undefined): string {
  const p=(postcode??'').trim().toUpperCase();
  const outcode=p.replace(/\s+/g,'').replace(/\d[A-Z]{2}$/,'');
  const parts=(address??'').split(',').map(x=>x.trim()).filter(Boolean);
  const locality=parts.reverse().map(part=>part.replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/gi,'').trim()).find(part=>part&&!/^(GB|UK|UNITED KINGDOM|GREAT BRITAIN|ENGLAND|SCOTLAND|WALES|NORTHERN IRELAND)$/i.test(part));
  const name=locality?.toUpperCase();
  return name ? (outcode&&!name.endsWith(outcode)?name+' '+outcode:name) : outcode||'Location not supplied';
}
