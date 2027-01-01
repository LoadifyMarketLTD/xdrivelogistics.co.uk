import type {ReactNode} from 'react';
import ProtectedRoute from '../components/ProtectedRoute';
import MobileDriverWorkspaceRedirect from './MobileDriverWorkspaceRedirect';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false}};
export default function RetiredWorkspaceRouteLayout({children}:{children:ReactNode}){return <ProtectedRoute allowedRoles={['driver','company_admin','company_staff']}><MobileDriverWorkspaceRedirect>{children}</MobileDriverWorkspaceRedirect></ProtectedRoute>;}
