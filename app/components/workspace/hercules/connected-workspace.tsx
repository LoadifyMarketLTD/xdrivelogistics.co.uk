'use client';

import type { ReactNode } from 'react';
import CompanyFleetNavigation from '../CompanyFleetNavigation';
import { fleetHubGroupId } from '../companyFleetNavigationModel';
import OperationalPostcodeAreaResolver from '../OperationalPostcodeAreaResolver';
import WorkspaceRestrictionBanner from '../WorkspaceRestrictionBanner';
import { useWorkspaceBinding, type WorkspaceBindingOptions } from '../useWorkspaceBinding';
import HerculesWorkspaceShell from './workspace-shell';

export default function ConnectedHerculesWorkspace({ children, ...options }: WorkspaceBindingOptions & { children: ReactNode }) {
  const { shell, hydrated, carrierNavigation, showFleetNavigation } = useWorkspaceBinding(options);
  return (
    <HerculesWorkspaceShell {...shell} hydrated={hydrated} carrierNavigation={carrierNavigation}>
      <WorkspaceRestrictionBanner role={shell.role} />
      <OperationalPostcodeAreaResolver />
      {showFleetNavigation && <CompanyFleetNavigation group={shell.groups.find(group => group.id === fleetHubGroupId)} />}
      {children}
    </HerculesWorkspaceShell>
  );
}
