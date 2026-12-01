'use client';

import ProtectedRoute from '@/app/components/ProtectedRoute';
import { SuperAdminPage, SuperAdminPageHeader } from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import OnboardingRecoveryQueue from '../documents/OnboardingRecoveryQueue';

export default function OnboardingRecoveryPage() {
  return (
    <ProtectedRoute allowedRoles={['owner']}>
      <SuperAdminPage>
        <SuperAdminPageHeader eyebrow="Compliance" title="Onboarding Recovery" description="Review incomplete applications and request missing information without changing applicant progress." icon="OR" />
        <OnboardingRecoveryQueue />
      </SuperAdminPage>
    </ProtectedRoute>
  );
}
