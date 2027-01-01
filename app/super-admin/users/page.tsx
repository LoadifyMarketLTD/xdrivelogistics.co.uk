import Link from 'next/link';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
const DESTINATIONS = [
  { href: '/super-admin/users/company-owners', label: 'Company Owners', description: 'Company-level owners and the businesses they administer.' },
  { href: '/super-admin/users/customers', label: 'Customers', description: 'Customer identities and company context.' },
  { href: '/super-admin/users/dispatchers', label: 'Dispatchers', description: 'Operational dispatch users across member companies.' },
  { href: '/super-admin/users/drivers', label: 'Drivers', description: 'Driver identities, access and operational availability.' },
  { href: '/super-admin/users/platform-admins', label: 'Platform Administrators', description: 'Authoritative Platform Owner registry.' },
  { href: '/super-admin/settings/roles-permissions', label: 'Roles & Permissions', description: 'Read-only canonical role and capability matrix.' },
];


export default function Page() {
  return <PageContainer>
    <PageHeader eyebrow="Platform" title="Users & Access" description="Identity oversight is kept separate from the read-only Roles & Permissions authority matrix." />
    <Panel title="Identity and access"><ul className="divide-y">{DESTINATIONS.map(item => <li key={item.href}><Link href={item.href} className="block px-4 py-3 hover:bg-muted/50"><span className="text-sm font-semibold text-primary">{item.label}</span><p className="text-sm text-muted-foreground">{item.description}</p></Link></li>)}</ul></Panel>
  </PageContainer>;
}
