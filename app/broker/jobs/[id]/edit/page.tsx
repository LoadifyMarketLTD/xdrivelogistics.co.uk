'use client';

import { use } from 'react';
import { useRouter } from 'next/navigation';
import JobOwnerEditForm from '../../../../components/workspace/JobOwnerEditForm';
import PageContainer from '../../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../../components/workspace/hercules/original/components/page-header';
import { Button } from '../../../../components/workspace/hercules/original/components/ui/button';
import '../../../../components/workspace/hercules/original/hercules-source-scoped.css';

export default function BrokerJobEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  return (
    <div className="hercules-original-surface"><PageContainer>
      <PageHeader
        eyebrow="Broker load"
        title="Edit Job"
        description="Correct the load owned by your company at any lifecycle stage. Saving preserves the current award, allocation, execution state and existing operational history."
        actions={<Button variant="secondary" onClick={() => router.push(`/broker/jobs?job=${encodeURIComponent(id)}`)}>Back to job</Button>}
      />
      <JobOwnerEditForm jobId={id} mode="broker" />
    </PageContainer></div>
  );
}
