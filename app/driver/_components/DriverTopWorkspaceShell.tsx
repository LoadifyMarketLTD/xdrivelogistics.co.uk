'use client';

import type { ReactNode } from 'react';

import ConnectedHerculesWorkspace from '../../components/workspace/hercules/connected-workspace';
import { useDriverAvailabilityPresencePublisher } from '../../hooks/useDriverAvailabilityPresencePublisher';

/**
 * Driver and Owner Driver use the canonical operational workspace shell.
 * Role resolution remains inside ConnectedHerculesWorkspace so employed-driver and
 * owner-driver capabilities produce different menus without a second navbar.
 */
export default function DriverTopWorkspaceShell({ children }: { children: ReactNode }) {
  useDriverAvailabilityPresencePublisher();
  return <ConnectedHerculesWorkspace>{children}</ConnectedHerculesWorkspace>;
}
