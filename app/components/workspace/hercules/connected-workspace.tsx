'use client';

import type { ReactNode } from 'react';
import CompanyFleetNavigation from '../CompanyFleetNavigation';
import { fleetHubGroupId } from '../companyFleetNavigationModel';
import OperationalPostcodeAreaResolver from '../OperationalPostcodeAreaResolver';
import WorkspaceRestrictionBanner from '../WorkspaceRestrictionBanner';
import { useWorkspaceBinding, type WorkspaceBindingOptions } from '../useWorkspaceBinding';
import HerculesWorkspaceShell from './workspace-shell';

export default function ConnectedHerculesWorkspace({ children, ...options }: WorkspaceBindingOptions & { children: ReactNode }) {
  const { shell, hydrated, carrierNavigation, driverSurface, showFleetNavigation } = useWorkspaceBinding(options);

  return (
    <HerculesWorkspaceShell {...shell}>
      <div
        className={`top-workspace-shell${driverSurface ? ' driver-prototype-port' : ''}`}
        data-workspace-role={shell.role}
        data-hercules-workspace-shell="true"
        data-hercules-original-sidebar-shell="true"
        data-hydrated={hydrated ? 'true' : 'false'}
        data-role-ready={shell.ready ? 'true' : 'false'}
        data-carrier-nav={carrierNavigation ? 'true' : undefined}
      >
        <WorkspaceRestrictionBanner role={shell.role} />
        <OperationalPostcodeAreaResolver />
        <main className="top-workspace-shell__content">
          {showFleetNavigation && <CompanyFleetNavigation group={shell.groups.find(group => group.id === fleetHubGroupId)} />}
          {children}
        </main>
      </div>
    </HerculesWorkspaceShell>
  );
}
