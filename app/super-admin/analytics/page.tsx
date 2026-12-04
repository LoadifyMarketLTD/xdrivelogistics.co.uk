'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import { SuperAdminMetricCard, SuperAdminMetricGrid, SuperAdminPage, SuperAdminPageHeader } from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import { ChartNoAxesCombined } from 'lucide-react';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';

const X = {
  navy: '#0B2F6B', blue: '#1D57D8', orange: '#F5A300', white: '#FFFFFF', charcoal: '#1A1F2B',
  light: '#F4F6F8', border: '#E5E7EB', muted: '#4B5563', success: '#1F7A3D', danger: '#C62828',
} as const;
const REQUEST_TIMEOUT_MS = 12_000;

type Kpis = {
  totalCompanies: number; activeCompanies: number; totalDrivers: number; totalJobs: number;
  deliveredJobs: number; activeJobs: number; openJobs: number; totalQuotes: number; totalBids: number;
  totalInvoiced: number; totalRevenue: number; paymentStatusRate: number; deliveryRate: number;
};
type WeeklyJob = { week: string; count: number };
type AnalyticsPayload = { refreshedAt?: string; currency?: string; kpis?: Partial<Kpis>; weeklyJobs?: unknown; error?: string };

const KPI_KEYS: Array<keyof Kpis> = [
  'totalCompanies', 'activeCompanies', 'totalDrivers', 'totalJobs', 'deliveredJobs', 'activeJobs', 'openJobs',
  'totalQuotes', 'totalBids', 'totalInvoiced', 'totalRevenue', 'paymentStatusRate', 'deliveryRate',
];
const isKpis = (value: unknown): value is Kpis => {
  if (!value || typeof value !== 'object') return false;
  return KPI_KEYS.every((key) => typeof (value as Record<string, unknown>)[key] === 'number' && Number.isFinite((value as Record<string, number>)[key]));
};
const isWeeklyJobs = (value: unknown): value is WeeklyJob[] => Array.isArray(value) && value.every((row) =>
  Boolean(row) && typeof row === 'object' && typeof (row as Record<string, unknown>).week === 'string'
  && typeof (row as Record<string, unknown>).count === 'number' && Number.isFinite((row as Record<string, number>).count));

export default function Page() {
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [weekly, setWeekly] = useState<WeeklyJob[]>([]);
  const [currency, setCurrency] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshedAt, setRefreshedAt] = useState<string | null>(null);
  const generationRef = useRef(0);

  const load = useCallback(async () => {
    const generation = ++generationRef.current;
    setLoading(true); setError(null); setKpis(null); setWeekly([]); setCurrency(null); setRefreshedAt(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const auth = await getAuthHeader();
      if (generation !== generationRef.current) return;
      if (!auth) { setError('No active Platform Owner session.'); return; }
      const res = await fetch('/api/super-admin/platform?section=analytics', {
        headers: { Authorization: auth }, signal: controller.signal, cache: 'no-store',
      });
      const body = await res.json().catch(() => ({})) as AnalyticsPayload;
      if (generation !== generationRef.current) return;
      if (!res.ok) { setError(body.error ?? `Platform analytics is unavailable (${res.status}).`); return; }
      if (!isKpis(body.kpis) || !isWeeklyJobs(body.weeklyJobs) || typeof body.currency !== 'string' || !body.currency.trim()) {
        setError('Platform analytics returned an incomplete snapshot. No KPI values were inferred.');
        return;
      }
      setKpis(body.kpis);
      setWeekly(body.weeklyJobs);
      setCurrency(body.currency.trim().toUpperCase());
      setRefreshedAt(typeof body.refreshedAt === 'string' ? body.refreshedAt : null);
    } catch (err) {
      if (generation !== generationRef.current) return;
      setError(err instanceof DOMException && err.name === 'AbortError'
        ? 'Platform analytics timed out. No stale or zero values are being shown.'
        : 'Platform analytics is temporarily unavailable.');
    } finally {
      window.clearTimeout(timeout);
      if (generation === generationRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); return () => { generationRef.current += 1; }; }, [load]);

  const money = useCallback((value: number) => {
    const code = currency ?? 'GBP';
    try {
      return new Intl.NumberFormat('en-GB', { style: 'currency', currency: code, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
    } catch {
      return `${code} ${value.toFixed(2)}`;
    }
  }, [currency]);

  const maxJobs = weekly.length > 0 ? Math.max(...weekly.map((week) => week.count), 1) : 1;
  const primary = useMemo(() => kpis ? [
    { label: 'Active companies', value: kpis.activeCompanies.toLocaleString(), note: `${kpis.totalCompanies.toLocaleString()} registered` },
    { label: 'Open jobs', value: kpis.openJobs.toLocaleString(), note: `${kpis.totalJobs.toLocaleString()} total jobs` },
    { label: 'Delivered jobs', value: kpis.deliveredJobs.toLocaleString(), note: `${kpis.deliveryRate}% delivery rate` },
    { label: 'Drivers', value: kpis.totalDrivers.toLocaleString(), note: 'Platform driver accounts' },
    { label: 'Recorded paid', value: money(kpis.totalRevenue), note: `${kpis.paymentStatusRate}% payment status rate` },
    { label: 'Issued invoice value', value: money(kpis.totalInvoiced), note: `${currency ?? '—'} verified currency` },
  ] : [], [currency, kpis, money]);

  return (
    <ProtectedRoute allowedRoles={['owner']}>
      <SuperAdminPage>
        <SuperAdminPageHeader eyebrow="Command" title="Platform Analytics" description="Cross-platform performance, finance and operational trends. Invoice currencies are reported separately." icon={<ChartNoAxesCombined aria-hidden="true" />}
          meta={refreshedAt ? `Verified snapshot ${new Date(refreshedAt).toLocaleString('en-GB')}${currency ? ` · ${currency}` : ''}` : undefined}
          actions={<button type="button" onClick={() => void load()} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>} />

        {error && <div role="alert" data-testid="analytics-unavailable" style={{ marginBottom: '12px', border: '1px solid #C62828', borderLeft: `4px solid ${X.danger}`, borderRadius: '4px', background: X.white, padding: '10px 12px', color: X.danger, font: 'var(--sa-type-body-primary)' }}><strong>Analytics unavailable.</strong> {error}</div>}

        {!error && <>
          <section style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
              <h2 style={{ margin: 0, color: X.navy, font: 'var(--sa-type-section-title)' }}>Platform summary</h2>
              <span style={{ color: X.muted, font: 'var(--sa-type-body-secondary)' }}>Primary KPIs only</span>
            </div>
            <SuperAdminMetricGrid>
              {(loading ? Array.from({ length: 6 }, (_, i) => ({ label: `Loading ${i + 1}`, value: '—', note: 'Loading verified snapshot…' })) : primary).map((card) => (
                <SuperAdminMetricCard key={card.label} label={card.label} value={card.value} note={card.note} valueKind={card.label === 'Recorded paid' || card.label === 'Issued invoice value' ? 'financial' : 'count'} />
              ))}
            </SuperAdminMetricGrid>
          </section>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '12px', alignItems: 'stretch' }}>
            <section style={{ border: `1px solid ${X.border}`, borderRadius: '4px', background: X.white, overflow: 'hidden' }}>
              <div style={{ minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '0 12px', borderBottom: `1px solid ${X.border}` }}>
                <h2 style={{ margin: 0, color: X.navy, font: 'var(--sa-type-section-title)' }}>Jobs created · last 30 days</h2><span style={{ color: X.muted, font: 'var(--sa-type-body-secondary)' }}>By week start</span>
              </div>
              <div style={{ minHeight: '210px', padding: '16px 12px 12px', display: 'flex', alignItems: 'flex-end' }}>
                {loading ? <div style={{ width: '100%', textAlign: 'center', color: X.muted, font: 'var(--sa-type-body-primary)' }}>Loading verified trend…</div> : weekly.length === 0 ? <div style={{ width: '100%', textAlign: 'center', color: X.muted, font: 'var(--sa-type-body-primary)' }}>No job activity was recorded for this period.</div> : (
                  <div style={{ width: '100%', height: '170px', display: 'flex', alignItems: 'flex-end', gap: '12px' }}>
                    {weekly.map((week) => { const pct = Math.max((week.count / maxJobs) * 100, 4); return <div key={week.week} style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: '5px' }}><span style={{ color: X.navy, font: 'var(--sa-type-table-value-emphasis)' }}>{week.count}</span><div title={`${week.week}: ${week.count} jobs`} style={{ width: '100%', maxWidth: '76px', height: `${pct}%`, minHeight: '6px', borderRadius: '3px 3px 0 0', background: X.blue }} /><span style={{ color: X.muted, font: 'var(--sa-type-metadata)', textAlign: 'center' }}>{week.week}</span></div>; })}
                  </div>
                )}
              </div>
            </section>

            <section style={{ border: `1px solid ${X.border}`, borderRadius: '4px', background: X.white, overflow: 'hidden' }}>
              <div style={{ minHeight: '44px', display: 'flex', alignItems: 'center', padding: '0 12px', borderBottom: `1px solid ${X.border}` }}><h2 style={{ margin: 0, color: X.navy, font: 'var(--sa-type-section-title)' }}>Commercial activity</h2></div>
              <div style={{ display: 'grid', gap: 0 }}>
                {(loading || !kpis ? [['Quotes', '—'], ['Bids', '—'], ['Delivery rate', '—'], ['Payment status rate', '—']] : [
                  ['Quotes', kpis.totalQuotes], ['Bids', kpis.totalBids], ['Delivery rate', `${kpis.deliveryRate}%`], ['Payment status rate', `${kpis.paymentStatusRate}%`],
                ]).map(([label, value], index) => <div key={String(label)} style={{ minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '0 12px', borderBottom: index < 3 ? `1px solid ${X.border}` : undefined }}><span style={{ color: X.muted, font: 'var(--sa-type-body-secondary)' }}>{label}</span><strong style={{ color: X.navy, font: 'var(--sa-type-table-value-emphasis)' }}>{value}</strong></div>)}
              </div>
            </section>
          </div>
        </>}
      </SuperAdminPage>
    </ProtectedRoute>
  );
}
