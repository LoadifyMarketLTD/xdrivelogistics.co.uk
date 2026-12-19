import type { ReactNode } from 'react';
import ProgressBar from './hercules/progress-bar';
import CompanyDashboardPanel from './CompanyDashboardPanel';

export default function CompanyDashboardLoadOverview({
  metrics, description,
}: {
  description?: string;
  metrics: { label: string; value: ReactNode }[];
}) {
  const verified = metrics.filter(metric => typeof metric.value === "number" && Number.isFinite(metric.value) && metric.value >= 0);
  const maximum = Math.max(1, ...verified.map(metric => Number(metric.value)));
  return <CompanyDashboardPanel panel="xd-overview" icon="▣" title={<>Load Overview <small>(Last 7 Days)</small></>}>
    {description && <p className="xd-dashboard-disclaimer">{description}</p>}
    <div className="xd-overview-metrics">
      {metrics.map(metric => <div key={metric.label}><small>{metric.label}</small><b>{metric.value}</b>{typeof metric.value === "number" && Number.isFinite(metric.value) && metric.value >= 0 && <ProgressBar value={metric.value / maximum * 100} className="mt-2 h-2" />}</div>)}
    </div>
  </CompanyDashboardPanel>;
}
