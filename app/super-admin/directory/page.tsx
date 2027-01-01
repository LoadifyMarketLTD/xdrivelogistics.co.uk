import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { SUPER_ADMIN_WORKSPACE_DEFINITION } from '../_components/SuperAdminWorkspaceShell';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';

export default function SuperAdminDirectoryPage() {
  return <PageContainer>
    <PageHeader eyebrow="Super Admin directory" title="Explore all areas" description="Every Super Admin area and sub-area is visible here without hidden navigation." />
    <div className="grid gap-4 xl:grid-cols-2">{SUPER_ADMIN_WORKSPACE_DEFINITION.nav.map(group =>
      <Panel key={group.id} title={group.label} description={group.items.length + ' platform destinations'}>
        <ul className="divide-y">{group.items.map(item => <li key={item.id}><Link href={item.href} className="flex items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-primary hover:underline">{item.label}<ChevronRight className="size-4 shrink-0" aria-hidden="true" /></Link></li>)}</ul>
      </Panel>
    )}</div>
  </PageContainer>;
}
