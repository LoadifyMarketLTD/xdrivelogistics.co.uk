'use client';
import ProtectedRoute from '../../components/ProtectedRoute';
import ActionCentrePage from '../../components/workspace/ActionCentrePage';
export default function DriverActionCentrePage(){
  return <ProtectedRoute allowedRoles={['driver']}><ActionCentrePage role="driver"/></ProtectedRoute>;
}
