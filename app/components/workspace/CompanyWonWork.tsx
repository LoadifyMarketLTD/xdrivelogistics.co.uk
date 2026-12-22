'use client';
import HerculesWonWork from './hercules/won-work';
import { money, routeLabel, useCompanyMarketplaceController, when } from './useCompanyMarketplaceController';

/** Marketplace awards of the active company, shared by every permitted company role. */
export default function CompanyWonWork() {
  const { hasSupabaseSession, companyId, won, wonLoadedFor, total, generatedAt, loading, error, notice, loadListTab } = useCompanyMarketplaceController({ initialTab: 'won' });
  const available = Boolean(companyId) && wonLoadedFor === companyId && Boolean(generatedAt) && !loading && !error && total === won.length;
  return <>
    {error ? <p role="alert">{error}</p> : null}
    {notice ? <p role="status">{notice}</p> : null}
    {!companyId && hasSupabaseSession ? <p role="status">Resolving your active company workspace…</p> : null}
    <HerculesWonWork rows={won} available={available} loading={loading} onRefresh={() => void loadListTab('won')} routeLabel={routeLabel} when={when} money={money} />
  </>;
}
