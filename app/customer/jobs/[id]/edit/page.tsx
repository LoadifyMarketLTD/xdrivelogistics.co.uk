'use client';

import { use } from 'react';
import { useRouter } from 'next/navigation';
import JobOwnerEditForm from '../../../../components/workspace/JobOwnerEditForm';
import PageContainer from '../../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../../components/workspace/hercules/original/components/page-header';
import { Button } from '../../../../components/workspace/hercules/original/components/ui/button';
import '../../../../components/workspace/hercules/original/hercules-source-scoped.css';

export default function CustomerJobEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  return (
    <div className="hercules-original-surface"><PageContainer>
      <PageHeader
        eyebrow="Customer job"
        title="Edit Job"
        description="Update the customer-owned job from its Jobs / Bookings record. Saving changes preserves the current lifecycle status, award/allocation and existing operational history."
        actions={<Button variant="secondary" onClick={() => router.push(`/customer/jobs/${id}`)}>Back to job</Button>}
      />
      <JobOwnerEditForm jobId={id} mode="customer" />
    </PageContainer></div>
  );
}
