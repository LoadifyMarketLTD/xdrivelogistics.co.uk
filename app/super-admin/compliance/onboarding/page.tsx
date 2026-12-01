'use client';

import ProtectedRoute from '@/app/components/ProtectedRoute';
import { SuperAdminPage, SuperAdminPageHeader } from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import OnboardingReviewQueue from '../documents/OnboardingReviewQueue';

export default function OnboardingApprovalsPage() {
  return (
    <ProtectedRoute allowedRoles={['owner']}>
      <SuperAdminPage>
        <SuperAdminPageHeader eyebrow="Compliance" title="Onboarding Approvals" description="Review submitted applicant dossiers, verify compliance readiness and make audited Platform Owner decisions." icon="OA" />
        <OnboardingReviewQueue />
      </SuperAdminPage>
    </ProtectedRoute>
  );
}
