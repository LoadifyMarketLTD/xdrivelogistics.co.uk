import type {ReactNode} from 'react';
import ProtectedRoute from '../components/ProtectedRoute';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false}};
export default function RetiredWorkspaceRouteLayout({children}:{children:ReactNode}){return <ProtectedRoute allowedRoles={['customer']}>{children}</ProtectedRoute>;}
