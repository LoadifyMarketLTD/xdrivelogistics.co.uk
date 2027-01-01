'use client';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import DataTable, { type Column } from '../../components/workspace/hercules/original/components/data-table';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import TableToolbar from '../../components/workspace/hercules/original/components/table-toolbar';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { Textarea } from '../../components/workspace/hercules/original/components/ui/textarea';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';


import { useMemo, useState } from 'react';
import { useCompanyWorkspaceData } from '../../components/workspace/useCompanyWorkspaceData';


const money = (value: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value);

export default function BrokerMarginsPage() {
  const data = useCompanyWorkspaceData();
  const [customer, setCustomer] = useState('');
  const [reference, setReference] = useState('');

  const rows = useMemo(() => data.jobs.map((job) => {
    const acceptedBid = data.bids.find((bid) => bid.job_id === job.id && bid.status === 'accepted');
    const submitted = data.bids.filter((bid) => bid.job_id === job.id && bid.status === 'submitted');
    const submittedPrices = submitted
      .map((bid) => Number(bid.bid_price_gbp ?? bid.amount ?? 0))
      .filter((value) => Number.isFinite(value) && value > 0);
    const estimatedCost = acceptedBid
      ? Number(acceptedBid.bid_price_gbp ?? acceptedBid.amount ?? 0)
      : submittedPrices.length ? Math.min(...submittedPrices) : 0;
    const estimatedRevenue = Number(job.budget_amount ?? 0);
    const estimatedMargin = estimatedRevenue - estimatedCost;
    const estimatedMarginPct = estimatedRevenue > 0 ? (estimatedMargin / estimatedRevenue) * 100 : 0;
    return { job, estimatedRevenue, estimatedCost, estimatedMargin, estimatedMarginPct, accepted: Boolean(acceptedBid) };
  }), [data.bids, data.jobs]);

  const visible = useMemo(() => {
    const customerNeedle = customer.trim().toLowerCase();
    const referenceNeedle = reference.trim().toLowerCase();
    return rows.filter(({ job }) => {
      if (customerNeedle && !String(job.client_name ?? '').toLowerCase().includes(customerNeedle)) return false;
      if (referenceNeedle && !`${job.id} ${job.customer_reference ?? ''} ${job.booking_reference ?? ''}`.toLowerCase().includes(referenceNeedle)) return false;
      return true;
    });
  }, [customer, reference, rows]);

  const totals = useMemo(() => visible.reduce((acc, row) => ({
    revenue: acc.revenue + row.estimatedRevenue,
    cost: acc.cost + row.estimatedCost,
    margin: acc.margin + row.estimatedMargin,
  }), { revenue: 0, cost: 0, margin: 0 }), [visible]);

  const available=!!data.companyId&&!data.loading&&[data.datasets.jobs,data.datasets.bids].every(d=>d.availability==='available'&&!d.partialData&&!d.limitedData);
  const columns:Column<(typeof visible)[number]>[]=[
    {key:'load',header:'Load',cell:r=>r.job.id.slice(0,8).toUpperCase()},
    {key:'customer',header:'Customer',cell:r=>r.job.client_name??'Customer',sortValue:r=>r.job.client_name??''},
    {key:'budget',header:'Budget (est.)',align:'right',cell:r=>money(r.estimatedRevenue),sortValue:r=>r.estimatedRevenue},
    {key:'cost',header:'Carrier cost (est.)',align:'right',cell:r=>r.estimatedCost>0?money(r.estimatedCost):'Not quoted',sortValue:r=>r.estimatedCost},
    {key:'margin',header:'Estimated margin',align:'right',cell:r=>r.estimatedCost>0?<strong className={r.estimatedMargin>=0?'text-xd-deep-green':'text-xd-danger'}>{money(r.estimatedMargin)}</strong>:'Unavailable',sortValue:r=>r.estimatedCost>0?r.estimatedMargin:null},
    {key:'pct',header:'Margin %',align:'right',cell:r=>r.estimatedRevenue>0&&r.estimatedCost>0?r.estimatedMarginPct.toFixed(1)+'%':'Unavailable'},
    {key:'basis',header:'Basis',cell:r=><StatusBadge tone={r.accepted?'success':r.estimatedCost>0?'info':'neutral'}>{r.accepted?'accepted quote':r.estimatedCost>0?'lowest submitted quote':'no carrier quote'}</StatusBadge>}
  ];
  return <div className="hercules-original-surface"><PageContainer>
    <PageHeader eyebrow="Business intelligence" title="Estimated Margin" description="Estimated customer budgets and carrier quotes, not verified accounting figures." actions={<Button variant="secondary" onClick={()=>void data.refresh()}>Refresh</Button>}/>
    {data.error&&<Alert>{data.error}</Alert>}
    <Panel title="Margin estimates" description={available?visible.length+' loads · Budget '+money(totals.revenue)+' · Carrier estimate '+(visible.every(r=>r.estimatedCost>0)?money(totals.cost):'Incomplete')+' · Estimated margin '+(visible.every(r=>r.estimatedCost>0)?money(totals.margin):'Unavailable'):'Data unavailable or incomplete'}>
      <TableToolbar search={reference} onSearch={setReference} placeholder="Load or reference"><label className="grid gap-1 text-sm">Customer<Input value={customer} onChange={e=>setCustomer(e.target.value)} placeholder="Customer name"/></label><Button variant="secondary" onClick={()=>{setCustomer('');setReference('');}}>Clear</Button></TableToolbar>
      <DataTable rows={visible} columns={columns} rowKey={r=>r.job.id} emptyTitle={data.loading?'Loading margin estimates...':'No matching loads'} emptyDescription="Adjust the filters or create a customer load."/>
    </Panel>
  </PageContainer></div>;
}