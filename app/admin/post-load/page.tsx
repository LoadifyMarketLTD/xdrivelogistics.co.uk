'use client';

import { useAuth } from '../../components/AuthContext';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import HerculesPostLoad from '../../components/workspace/hercules/post-load';
import LoadPostingForm from '../../components/workspace/LoadPostingForm';
import { PageFrame, PageHeader } from '../../components/workspace/WorkspaceUI';

export default function AdminPostLoadPage() {
  const { user } = useAuth();
  if ((user?.workspaceRole ?? resolveWorkspaceRole(user)) === 'company_admin') return <HerculesPostLoad><LoadPostingForm key={(user?.id??'unknown')+':'+(user?.companyId??'unknown')} mode="admin" /></HerculesPostLoad>;
  return (
    <PageFrame>
      <PageHeader
        eyebrow="Fleet / carrier load"
        title="Post Load"
        description="Create a full transport request with customer, route, cargo, handling, documents and quote visibility in the live XDrive workflow."
      />
      <LoadPostingForm mode="admin" />
    </PageFrame>
  );
}
