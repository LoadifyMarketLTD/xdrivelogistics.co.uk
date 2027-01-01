'use client';

import { useMemo, useState } from 'react';
import { downloadXlsx, spreadsheetDate } from '../../../../lib/spreadsheetExport';
import { financeCsvCell } from '../../../../lib/finance/safeFinanceCsv';
import { useCompanyWorkspaceData } from '../../../components/workspace/useCompanyWorkspaceData';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import DataTable from '../../../components/workspace/hercules/original/components/data-table';
import {Button} from '../../../components/workspace/hercules/original/components/ui/button';
import {Input} from '../../../components/workspace/hercules/original/components/ui/input';
import {NativeSelect} from '../../../components/workspace/hercules/original/components/ui/native-select';
import {StatusBadge} from '../../../components/workspace/WorkspaceUI';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';

const money = (value: number, currency = 'GBP') =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(Number.isFinite(value) ? value : 0);

const dateOnly = (value: string | null | undefined) => {
  if (!value) return 'Not set';
  const valueDate = new Date(value);
  return Number.isNaN(valueDate.getTime()) ? 'Not set' : valueDate.toLocaleDateString('en-GB');
};

const normalizedStatus = (status: string | null | undefined, paymentStatus: string | null | undefined) =>
  String(paymentStatus || status || 'unknown').trim().toLowerCase();

export default function FinanceStatementsPage() {
  const data = useCompanyWorkspaceData();
  const [statementType, setStatementType] = useState<'income'>('income');
  const [dateFilter, setDateFilter] = useState<'invoice_date' | 'due_date'>('invoice_date');
  const [counterparty, setCounterparty] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const counterparties = useMemo(
    () => [...new Set(data.invoices.map((invoice) => invoice.client_name?.trim()).filter((name): name is string => Boolean(name)))].sort((a, b) => a.localeCompare(b)),
    [data.invoices],
  );

  const rows = useMemo(() => {
    const from = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
    const to = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY;
    return data.invoices
      .filter((invoice) => counterparty === 'all' || (invoice.client_name?.trim() || 'Counterparty') === counterparty)
      .filter((invoice) => {
        const rawDate = dateFilter === 'due_date'
          ? invoice.due_date
          : invoice.invoice_date ?? invoice.created_at;
        const timestamp = rawDate ? new Date(rawDate).getTime() : Number.NaN;
        return Number.isFinite(timestamp) && timestamp >= from && timestamp <= to;
      })
      .sort((a, b) => {
        const aDate = dateFilter === 'due_date' ? a.due_date : a.invoice_date ?? a.created_at;
        const bDate = dateFilter === 'due_date' ? b.due_date : b.invoice_date ?? b.created_at;
        return String(aDate ?? '').localeCompare(String(bDate ?? ''));
      });
  }, [counterparty, data.invoices, dateFilter, fromDate, toDate]);

  const totals = useMemo(() => {
    const invoiced = rows.reduce((sum, invoice) => sum + Number(invoice.amount ?? 0), 0);
    const paid = rows
      .filter((invoice) => normalizedStatus(invoice.status, invoice.payment_status) === 'paid')
      .reduce((sum, invoice) => sum + Number(invoice.amount ?? 0), 0);
    return { invoiced, paid, outstanding: Math.max(0, invoiced - paid) };
  }, [rows]);

  const exportCsv = () => {
    const headers = ['Invoice', 'Job', 'Counterparty', 'Invoice date', 'Due date', 'Net', 'VAT', 'Gross', 'Currency', 'Invoice status', 'Payment status'];
    const quote = financeCsvCell;
    const records = rows.map((invoice) => [
      invoice.invoice_number ?? invoice.id,
      invoice.job_id ?? '',
      invoice.client_name ?? 'Counterparty',
      invoice.invoice_date ?? invoice.created_at ?? '',
      invoice.due_date ?? '',
      invoice.net_amount ?? '',
      invoice.vat_amount ?? '',
      invoice.amount ?? '',
      invoice.currency ?? 'GBP',
      invoice.status,
      invoice.payment_status ?? '',
    ]);
    const csv = '\uFEFF' + [headers, ...records].map((record) => record.map(quote).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'xdrive-income-statement.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const exportStatement = () => {
    const label = counterparty === 'all'
      ? 'all-counterparties'
      : counterparty.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const scopeLabel = counterparty === 'all' ? 'All counterparties' : counterparty;
    const dateLabel = [fromDate || 'start', toDate || 'today'].join(' to ');

    return downloadXlsx(
      `xdrive-statement-${label || 'counterparty'}.xlsx`,
      [
        {
          name: 'Summary',
          title: 'XDrive Logistics Statement Summary',
          subtitle: `${scopeLabel} · ${dateLabel}`,
          columns: [
            { header: 'Metric', key: 'metric', width: 28 },
            { header: 'Value', key: 'value', width: 24 },
          ],
          rows: [
            { metric: 'Counterparty scope', value: scopeLabel },
            { metric: 'Invoices', value: rows.length },
            { metric: 'Invoiced GBP', value: totals.invoiced },
            { metric: 'Paid GBP', value: totals.paid },
            { metric: 'Outstanding GBP', value: totals.outstanding },
          ],
        },
        {
          name: 'Statement',
          title: 'Invoice Statement',
          subtitle: `${scopeLabel} · ${dateLabel}`,
          columns: [
            { header: 'Invoice', key: 'invoice', width: 20 },
            { header: 'Job', key: 'job', width: 22 },
            { header: 'Counterparty', key: 'counterparty', width: 28 },
            { header: 'Invoice date', key: 'invoiceDate', width: 16, format: 'date' as const },
            { header: 'Due date', key: 'dueDate', width: 16, format: 'date' as const },
            { header: 'Amount', key: 'amount', width: 14, format: 'number' as const },
            { header: 'Currency', key: 'currency', width: 10 },
            { header: 'Status', key: 'status', width: 18 },
          ],
          rows: rows.map((invoice) => ({
            invoice: invoice.invoice_number ?? invoice.id,
            job: invoice.job_id ?? '',
            counterparty: invoice.client_name ?? 'Counterparty',
            invoiceDate: spreadsheetDate(invoice.invoice_date ?? invoice.created_at),
            dueDate: spreadsheetDate(invoice.due_date),
            amount: Number(invoice.amount ?? 0),
            currency: invoice.currency ?? 'GBP',
            status: normalizedStatus(invoice.status, invoice.payment_status),
          })),
        },
      ],
    );
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Finance / statements"
        title="Statements"
        description="Create a company-scoped invoice statement by counterparty and date range from the verified invoice register."
      />

      <Panel title="Statements" description="Generate an income statement from the verified Accounts Receivable register.">
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className="grid gap-2 text-sm font-medium">
            STATEMENT TYPE
            <NativeSelect className="w-full" value={statementType} onChange={(event) => setStatementType(event.target.value as 'income')}>
              <option value="income">Income Statement</option>
            </NativeSelect>
          </label>
          <label className="grid gap-2 text-sm font-medium">
            DATE FILTER
            <NativeSelect className="w-full" value={dateFilter} onChange={(event) => setDateFilter(event.target.value as 'invoice_date' | 'due_date')}>
              <option value="invoice_date">Invoice date</option>
              <option value="due_date">Due date</option>
            </NativeSelect>
          </label>
          <label className="grid gap-2 text-sm font-medium">
            COUNTERPARTY
            <NativeSelect className="w-full" value={counterparty} onChange={(event) => setCounterparty(event.target.value)}>
              <option value="all">All counterparties</option>
              {counterparties.map((name) => <option key={name} value={name}>{name}</option>)}
            </NativeSelect>
          </label>
          <label className="grid gap-2 text-sm font-medium">
            FROM
            <Input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            TO
            <Input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
          </label>
          <Button variant="secondary" onClick={() => { setStatementType('income'); setDateFilter('invoice_date'); setCounterparty('all'); setFromDate(''); setToDate(''); }}>Clear</Button>
          <Button variant="secondary" disabled={rows.length === 0} onClick={exportCsv}>Export CSV</Button>
          <Button disabled={rows.length === 0} onClick={() => void exportStatement()}>Generate</Button>
        </div>
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span><strong>{rows.length}</strong> invoice{rows.length === 1 ? '' : 's'} in statement</span>
        <span>Invoiced {money(totals.invoiced)} · Paid {money(totals.paid)} · Outstanding {money(totals.outstanding)}</span>
      </div>

      <Panel title="Statement register">
        <DataTable rows={rows} rowKey={invoice=>invoice.id} columns={[
          {key:'invoice',header:'Invoice',cell:invoice=><strong>{invoice.invoice_number??invoice.id.slice(0,8).toUpperCase()}</strong>},
          {key:'counterparty',header:'Counterparty',cell:invoice=>invoice.client_name??'Counterparty'},
          {key:'invoice_date',header:'Invoice date',cell:invoice=>dateOnly(invoice.invoice_date??invoice.created_at)},
          {key:'due',header:'Due',cell:invoice=>dateOnly(invoice.due_date)},
          {key:'amount',header:'Amount',cell:invoice=>money(Number(invoice.amount??0),invoice.currency??'GBP')},
          {key:'status',header:'Status',cell:invoice=><StatusBadge value={normalizedStatus(invoice.status,invoice.payment_status)}/>},
        ]} pageSize={12} boundaryControls emptyTitle={data.loading?'Loading statement data…':'No invoices match this statement'} emptyDescription="Adjust the counterparty or date range."/>
      </Panel>
    </PageContainer>
  );
}