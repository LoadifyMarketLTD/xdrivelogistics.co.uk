'use client';

import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import LoadPostingForm from '../../components/workspace/LoadPostingForm';
import { FreshHeader, FreshBottom } from '../FreshNavigation';

export default function FreshOwnerPostLoadPage() {
  const router = useRouter();
  return <ProtectedRoute allowedRoles={['driver']}>
    <FreshHeader title="Post Load" onBack={() => router.push('/driver-pwa-fresh/bookings')} />
    <main className="fresh-content" data-testid="pwa-post-load">
      <LoadPostingForm mode="owner" />
    </main>
    <FreshBottom active="bookings" />
  </ProtectedRoute>;
}
