'use client';

import ProtectedRoute from '../../components/ProtectedRoute';
import LoadPostingForm from '../../components/workspace/LoadPostingForm';
import HerculesPostLoad from '../../components/workspace/hercules/post-load';

/** Hercules Original 4179 posting interface connected to the existing authorised Owner Driver submission. */
export default function OwnerDriverPostLoadPage() {
  return <ProtectedRoute allowedRoles={['driver']}>
    <HerculesPostLoad><LoadPostingForm mode="owner" /></HerculesPostLoad>
  </ProtectedRoute>;
}