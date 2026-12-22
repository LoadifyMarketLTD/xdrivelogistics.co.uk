'use client';

import type { ReactNode } from 'react';
import ConnectedHerculesWorkspace from '../components/workspace/hercules/connected-workspace';

export default function AdminPlatformShell({ children }: { children: ReactNode }) {
  return <ConnectedHerculesWorkspace companyAdminSidebar>{children}</ConnectedHerculesWorkspace>;
}
