'use client';

import type { ReactNode } from 'react';
import { Award, ClipboardList, Clock, XCircle, Package, Zap, MapPin, Send } from 'lucide-react';
import PageContainer from './original/components/page-container';
import PageHeader from './original/components/page-header';
import KpiCard from './original/components/kpi-card';
import { companyAdminBidAmount, companyAdminQuoteStage } from '../companyAdminQuotePolicy';
import Panel from './original/components/panel';
import StatusBadge from './original/components/status-badge';
import './original/hercules-source-scoped.css';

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
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-hercules-exchange-kpis>
    <KpiCard label="Live quotes" value={metrics?String(metrics.live):null} icon={Clock} tone="accent"/>
    <KpiCard label="Won work" value={metrics?String(metrics.won):null} icon={Award} tone="success" hint={formatWonValue(metrics?.total)}/>
    <KpiCard label="Win rate" value={metrics?.winRate == null ? null : `${metrics.winRate.toFixed(1)}%`} icon={ClipboardList} tone="primary" hint={metrics ? `${metrics.decided} decided` : undefined}/>
    <KpiCard label="Unsuccessful" value={metrics?String(metrics.lost):null} icon={XCircle} tone="neutral"/>
  </div>;
}

export function ExchangeLoadKpis({total, complete, loaded, postedValue, myLiveQuotes}: {total:number;complete:boolean;loaded:boolean;postedValue:string|null;myLiveQuotes:number|null}) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-hercules-exchange-kpis>
    <KpiCard label="Live loads" value={loaded?String(total):null} icon={Package}/>
    <KpiCard label="Urgent" value={null} icon={Zap} tone="danger" hint="Urgency not supplied"/>
    <KpiCard label="Posted value" value={complete?postedValue:null} icon={MapPin} tone="info" hint={complete?undefined:"Complete result required"}/>
    <KpiCard label="My live quotes" value={complete&&myLiveQuotes!==null?String(myLiveQuotes):null} icon={Send} tone="accent" to="/admin/exchange-quotes"/>
  </div>;
}

export default function ExchangeRegister({title, description, actions, toolbar, kpis, filters, children}: {
  title:string; description:string; actions?:ReactNode; toolbar?:ReactNode; kpis?:ReactNode; filters?:ReactNode; children:ReactNode;
}) {
  return <div className="hercules-original-surface" data-hercules-exchange-register><PageContainer>
    <PageHeader eyebrow="Freight exchange" title={title} description={description} actions={actions} toolbar={toolbar}/>
    {kpis}
    <Panel>
      {filters}
      {children}
    </Panel>
  </PageContainer></div>;
}
export function ExchangeStatus({status}:{status:string}) {
  const tone = ['accepted','awarded','completed'].includes(status) ? 'success' : ['unsuccessful','expired','withdrawn','cancelled'].includes(status) ? 'danger' : ['submitted','viewed','shortlisted'].includes(status) ? 'warning' : 'neutral';
  return <StatusBadge tone={tone}>{status.replace(/_/g,' ')}</StatusBadge>;
}
export function ExchangeField({label,children}:{label:string;children:ReactNode}) {
  return <div className="min-w-0"><span className="block text-xs text-muted-foreground">{label}</span><div className="break-words text-sm">{children}</div></div>;
}
