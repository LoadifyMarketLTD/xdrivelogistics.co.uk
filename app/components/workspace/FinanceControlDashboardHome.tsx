'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { classifyWorkspaceJobStage, isCompanyExecutionJob } from '../../../lib/jobs/workspaceJobStage';
import { hasCompletePodEvidence } from '../../../lib/jobs/podCompletion';
import { classifyAccountsDirection } from '../../../lib/finance/accounts';
import { invoiceSignedGrossAmount } from '../../../lib/brokerFinance';
import {toCanonicalInvoiceStatus,toCanonicalPaymentStatus,isAwaitingPaymentInvoiceStatus,toCanonicalInvoiceDisplayStatus} from '../../../lib/invoiceStatus';
import type {WorkspaceInvoice} from './useCompanyWorkspaceData';
import { useCompanyWorkspaceData } from './useCompanyWorkspaceData';
import Link from 'next/link';
import { Banknote, CalendarClock, CircleCheck, FilePen, FileText, Receipt, TriangleAlert, WalletCards } from 'lucide-react';
import { AlertBanner } from './WorkspaceUI';
import './hercules/original/hercules-source-scoped.css';
import DataTable, { type Column } from './hercules/original/components/data-table';
import KpiCard from './hercules/original/components/kpi-card';
import PageContainer from './hercules/original/components/page-container';
import PageHeader from './hercules/original/components/page-header';
import Panel from './hercules/original/components/panel';
import StatusBadge from './hercules/original/components/status-badge';
import { Button, buttonVariants } from './hercules/original/components/ui/button';
import {
  kpiValue,
  money,
  unavailable,
} from './AdminDashboardShared';

const xdriveReference = (jobId: string) => `XDL-${jobId.slice(0, 8).toUpperCase()}`;

export function isDashboardInvoiceAwaiting(invoice:WorkspaceInvoice){
 const status=toCanonicalInvoiceStatus(invoice.status);
 return invoice.document_type!=='credit_note'&&isAwaitingPaymentInvoiceStatus(status)&&!['paid','refunded'].includes(toCanonicalPaymentStatus(invoice.payment_status));
}
export function dashboardInvoiceValue(rows:WorkspaceInvoice[],outstanding:boolean){
 if(!rows.length)return money(0);
 if(rows.some(row=>row.currency?.toUpperCase()!=='GBP'||row.amount==null||!Number.isFinite(Number(row.amount))||(outstanding&&toCanonicalPaymentStatus(row.payment_status)==='partially_paid')))return 'See register';
 return money(rows.reduce((sum,row)=>sum+invoiceSignedGrossAmount(row),0));
}

type FinanceJob = ReturnType<typeof useCompanyWorkspaceData>['jobs'][number];
const invoiceReference = (invoice: WorkspaceInvoice) => invoice.invoice_number ?? invoice.id.slice(0, 8).toUpperCase();
const linkClass = 'cursor-pointer text-xs font-medium text-primary hover:underline';
const REPORT_LINKS = [
  ['Accounts Receivable', '/admin/finance/customer-invoices'], ['Accounts Payable', '/admin/finance/carrier-invoices'],
  ['Invoice register', '/admin/invoices'], ['Balances', '/admin/finance/balances'],
  ['Payments', '/admin/finance/payments'], ['Finance reports', '/admin/finance/reports'],
] as const;

export default function FinanceControlDashboardHome() {
  const router = useRouter();
  const data = useCompanyWorkspaceData();

  const totals = useMemo(() => {
    const receivables = data.invoices.filter((invoice) => classifyAccountsDirection(invoice, data.companyId) === 'receivable');
    const payables = data.invoices.filter((invoice) => classifyAccountsDirection(invoice, data.companyId) === 'payable');
    const unpaid = receivables.filter(isDashboardInvoiceAwaiting);
    const overdue = unpaid.filter(
      (invoice) =>
        invoice.due_date && new Date(invoice.due_date).getTime() < Date.now(),
    );
    const dueSoon = unpaid.filter(
      (invoice) =>
        invoice.due_date &&
        new Date(invoice.due_date).getTime() >= Date.now() &&
        new Date(invoice.due_date).getTime() <= Date.now() + 7 * 86_400_000,
    );
    const paid = receivables.filter(invoice=>!['Draft','Cancelled'].includes(toCanonicalInvoiceStatus(invoice.status))&&toCanonicalPaymentStatus(invoice.payment_status)!=='refunded'&&toCanonicalInvoiceDisplayStatus(invoice.status,invoice.due_date,invoice.payment_status)==='Paid');
    const payableUnpaid = payables.filter(isDashboardInvoiceAwaiting);

    return {
      receivables,
      payables,
      unpaid,
      overdue,
      dueSoon,
      outstandingValue: dashboardInvoiceValue(unpaid,true),
      overdueValue: dashboardInvoiceValue(overdue,true),
      paidValue: dashboardInvoiceValue(paid,false),
      payableOutstandingValue: dashboardInvoiceValue(payableUnpaid,true),
      payableUnpaid,
      paid,
    };
  }, [data.companyId, data.invoices]);

  const issuedInvoiceJobIds = useMemo(
    () => new Set(
      data.invoices
        .filter((invoice) =>
          invoice.supplier_company_id === data.companyId
          || (
            invoice.company_id === data.companyId
            && invoice.buyer_company_id !== data.companyId
          ),
        )
        .map((invoice) => invoice.job_id)
        .filter((jobId): jobId is string => Boolean(jobId)),
    ),
    [data.companyId, data.invoices],
  );

  const readyToInvoice = useMemo(
    () => data.jobs
      .filter((job) => {
        const operatedByCurrentCompany = isCompanyExecutionJob(job, data.companyId)
          || (!job.awarded_carrier_company_id && !job.assigned_company_id && job.company_id === data.companyId);
        return operatedByCurrentCompany
          && classifyWorkspaceJobStage(job) === 'completed'
          && hasCompletePodEvidence(job)
          && !issuedInvoiceJobIds.has(job.id);
      })
      .sort((a, b) => String(b.updated_at ?? b.delivery_datetime ?? '').localeCompare(String(a.updated_at ?? a.delivery_datetime ?? ''))),
    [data.companyId, data.jobs, issuedInvoiceJobIds],
  );

  const outstandingSorted = [...totals.unpaid].sort((a, b) => {
    const aDue = a.due_date ? new Date(a.due_date).getTime() : Number.MAX_SAFE_INTEGER;
    const bDue = b.due_date ? new Date(b.due_date).getTime() : Number.MAX_SAFE_INTEGER;
    return aDue - bDue;
  });

  const invoicesUnavailable = unavailable(data, ['invoices']);
  const readyToInvoiceUnavailable = unavailable(data, ['jobs', 'invoices']);

  const openInvoiceDraft = (job: (typeof data.jobs)[number]) => {
    const params = new URLSearchParams({
      jobId: job.id,
      jobRef: xdriveReference(job.id),
      pickupLocation: job.pickup_location ?? '',
      pickupDateTime: job.pickup_datetime ?? '',
      deliveryLocation: job.delivery_location ?? '',
      deliveryDateTime: job.delivery_datetime ?? '',
      clientName: job.client_name ?? '',
      serviceDescription: `Transport job ${xdriveReference(job.id)}`,
    });
    router.push(`/admin/invoices/new?${params.toString()}`);
  };

  const readyColumns: Column<FinanceJob>[] = [
    { key: 'job', header: 'Job', cell: (job) => <span className="font-mono text-xs font-medium">{xdriveReference(job.id)}</span> },
    { key: 'route', header: 'Route', cell: (job) => <span className="font-medium">{job.pickup_location ?? 'Collection'} → {job.delivery_location ?? 'Delivery'}</span> },
    { key: 'updated', header: 'Completed / updated', className: 'max-md:hidden', sortValue: (job) => job.updated_at ?? job.delivery_datetime ?? null, cell: (job) => job.updated_at || job.delivery_datetime
      ? new Date(job.updated_at ?? job.delivery_datetime ?? '').toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
      : 'Not recorded' },
    { key: 'state', header: 'Invoice state', className: 'max-lg:hidden', cell: () => <StatusBadge tone="warning">Ready to Invoice</StatusBadge> },
    { key: 'action', header: 'Action', align: 'right', cell: (job) => <Button size="sm" onClick={() => openInvoiceDraft(job)}>Create invoice</Button> },
  ];
  const receivableColumns: Column<WorkspaceInvoice>[] = [
    { key: 'invoice', header: 'Invoice', cell: (invoice) => <span className="font-mono text-xs font-medium">{invoiceReference(invoice)}</span> },
    { key: 'client', header: 'Client', cell: (invoice) => invoice.client_name ?? 'Client' },
    { key: 'amount', header: 'Amount', align: 'right', cell: (invoice) => <span className="font-semibold">{dashboardInvoiceValue([invoice], false)}</span> },
    { key: 'due', header: 'Due', className: 'max-md:hidden', sortValue: (invoice) => invoice.due_date ?? null, cell: (invoice) => invoice.due_date ? new Date(invoice.due_date).toLocaleDateString('en-GB') : 'Not set' },
    { key: 'status', header: 'Status', cell: (invoice) => <StatusBadge tone={totals.overdue.includes(invoice) ? 'danger' : totals.dueSoon.includes(invoice) ? 'warning' : 'neutral'}>{invoice.payment_status ?? invoice.status}</StatusBadge> },
  ];
  const settledColumns: Column<WorkspaceInvoice>[] = [
    { key: 'invoice', header: 'Invoice', cell: (invoice) => <span className="font-mono text-xs font-medium">{invoiceReference(invoice)}</span> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (invoice) => <span className="font-semibold">{dashboardInvoiceValue([invoice], false)}</span> },
    { key: 'status', header: 'Status', cell: () => <StatusBadge tone="success">paid</StatusBadge> },
  ];
  const invoiceCount = (rows: WorkspaceInvoice[]) => invoicesUnavailable ? 'Invoice data unavailable' : `${rows.length} invoice(s)`;

  return (
    <PageContainer className="hercules-original-surface">
      <PageHeader
        eyebrow="Finance workspace"
        title="Finance Dashboard"
        description="Live finance position, receivables and payables. Values are issued gross; open the register for net balances, credits and partial payments."
        actions={<Button variant="outline" disabled={data.loading} onClick={() => void data.refresh()}>Refresh</Button>}
      />
      {data.error ? <AlertBanner>{data.error}</AlertBanner> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Finance operational signals">
        <KpiCard label="Ready to Invoice" value={kpiValue(data, ['jobs', 'invoices'], () => readyToInvoice.length)} hint="Completed work without invoice" icon={FileText} tone={readyToInvoice.length ? 'warning' : 'success'} />
        <KpiCard label="AR Draft" value={kpiValue(data, ['invoices'], () => totals.receivables.filter((invoice) => ['draft', 'Draft'].includes(invoice.status)).length)} hint="Receivables requiring issue" icon={FilePen} tone="neutral" to="/admin/finance/customer-invoices" />
        <KpiCard label="Unpaid" value={kpiValue(data, ['invoices'], () => totals.unpaid.length)} hint="Awaiting payment" icon={CalendarClock} tone={totals.unpaid.length ? 'warning' : 'success'} to="/admin/invoices" />
        <KpiCard label="Overdue" value={kpiValue(data, ['invoices'], () => totals.overdue.length)} hint="Past due date" icon={TriangleAlert} tone={totals.overdue.length ? 'danger' : 'success'} to="/admin/invoices" />
        <KpiCard label="AR Awaiting Payment" value={kpiValue(data, ['invoices'], () => totals.outstandingValue)} hint={invoiceCount(totals.unpaid)} icon={Receipt} to="/admin/finance/customer-invoices" />
        <KpiCard label="Overdue invoice value" value={kpiValue(data, ['invoices'], () => totals.overdueValue)} hint={invoiceCount(totals.overdue)} icon={Banknote} tone={totals.overdue.length ? 'danger' : 'success'} to="/admin/invoices" />
        <KpiCard label="AP Awaiting Payment" value={kpiValue(data, ['invoices'], () => totals.payableOutstandingValue)} hint={invoiceCount(totals.payableUnpaid)} icon={WalletCards} tone="accent" to="/admin/finance/carrier-invoices" />
        <KpiCard label="Settled AR value" value={kpiValue(data, ['invoices'], () => totals.paidValue)} hint={invoiceCount(totals.paid)} icon={CircleCheck} tone="success" to="/admin/invoices" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Ready for invoice" description="Completed transport operated by this company that is ready for an invoice." actions={<Link href="/admin/jobs" className={linkClass}>View all</Link>}>
          <DataTable rows={readyToInvoice} columns={readyColumns} rowKey={(job) => job.id} pageSize={6}
            emptyTitle={readyToInvoiceUnavailable ? 'Invoice readiness data unavailable' : 'No completed jobs waiting for an invoice'} emptyDescription={readyToInvoiceUnavailable ? 'Refresh to retry the connection.' : 'Completed work with full POD evidence appears here.'} />
        </Panel>
        <Panel title="Receivables requiring attention" description="Overdue and near-due invoices are ordered by due date." actions={<Link href="/admin/invoices" className={linkClass}>Invoice register</Link>}>
          <DataTable rows={outstandingSorted} columns={receivableColumns} rowKey={(invoice) => invoice.id} pageSize={6}
            emptyTitle={invoicesUnavailable ? 'Invoice data unavailable' : 'No outstanding receivables'} emptyDescription={invoicesUnavailable ? 'Refresh to retry the connection.' : 'Every issued invoice is settled.'} />
        </Panel>
        <Panel title="Recently settled" description="Latest paid invoices.">
          <DataTable rows={totals.paid.slice(0, 5)} columns={settledColumns} rowKey={(invoice) => invoice.id}
            emptyTitle={invoicesUnavailable ? 'Invoice data unavailable' : 'No settled invoices'} emptyDescription={invoicesUnavailable ? 'Refresh to retry the connection.' : 'Paid invoices appear here.'} />
        </Panel>
        <Panel title="Reports" description="Finance-only reporting and invoice routes.">
          <nav aria-label="Finance reports" className="flex flex-wrap gap-2 p-4">
            {REPORT_LINKS.map(([label, href]) => <Link key={href} href={href} className={buttonVariants({ variant: 'outline', size: 'sm' })}>{label}</Link>)}
          </nav>
        </Panel>
      </div>
    </PageContainer>
  );
}
