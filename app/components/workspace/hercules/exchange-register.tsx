'use client';

import type { ReactNode } from 'react';
import { Award, ClipboardList, Clock, XCircle, Package, Zap, MapPin, Send } from 'lucide-react';
import PageContainer from './page-container';
import PageHeader from './page-header';
import KpiCard from './kpi-card';
import { companyAdminBidAmount, companyAdminQuoteStage } from '../companyAdminQuotePolicy';
import './exchange-register.css';

type Quote = Parameters<typeof companyAdminQuoteStage>[0] & { id: string };
const active = ['submitted', 'viewed', 'shortlisted'];
/** Counts from the full company-scoped API result, independent of the selected filters. */
export function exchangeQuoteMetrics(bids: readonly Quote[], companyId: string | null, complete: boolean) {
  if (!complete || !companyId) return null;
  const scoped = [...new Map(bids.filter(b => b.company_id === companyId).map(b => [b.id, b])).values()];
  const stages = scoped.map(b => ({ b, stage: companyAdminQuoteStage(b) }));
  const live = stages.filter(({stage}) => active.includes(stage)).length;
  // Archiving a decision must not erase its historical conversion outcome.
  const decisions = scoped.map(b => ({b, stage: companyAdminQuoteStage({...b, bidder_archived_at: null})}));
  const won = decisions.filter(({stage}) => stage === 'accepted');
  const lost = decisions.filter(({stage}) => stage === 'unsuccessful');
  const currencies = new Set(won.map(({b}) => b.currency || 'GBP'));
  const amounts = won.map(({b}) => companyAdminBidAmount(b));
  const total = won.length && currencies.size === 1 && amounts.every(a => a !== null)
    ? { amount: amounts.reduce<number>((s,a) => s + (a ?? 0), 0), currency: [...currencies][0] } : null;
  const decided = won.length + lost.length;
  return { live, won: won.length, lost: lost.length, decided, winRate: decided ? won.length / decided * 100 : null, total };
}

function formatWonValue(total:{amount:number;currency:string}|null|undefined):string|undefined {
  if(!total)return undefined;
  try{return new Intl.NumberFormat('en-GB',{style:'currency',currency:total.currency}).format(total.amount);}catch{return 'Currency unavailable';}
}
export function ExchangeQuoteKpis({metrics}: {metrics: ReturnType<typeof exchangeQuoteMetrics>}) {
  return <div className="xd-exchange-kpis" data-hercules-exchange-kpis>
    <KpiCard label="Live quotes" value={metrics?.live ?? null} icon={<Clock size={16}/>} tone="accent"/>
    <KpiCard label="Won work" value={metrics?.won ?? null} icon={<Award size={16}/>} tone="success" hint={formatWonValue(metrics?.total)}/>
    <KpiCard label="Win rate" value={metrics?.winRate == null ? null : `${metrics.winRate.toFixed(1)}%`} icon={<ClipboardList size={16}/>} tone="primary" hint={metrics ? `${metrics.decided} decided` : undefined}/>
    <KpiCard label="Unsuccessful" value={metrics?.lost ?? null} icon={<XCircle size={16}/>} tone="neutral"/>
  </div>;
}

export function ExchangeLoadKpis({total, complete, loaded, postedValue, myLiveQuotes}: {total:number;complete:boolean;loaded:boolean;postedValue:string|null;myLiveQuotes:number|null}) {
  return <div className="xd-exchange-kpis" data-hercules-exchange-kpis>
    <KpiCard label="Live loads" value={loaded?total:null} icon={<Package size={16}/>}/>
    <KpiCard label="Urgent" value={null} icon={<Zap size={16}/>} tone="danger" hint="Urgency not supplied"/>
    <KpiCard label="Posted value" value={complete?postedValue:null} icon={<MapPin size={16}/>} tone="info" hint={complete?undefined:"Complete result required"}/>
    <KpiCard label="My live quotes" value={complete?myLiveQuotes:null} icon={<Send size={16}/>} tone="accent" to="/admin/exchange-quotes"/>
  </div>;
}

export default function ExchangeRegister({title, description, actions, toolbar, kpis, filters, children}: {
  title:string; description:string; actions?:ReactNode; toolbar?:ReactNode; kpis?:ReactNode; filters?:ReactNode; children:ReactNode;
}) {
  return <PageContainer className="xd-hercules-exchange">
    <PageHeader eyebrow="Freight exchange" title={title} description={description} actions={actions} toolbar={toolbar}/>
    {kpis}
    <section className="xd-exchange-panel">
      {filters}
      {children}
    </section>
  </PageContainer>;
}
export function ExchangeStatus({status}:{status:string}) {
  const tone = ['accepted','awarded','completed'].includes(status) ? 'good' : ['unsuccessful','expired','withdrawn','cancelled'].includes(status) ? 'bad' : ['submitted','viewed','shortlisted'].includes(status) ? 'pending' : 'neutral';
  return <span className="xd-exchange-status" data-tone={tone}><span aria-hidden="true"/> {status.replace(/_/g,' ')}</span>;
}
export function ExchangeField({label,children}:{label:string;children:ReactNode}) {
  return <div className="xd-exchange-field"><span>{label}</span><div>{children}</div></div>;
}
