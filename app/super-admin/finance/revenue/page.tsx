'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import { SuperAdminPage, SuperAdminPageHeader, SuperAdminUnavailableState } from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import { ChartNoAxesCombined } from 'lucide-react';
import { Button as OriginalButton } from "../../../components/workspace/hercules/original/components/ui/button";

const THEME = {
  pageBg: '#F4F6F8', cardBg: '#FFFFFF', cardBorder: '#E5E7EB', text: '#1A1F2B',
  heading: '#0B2F6B', blue: '#1D57D8', muted: '#4B5563', accent: '#F5A300', green: '#1F7A3D', red: '#C62828',
} as const;
const REQUEST_TIMEOUT_MS = 15_000;

type RevenueSummary = {
  totalRevenue: number;
  totalInvoiced: number;
  paymentStatusRate: number;
  paidInvoices: number;
  totalInvoices: number;
  unpaidAmount: number;
};
type MonthlyRevenue = { month: string; amount: number };
type RevenuePayload = { refreshedAt: string; currency: string; summary: RevenueSummary; monthlyRevenue: MonthlyRevenue[] };

const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
const isRevenuePayload = (value: unknown): value is RevenuePayload => {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  const summary = row.summary as Record<string, unknown> | undefined;
  if (typeof row.refreshedAt !== 'string' || typeof row.currency !== 'string' || !Array.isArray(row.monthlyRevenue) || !summary) return false;
  return ['totalRevenue', 'totalInvoiced', 'paymentStatusRate', 'paidInvoices', 'totalInvoices', 'unpaidAmount'].every((key) => finite(summary[key]));
};

export default function Page() {
  const [payload, setPayload] = useState<RevenuePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const generationRef = useRef(0);

  const load = useCallback(async () => {
    const generation = ++generationRef.current;
    setLoading(true); setError(null); setPayload(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const auth = await getAuthHeader();
      if (generation !== generationRef.current) return;
      if (!auth) { setError('No active Platform Owner session.'); return; }
      const res = await fetch('/api/super-admin/finance?section=revenue', {
        headers: { Authorization: auth }, signal: controller.signal, cache: 'no-store',
      });
      const body = await res.json().catch(() => ({}));
      if (generation !== generationRef.current) return;
      if (!res.ok) { setError((body as { error?: string }).error ?? `Financial reporting unavailable (${res.status}).`); return; }
      if (!isRevenuePayload(body)) { setError('Financial reporting returned an incomplete snapshot. No monetary values were inferred.'); return; }
      setPayload(body);
    } catch (cause) {
      if (generation !== generationRef.current) return;
      setError(cause instanceof DOMException && cause.name === 'AbortError'
        ? 'Financial reporting timed out. No stale values are being shown.'
        : 'Financial reporting service is currently unavailable.');
    } finally {
      window.clearTimeout(timeout);
      if (generation === generationRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); return () => { generationRef.current += 1; }; }, [load]);

  const summary = payload?.summary ?? null;
  const monthly = payload?.monthlyRevenue ?? [];
  const maxAmount = monthly.length > 0 ? Math.max(...monthly.map((item) => item.amount)) : 1;
  const money = (value: number) => {
    try {
      return new Intl.NumberFormat('en-GB', { style: 'currency', currency: payload?.currency || 'GBP', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
    } catch {
      return `${payload?.currency || 'GBP'} ${value.toFixed(2)}`;
    }
  };

  return (
    <ProtectedRoute allowedRoles={['owner']}>
      <SuperAdminPage>
        <SuperAdminPageHeader eyebrow="Finance" title="Financial Reporting" description="Verified issued invoices, paid value and settlements. Currencies are reported separately." icon={<ChartNoAxesCombined aria-hidden="true" />}
          meta={payload ? `Verified ${new Date(payload.refreshedAt).toLocaleString('en-GB')} · ${payload.currency}` : undefined}
          actions={<OriginalButton size="lg" variant="secondary" type="button" onClick={() => void load()} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</OriginalButton>} />

        {error && <SuperAdminUnavailableState title="Financial reporting unavailable" description={error} />}

        {!error && loading && <div style={{ color: THEME.muted, padding: '18px', textAlign: 'center', fontSize: 14, lineHeight: "20px", fontWeight: 400 }}>Loading verified finance…</div>}

        {!error && !loading && summary && <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))', gap: '12px', marginBottom: '12px' }}>
            {[
              { label: 'Recorded Paid Amount', value: money(summary.totalRevenue), highlight: true },
              { label: 'Issued Invoice Value', value: money(summary.totalInvoiced) },
              { label: 'Outstanding', value: money(summary.unpaidAmount) },
              { label: 'Payment Status Rate', value: `${summary.paymentStatusRate}%`, highlight: summary.paymentStatusRate >= 80 },
              { label: 'Paid Invoices', value: `${summary.paidInvoices} / ${summary.totalInvoices}` },
            ].map((item) => (
              <div key={item.label} style={{ background: THEME.cardBg, border: `1px solid ${item.highlight ? '#1F7A3D' : '#E5E7EB'}`, borderLeft: `4px solid ${item.highlight ? THEME.green : THEME.blue}`, borderRadius: '12px', minHeight: 105, padding: '15px 16px', boxShadow: '0 5px 17px rgba(14,45,91,.055)' }}>
                <div style={{ color: item.highlight ? THEME.green : THEME.heading, fontSize: item.label.includes('Amount') || item.label.includes('Value') || item.label === 'Outstanding' ? 24 : 32, lineHeight: item.label.includes('Amount') || item.label.includes('Value') || item.label === 'Outstanding' ? "32px" : "40px", fontWeight: item.label.includes('Amount') || item.label.includes('Value') || item.label === 'Outstanding' ? 600 : 600, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{item.value}</div>
                <div style={{ color: THEME.muted, fontSize: 14, lineHeight: "20px", fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: '2px' }}>{item.label}</div>
              </div>
            ))}
          </div>

          {monthly.length > 0 ? (
            <section style={{ backgroundColor: THEME.cardBg, border: `1px solid #E5E7EB`, borderRadius: '12px', padding: '17px', boxShadow: '0 6px 20px rgba(14,45,91,.055)' }}>
              <h2 style={{ color: THEME.heading, fontSize: 14, lineHeight: "20px", fontWeight: 600, margin: '0 0 12px' }}>Monthly Paid Invoice Value</h2>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', height: '160px', padding: '0 4px', overflowX: 'auto' }}>
                {monthly.slice().reverse().map((item) => {
                  const pct = maxAmount > 0 ? (item.amount / maxAmount) * 100 : 0;
                  return <div key={item.month} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', minWidth: '80px', height: '100%', justifyContent: 'flex-end' }}>
                    <div style={{ width: '100%', maxWidth: '42px', backgroundColor: THEME.blue, borderRadius: '3px 3px 0 0', height: `${Math.max(pct, 2)}%`, minHeight: '3px' }} title={money(item.amount)} />
                    <div style={{ color: THEME.muted, fontSize: 12, lineHeight: "16px", fontWeight: 400, textAlign: 'center', overflowWrap: 'anywhere', width: '100%' }}>{item.month}</div>
                  </div>;
                })}
              </div>
            </section>
          ) : (
            <div style={{ border: `1px solid ${THEME.cardBorder}`, borderRadius: '4px', backgroundColor: THEME.cardBg, minHeight: '88px', display: 'grid', placeItems: 'center', color: THEME.muted, fontSize: 14, lineHeight: "20px", fontWeight: 400 }}>No paid invoice records are available.</div>
          )}
        </>}
      </SuperAdminPage>
    </ProtectedRoute>
  );
}
