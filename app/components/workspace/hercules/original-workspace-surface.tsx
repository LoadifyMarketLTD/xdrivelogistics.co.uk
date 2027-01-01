'use client';
import { createContext, useContext, type ReactNode } from 'react';

// Presentation scope only: no identity, capabilities, or authorization.
const OriginalWorkspaceContext = createContext(false);
export function OriginalWorkspaceSurface({children}: {children: ReactNode}) {
  return <OriginalWorkspaceContext.Provider value={true}>{children}</OriginalWorkspaceContext.Provider>;
}
export function useOriginalWorkspaceSurface() {
  return useContext(OriginalWorkspaceContext);
}
