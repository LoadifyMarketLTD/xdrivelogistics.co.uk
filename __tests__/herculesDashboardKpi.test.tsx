import { Truck } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import KpiCard from '../app/components/workspace/hercules/original/components/kpi-card';

describe('Original Hercules KPI card', () => {
  it('reports missing data as unavailable and keeps its context', () => {
    const html = renderToStaticMarkup(<KpiCard icon={Truck} label="Gross margin" value={null} hint="Revenue less cost" />);
    expect(html).toContain('Unavailable'); expect(html).toContain('Revenue less cost');
  });
  it('keeps actionable metrics navigable and preserves zero', () => {
    const html = renderToStaticMarkup(<KpiCard icon={Truck} label="Open loads" value="0" to="/admin/jobs" />);
    expect(html).toContain('href="/admin/jobs"'); expect(html).toContain('>0</span>');
  });
});
