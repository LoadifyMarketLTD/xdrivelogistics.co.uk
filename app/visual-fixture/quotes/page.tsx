import { notFound } from 'next/navigation';
import CompanyExchangeQuotes from '../../components/workspace/CompanyExchangeQuotes';
import ConnectedHerculesWorkspace from '../../components/workspace/hercules/connected-workspace';
import { LOCAL_BIDS, LOCAL_FIXTURE_COMPANY_ID } from '../cx-local-fixtures';

const ENABLED = process.env.NODE_ENV !== 'production' && process.env.E2E_VISUAL_FIXTURE === 'true';

export default function QuotesVisualFixturePage() {
  if (!ENABLED) notFound();
  return (
    <div className="xdrive-workspace-visual xdrive-operational-top-workspace xdrive-workspace-measured xdrive-canonical-workspace xdrive-carrier-workspace">
      <ConnectedHerculesWorkspace forcedRole="company_admin" fixtureCompanyName="XDrive Carrier - Local Quotes">
        <CompanyExchangeQuotes fixtureData={{ companyId: LOCAL_FIXTURE_COMPANY_ID, bids: LOCAL_BIDS }} />
      </ConnectedHerculesWorkspace>
    </div>
  );
}
