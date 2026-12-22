'use client';
import type { ReactNode } from 'react';
import { useAuth } from '../components/AuthContext';
import { resolveWorkspaceRole } from '../../lib/workspaceRole';
import ConnectedHerculesWorkspace from '../components/workspace/hercules/connected-workspace';
import DriverTopWorkspaceShell from './_components/DriverTopWorkspaceShell';

/** Every driver route renders inside the original Hercules shell; permissions stay in ProtectedRoute. */
export default function DriverMasterLayoutGate({children}:{children:ReactNode}){
 const {user}=useAuth();
 if(resolveWorkspaceRole(user)==='owner_driver')return <DriverTopWorkspaceShell>{children}</DriverTopWorkspaceShell>;
 return <ConnectedHerculesWorkspace>{children}</ConnectedHerculesWorkspace>;
}
