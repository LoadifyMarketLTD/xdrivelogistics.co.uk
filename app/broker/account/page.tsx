'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import DataTable, { type Column } from '../../components/workspace/hercules/original/components/data-table';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import TableToolbar from '../../components/workspace/hercules/original/components/table-toolbar';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { Textarea } from '../../components/workspace/hercules/original/components/ui/textarea';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';

type AccountSection = 'settings' | 'team' | 'legal';

const sections: Array<{
  id: AccountSection;
  label: string;
  description: string;
}> = [
  {
    id: 'settings',
    label: 'Company Settings',
    description: 'Company profile and broker workspace configuration.',
  },
  {
    id: 'team',
    label: 'Team',
    description: 'Broker users and company membership administration.',
  },
  {
    id: 'legal',
    label: 'Legal & Agreements',
    description: 'Accepted terms, versions and immutable legal evidence history.',
  },
];

export default function BrokerAccountPage() {
  const router = useRouter();
  const [section, setSection] = useState<AccountSection>('settings');
  const active = sections.find((item) => item.id === section) ?? sections[0];

  const openSection = () => {
    if (section === 'settings') return router.push('/broker/settings');
    if (section === 'team') return router.push('/broker/team');
    return router.push('/broker/account/legal-agreements');
  };

  return <div className="hercules-original-surface"><PageContainer>
      <PageHeader eyebrow="Broker administration" title="Account" description="Company administration and account tools."/>
      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Panel title="Account sections" bodyClassName="space-y-2 p-4">
          {sections.map(item=><Button key={item.id} variant={item.id===section?'default':'secondary'} className="w-full justify-start" aria-pressed={item.id===section} onClick={()=>setSection(item.id)}>{item.label}</Button>)}
        </Panel>
        <Panel title={active.label} description={active.description} bodyClassName="space-y-3 p-4">
          <p className="text-sm text-muted-foreground">{section==='settings'?'Open the existing company configuration.':section==='team'?'Open the existing company membership workflow.':'Review accepted contractual terms, versions and immutable legal evidence history.'}</p>
          <Button onClick={openSection}>Open {section==='settings'?'settings':section==='team'?'team':'Legal & Agreements'}</Button>
        </Panel>
      </div>
  </PageContainer></div>;
}