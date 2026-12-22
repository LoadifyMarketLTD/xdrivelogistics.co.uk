import { notFound } from 'next/navigation';
import CompanyAdminMarketplace from '../../components/workspace/CompanyAdminMarketplace';
import ConnectedHerculesWorkspace from '../../components/workspace/hercules/connected-workspace';
import { LOCAL_FIXTURE_COMPANY_ID, LOCAL_LOADS, LOCAL_QUOTE_VEHICLES } from '../cx-local-fixtures';

const ENABLED = process.env.NODE_ENV !== 'production' && process.env.E2E_VISUAL_FIXTURE === 'true';

export default function LoadsVisualFixturePage() {
  if (!ENABLED) notFound();
  return (
    <div className="xdrive-workspace-visual xdrive-operational-top-workspace xdrive-workspace-measured xdrive-canonical-workspace xdrive-carrier-workspace">
      <ConnectedHerculesWorkspace companyAdminSidebar fixtureHerculesSidebar forcedRole="company_admin" fixtureCompanyName="XDrive Carrier - Local Loads">
        <CompanyAdminMarketplace fixtureData={{ companyId: LOCAL_FIXTURE_COMPANY_ID, loads: LOCAL_LOADS, vehicles: LOCAL_QUOTE_VEHICLES }} />
      </ConnectedHerculesWorkspace>
    </div>
  );
}
