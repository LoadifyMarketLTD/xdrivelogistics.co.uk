import Link from 'next/link';
import { SUPER_ADMIN_WORKSPACE_DEFINITION } from '../_components/SuperAdminWorkspaceShell';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';

export default function PlatformOverviewPage() {
  const platform = SUPER_ADMIN_WORKSPACE_DEFINITION.nav.find(group => group.id === 'platform');
  return <PageContainer>
    <PageHeader eyebrow="Platform" title="Platform Overview" description="Platform-wide governance destinations available to the Platform Owner." />
    <Panel title="Platform governance"><ul className="divide-y">{platform?.items.map(item => <li key={item.id}><Link href={item.href} className="flex items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-primary hover:underline">{item.label}<span>Open {item.label}</span></Link></li>)}</ul></Panel>
  </PageContainer>;
}
