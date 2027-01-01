'use client';
import OriginalAnalytics from "../../components/workspace/hercules/original/routes/_app/analytics";
import PageContainer from "../../components/workspace/hercules/original/components/page-container";
import PageHeader from "../../components/workspace/hercules/original/components/page-header";
import Panel from "../../components/workspace/hercules/original/components/panel";
import DataTable, { type Column } from "../../components/workspace/hercules/original/components/data-table";
import { Button } from "../../components/workspace/hercules/original/components/ui/button";
import { adaptBrokerAnalytics } from "../broker-analytics-model";
import { useRouter, useSearchParams } from "next/navigation";
import "../../components/workspace/hercules/original/hercules-source-scoped.css";


import { useMemo } from 'react';
import { useCompanyWorkspaceData } from '../../components/workspace/useCompanyWorkspaceData';

import { downloadXlsx } from '../../../lib/spreadsheetExport';

const money = (value: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value);

export default function BrokerReportsPage() {
  const data = useCompanyWorkspaceData();
  const router=useRouter();
  const view=useSearchParams().get('view');
  const a=useMemo(()=>adaptBrokerAnalytics(data),[data]);
  const rows = useMemo(() => data.jobs.filter(job=>!!data.companyId&&job.company_id===data.companyId).map((job) => {
    const acceptedBid = data.bids.find((bid) => bid.job_id === job.id && bid.status === 'accepted');
    const revenue = Number(job.budget_amount ?? 0);
    const carrierCost = Number(acceptedBid?.bid_price_gbp ?? acceptedBid?.amount ?? 0);
    const margin = revenue - carrierCost;
    return {
      reference: job.customer_reference || job.booking_reference || `XDL-${job.id.slice(0, 8).toUpperCase()}`,
      customer: job.client_name || 'Customer',
      status: job.current_status || job.status || 'unknown',
      revenue,
      carrierCost,
      margin,
    };
  }), [data.bids, data.jobs,data.companyId]);

  const totals = useMemo(() => rows.reduce((acc, row) => ({
    revenue: acc.revenue + row.revenue,
    carrierCost: acc.carrierCost + row.carrierCost,
    margin: acc.margin + row.margin,
  }), { revenue: 0, carrierCost: 0, margin: 0 }), [rows]);

  const incomplete = [data.datasets.jobs, data.datasets.bids].some((dataset) =>
    dataset.availability !== 'available' || dataset.partialData || dataset.limitedData,
  );

  const exportXlsx = () => {
    if (incomplete || rows.length === 0) return;
    return downloadXlsx(
      `xdrive-broker-report-${new Date().toISOString().slice(0, 10)}.xlsx`,
      [{
        name: 'Broker Report',
        title: 'Broker Commercial Report',
        subtitle: data.companyId
          ? `Company scope ${data.companyId} · generated ${new Date().toLocaleString('en-GB')}`
          : `Generated ${new Date().toLocaleString('en-GB')}`,
        columns: [
          { header: 'Reference', key: 'reference', width: 22 },
          { header: 'Customer', key: 'customer', width: 28 },
          { header: 'Status', key: 'status', width: 18 },
          { header: 'Customer revenue', key: 'revenue', width: 18, format: 'currency' as const },
          { header: 'Carrier cost', key: 'carrierCost', width: 18, format: 'currency' as const },
          { header: 'Margin', key: 'margin', width: 18, format: 'currency' as const },
        ],
        rows,
      }],
    );
  };

  const actions=<><Button variant="secondary" onClick={()=>void data.refresh()}>Refresh</Button><Button variant="secondary" onClick={()=>router.push('/broker/reports?view=exports')}>Reports &amp; Excel exports</Button></>;
  if(view!=='exports')return <div className="hercules-original-surface" data-hercules-broker-analytics>
    {a.known?<OriginalAnalytics a={a} party="Your company" reportsLink={actions}/>:<PageContainer><PageHeader eyebrow="Business intelligence" title="Performance Analytics" actions={actions}/><Panel>{data.loading?'Loading verified company records...':'Verified activity data is unavailable or incomplete. Refresh to retry.'}</Panel></PageContainer>}
  </div>;
  const columns:Column<(typeof rows)[number]>[]=[
    {key:'reference',header:'Reference',cell:r=>r.reference,sortValue:r=>r.reference},
    {key:'customer',header:'Customer',cell:r=>r.customer,sortValue:r=>r.customer},
    {key:'status',header:'Status',cell:r=>r.status,sortValue:r=>r.status},
    {key:'revenue',header:'Customer budget',align:'right',cell:r=>money(r.revenue),sortValue:r=>r.revenue},
    {key:'cost',header:'Carrier quote',align:'right',cell:r=>money(r.carrierCost),sortValue:r=>r.carrierCost},
    {key:'margin',header:'Budget less quote',align:'right',cell:r=>money(r.margin),sortValue:r=>r.margin},
  ];
  return <div className="hercules-original-surface"><PageContainer>
    <PageHeader eyebrow="Business intelligence" title="Reports &amp; Exports" description="Company-scoped broker report from recorded customer budgets and carrier quotes. These are not verified net invoice or agreement totals." actions={<><Button variant="secondary" onClick={()=>router.push('/broker/reports')}>Performance Analytics</Button><Button variant="secondary" onClick={()=>void data.refresh()}>Refresh</Button><Button variant="secondary" disabled={incomplete||rows.length===0} onClick={()=>void exportXlsx()}>Export XLSX</Button></>}/>
    {data.error&&<p role="alert">{data.error}</p>}
    {incomplete?<p role="status">Report data is unavailable or partial. Exact totals and XLSX export remain disabled until jobs and carrier quotes are complete.</p>:<p className="text-sm text-muted-foreground">{rows.length} reported jobs · Budget {money(totals.revenue)} · Carrier quote {money(totals.carrierCost)} · Difference {money(totals.margin)}</p>}
    <Panel><DataTable columns={columns} rows={rows} rowKey={r=>r.reference} emptyTitle={data.loading?'Loading broker report...':'No reportable jobs'} emptyDescription="Customer loads will appear here once they enter the broker workflow."/></Panel>
  </PageContainer></div>;
}