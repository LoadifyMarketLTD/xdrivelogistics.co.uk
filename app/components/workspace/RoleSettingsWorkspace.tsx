'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { resolveActiveCompanyId } from '../../../lib/activeCompany';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import { useAuth } from '../AuthContext';
import CompanyDepartmentsPanel from './CompanyDepartmentsPanel';
import CompanyFinanceSettingsPanel from './CompanyFinanceSettingsPanel';
import CompanyOperationsSettingsPanel from './CompanyOperationsSettingsPanel';
import CompanyBlockedMembersPanel from './CompanyBlockedMembersPanel';
import MfaSecurityPanel from './MfaSecurityPanel';
import NotificationPreferencesPanel from './NotificationPreferencesPanel';
import { usePrivateNetworkGroups } from './usePrivateNetworkGroups';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import PageContainer from './hercules/original/components/page-container';
import PageHeader from './hercules/original/components/page-header';
import Panel from './hercules/original/components/panel';
import ProgressBar from './hercules/original/components/progress-bar';
import StatusBadge from './hercules/original/components/status-badge';
import { Button } from './hercules/original/components/ui/button';
import { Input } from './hercules/original/components/ui/input';
import { Label } from './hercules/original/components/ui/label';
import { Textarea } from './hercules/original/components/ui/textarea';
import { cn } from './hercules/original/lib/utils';
import SettingsOverview from './hercules/original/routes/_app/settings';
import LoadAlertSettings from './hercules/original/routes/_app/-components/load-alert-settings';
import './hercules/original/hercules-source-scoped.css';

type RoleMode = 'customer' | 'broker' | 'driver' | 'owner' | 'carrier' | 'fleet' | 'dispatcher' | 'finance' | 'compliance' | 'viewer';
type Section = 'overview' | 'profile' | 'company' | 'operations' | 'blocked' | 'finance' | 'security' | 'departments';

type CompanyRow = {
  id: string;
  name: string | null;
  legal_name: string | null;
  trading_name: string | null;
  company_number: string | null;
  xd_id: string | null;
  vat_number: string | null;
  email: string | null;
  phone: string | null;
  contact_name: string | null;
  website: string | null;
  description: string | null;
  international_work_approved: boolean | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  postcode: string | null;
  country: string | null;
  status: string | null;
  company_type: string | null;
};

type ProfileRow = {
  user_id: string;
  full_name: string | null;
  phone: string | null;
  xd_id: string | null;
  role: string | null;
  status: string | null;
};

const ROLE_LABEL: Record<RoleMode, string> = {
  customer: 'Customer / Shipper',
  broker: 'Broker',
  driver: 'Driver',
  owner: 'Owner Driver',
  carrier: 'Carrier / Company',
  fleet: 'Fleet Manager',
  dispatcher: 'Dispatcher',
  finance: 'Finance',
  compliance: 'Compliance',
  viewer: 'Viewer',
};

const routeMap: Record<RoleMode, {
  team?: string;
  vehicles?: string;
  documents?: string;
  notifications?: string;
  audit?: string;
  legal?: string;
  finance?: string;
  billing?: string;
  support?: string;
}> = {
  customer: {
    team: '/customer/team',
    documents: '/customer/documents',
    notifications: '/customer/notifications',
    audit: '/customer/event-log',
    legal: '/customer/account/legal-agreements',
    finance: '/customer/invoices',
    billing: '/customer/settings/billing',
    support: '/customer/support',
  },
  driver: {
    documents: '/driver/documents',
    notifications: '/driver/notifications',
    audit: '/driver/event-log',
    legal: '/driver/account/legal-agreements',
    finance: '/driver/finance',
    support: '/driver/support',
  },
  broker: {
    team: '/broker/team',
    documents: '/broker/pod-review',
    notifications: '/broker/notifications',
    audit: '/broker/event-log',
    legal: '/broker/account/legal-agreements',
    finance: '/broker/finance',
    billing: '/broker/settings/billing',
    support: '/broker/support',
  },
  owner: {
    vehicles: '/driver/vehicles',
    documents: '/driver/documents',
    notifications: '/driver/notifications',
    audit: '/driver/event-log',
    legal: '/driver/account/legal-agreements',
    finance: '/driver/finance',
    billing: '/driver/settings/billing',
    support: '/driver/support',
  },
  carrier: {
    team: '/admin/team',
    vehicles: '/admin/fleet/vehicles',
    documents: '/admin/documents',
    notifications: '/admin/notifications',
    audit: '/admin/event-log',
    legal: '/admin/settings/legal-agreements',
    finance: '/admin/invoices',
    billing: '/admin/settings/billing',
    support: '/admin/support',
  },
  fleet: {
    vehicles: '/admin/fleet/vehicles',
    documents: '/admin/documents',
    notifications: '/admin/notifications',
    audit: '/admin/event-log',
    legal: '/admin/settings/legal-agreements',
    finance: '/admin/invoices',
    support: '/admin/support',
  },
  dispatcher: {
    vehicles: '/admin/fleet/resources',
    notifications: '/admin/notifications',
    audit: '/admin/event-log',
    support: '/admin/support',
  },
  finance: {
    notifications: '/admin/notifications',
    audit: '/admin/event-log',
    finance: '/admin/finance',
    support: '/admin/support',
  },
  compliance: {
    documents: '/admin/documents',
    notifications: '/admin/notifications',
    audit: '/admin/event-log',
    support: '/admin/support',
  },
  viewer: {
    notifications: '/admin/notifications',
    audit: '/admin/event-log',
    support: '/admin/support',
  },
};

const blankCompany = {
  name: '', email: '', phone: '', contactName: '', website: '', description: '', address1: '', address2: '', city: '', postcode: '', country: 'United Kingdom',
};
const blankProfile = { fullName: '', phone: '' };
const textOrNull = (value: string) => value.trim() || null;

export default function RoleSettingsWorkspace({ role, roleLabel }: { role: RoleMode; roleLabel?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const privateGroups = usePrivateNetworkGroups(user?.companyId);
  const [section, setSection] = useState<Section>('overview');
  const [company, setCompany] = useState<CompanyRow | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [membershipRole, setMembershipRole] = useState<string | null>(null);
  const [companyForm, setCompanyForm] = useState(blankCompany);
  const [profileForm, setProfileForm] = useState(blankProfile);
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const canEditCompany = membershipRole === 'owner' || membershipRole === 'admin';
  const billingRoles: readonly RoleMode[] = ['customer', 'broker', 'owner', 'carrier'];
  const companyProfileVisible = true;
  const canManageBilling = canEditCompany && billingRoles.includes(role);
  const financeSettingsVisible = canManageBilling;
  const companyOperationsVisible = canEditCompany && (role === 'carrier' || role === 'owner');
  // Trading profile editors are available to active authorised owners/admins of every independent trading company.
  const memberDirectoryEditorVisible = canEditCompany && billingRoles.includes(role);

  useEffect(() => {
    const requested = searchParams.get('section');
    if (requested === 'overview' || requested === 'profile' || requested === 'security') {
      setSection(requested);
      return;
    }
    if (requested === 'company' && companyProfileVisible) {
      setSection('company');
      return;
    }
    if (requested === 'operations' && memberDirectoryEditorVisible) {
      setSection('operations');
      return;
    }
    if (requested === 'blocked' && companyOperationsVisible) {
      setSection('blocked');
      return;
    }
    if (requested === 'finance' && financeSettingsVisible) setSection('finance');
    if (requested === 'departments' && companyOperationsVisible) setSection('departments');
  }, [companyOperationsVisible, companyProfileVisible, financeSettingsVisible, memberDirectoryEditorVisible, searchParams]);

  const load = useCallback(async () => {
    if (!user?.id || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    // AuthContext already resolved the active company. Every read remains RLS-scoped and membership is rechecked below.
    const companyId = role==='owner'&&user.companyId ? user.companyId : await resolveActiveCompanyId({ userId: user.id, fallbackCompanyId: user.companyId ?? null });
    if (!companyId) {
      setCompany(null);
      setProfile(null);
      setMembershipRole(null);
      setLoading(false);
      return;
    }

    const [companyResult, profileResult, roleResult] = await Promise.all([
      supabase
        .from('companies')
        .select('id,name,legal_name,trading_name,company_number,xd_id,vat_number,email,phone,contact_name,website,description,international_work_approved,address_line1,address_line2,city,postcode,country,status,company_type')
        .eq('id', companyId)
        .maybeSingle(),
      supabase
        .from('profiles')
        .select('user_id,full_name,phone,xd_id,role,status')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase.rpc('active_company_membership_role', { p_company_id: companyId, p_user_id: user.id }),
    ]);

    if (companyResult.error) setError(companyResult.error.message);
    if (profileResult.error && !companyResult.error) setError(profileResult.error.message);

    const companyRow = (companyResult.data ?? null) as CompanyRow | null;
    const profileRow = (profileResult.data ?? null) as ProfileRow | null;
    setCompany(companyRow);
    setProfile(profileRow);
    setMembershipRole(typeof roleResult.data === 'string' ? roleResult.data.toLowerCase() : null);

    if (companyRow) {
      setCompanyForm({
        name: companyRow.name ?? companyRow.trading_name ?? companyRow.legal_name ?? '',
        email: companyRow.email ?? '',
        phone: companyRow.phone ?? '',
        contactName: companyRow.contact_name ?? '',
        website: companyRow.website ?? '',
        description: companyRow.description ?? '',
        address1: companyRow.address_line1 ?? '',
        address2: companyRow.address_line2 ?? '',
        city: companyRow.city ?? '',
        postcode: companyRow.postcode ?? '',
        country: companyRow.country ?? 'United Kingdom',
      });
    }
    if (profileRow) setProfileForm({ fullName: profileRow.full_name ?? '', phone: profileRow.phone ?? '' });
    setLoading(false);
  }, [role,user?.companyId, user?.id]);

  useEffect(() => { void load(); }, [load]);

  const saveCompany = async () => {
    if (!company?.id || !canEditCompany) return;
    if (companyForm.name.trim().length < 2) {
      setError('Company name must contain at least two characters.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');
    const { error: updateError } = await supabase
      .from('companies')
      .update({
        name: companyForm.name.trim(),
        email: textOrNull(companyForm.email),
        phone: textOrNull(companyForm.phone),
        contact_name: textOrNull(companyForm.contactName),
        website: textOrNull(companyForm.website),
        description: textOrNull(companyForm.description),
        address_line1: textOrNull(companyForm.address1),
        address_line2: textOrNull(companyForm.address2),
        city: textOrNull(companyForm.city),
        postcode: textOrNull(companyForm.postcode.toUpperCase()),
        country: companyForm.country.trim() || 'United Kingdom',
      })
      .eq('id', company.id);
    if (updateError) setError(updateError.message);
    else {
      setSuccess('Company profile saved.');
      await load();
    }
    setSaving(false);
  };

  const saveProfile = async () => {
    if (!user?.id) return;
    setSaving(true);
    setError('');
    setSuccess('');
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ full_name: textOrNull(profileForm.fullName), phone: textOrNull(profileForm.phone) })
      .eq('user_id', user.id);
    if (updateError) setError(updateError.message);
    else {
      setSuccess('Profile saved.');
      await load();
    }
    setSaving(false);
  };

  const savePassword = async () => {
    setError('');
    setSuccess('');
    if (password.length < 8) {
      setError('Use a password of at least 8 characters.');
      return;
    }
    if (password !== passwordConfirm) {
      setError('Password confirmation does not match.');
      return;
    }
    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) setError(updateError.message);
    else {
      setSuccess('Password updated.');
      setPassword('');
      setPasswordConfirm('');
    }
    setSaving(false);
  };

  const companyDisplay = company?.trading_name || company?.name || company?.legal_name || 'Company account';
  const identityCode = company?.xd_id || 'Not assigned';
  const memberCode = profile?.xd_id || 'Not assigned';
  const routes = routeMap[role];

  // Reuse canonical editors and authorised routes.
  const ownerNav = [
    {group:'Account',label:'Account Readiness',action:()=>setSection('overview'),active:section==='overview'},
    {group:'Account',label:'My Profile',action:()=>setSection('profile'),active:section==='profile'},
    {group:'Account',label:'Security',action:()=>setSection('security'),active:section==='security'},
    {group:'Business',label:'Company Profile',action:()=>setSection('company'),active:section==='company'},
    ...(companyOperationsVisible?[{group:'Business',label:'Commercial & Operations',action:()=>setSection('operations'),active:section==='operations'}]:[]),
    {group:'Business',label:'Business Documents',route: true, action:()=>router.push('/driver/documents'),active:false},
    {group:'Operations',label:'Users & Drivers',route: true, action:()=>router.push('/driver/drivers-vehicles'),active:false},
    {group:'Operations',label:'Company Vehicles',route: true, action:()=>router.push('/driver/vehicles'),active:false},
    {group:'Operations',label:'Live Tracking',route: true, action:()=>router.push('/driver/freight-vision'),active:false},
    {group:'Operations',label:'Load Alert Preferences',route: true, action:()=>router.push('/driver/load-alerts'),active:false},
    {group:'Operations',label:'Notifications',route: true, action:()=>router.push('/driver/notifications'),active:false},
    ...(companyOperationsVisible?[{group:'Operations',label:'Departments',action:()=>setSection('departments'),active:section==='departments'},{group:'Operations',label:'Blocked Members',action:()=>setSection('blocked'),active:section==='blocked'}]:[]),
    {group:'Operations',label:'Network & Tools',route: true, action:()=>router.push('/driver/network'),active:false},
    ...(financeSettingsVisible?[{group:'Administration',label:'Finance Settings',action:()=>setSection('finance'),active:section==='finance'}, {group:'Administration',label:'Billing & Membership',route: true, action:()=>router.push('/driver/settings/billing'),active:false}]:[]),
    {group:'Administration',label:'Legal & Agreements',route: true, action:()=>router.push('/driver/account/legal-agreements'),active:false},
    {group:'Administration',label:'Event Log',route: true, action:()=>router.push('/driver/event-log'),active:false},
  ];
  const nav = useMemo(() => [
    { label: 'Overview', action: () => setSection('overview'), active: section === 'overview' },
    { label: 'My Profile', action: () => setSection('profile'), active: section === 'profile' },
    ...(companyProfileVisible ? [{ label: 'Company Settings', action: () => setSection('company'), active: section === 'company' }] : []),
    ...(memberDirectoryEditorVisible && !companyOperationsVisible ? [{label:'Member Directory Profile',action:()=>setSection('operations'),active:section==='operations'}] : []),
    ...(companyOperationsVisible ? [
      { label: 'Company Operations', action: () => setSection('operations'), active: section === 'operations' },
      { label: 'Blocked Members', action: () => setSection('blocked'), active: section === 'blocked' },
    ] : []),
    ...(routes.team ? [{ label: 'Users & Permissions', route: true, action: () => router.push(routes.team!), active: false }] : []),
    ...(role === 'owner' ? [{ label: 'Drivers / Staff', route: true, action: () => router.push('/driver/profile'), active: false }] : []),
    ...(role === 'fleet' ? [{ label: 'Drivers / Staff', route: true, action: () => router.push('/admin/drivers'), active: false }] : []),
    ...(routes.vehicles ? [{ label: 'Vehicles / Assets', route: true, action: () => router.push(routes.vehicles!), active: false }] : []),
    ...(routes.documents && role !== 'customer' ? [{ label: 'Documents', route: true, action: () => router.push(routes.documents!), active: false }] : []),
    ...(financeSettingsVisible ? [{ label: 'Finance & Invoices', action: () => setSection('finance'), active: section === 'finance' }, ...(routes.billing ? [{ label: 'Billing & Membership', route: true, action: () => router.push(routes.billing!), active: false }] : [])] : []),
    ...(role === 'finance' && routes.finance ? [{ label: 'Finance Workspace', route: true, action: () => router.push(routes.finance!), active: false }] : []),
    ...(routes.notifications ? [{ label: 'Notifications', route: true, action: () => router.push(routes.notifications!), active: false }] : []),
    { label: 'Security', action: () => setSection('security'), active: section === 'security' },
    ...(routes.audit ? [{ label: 'Audit / Event Log', route: true, action: () => router.push(routes.audit!), active: false }] : []),
    ...(routes.support ? [{ label: 'Support', route: true, action: () => router.push(routes.support!), active: false }] : []),
  ], [companyOperationsVisible, companyProfileVisible, financeSettingsVisible, memberDirectoryEditorVisible, role, router, routes.audit, routes.billing, routes.documents, routes.finance, routes.notifications, routes.support, routes.team, routes.vehicles, section]);

  const displayedNav: Array<{label:string;action:()=>void;active:boolean;group?:string;route?:boolean}> = role === 'owner' ? ownerNav : nav;
  const readiness = company ? [
    {label:'Company identity',ready:Boolean(company.legal_name||company.name)&&Boolean(company.xd_id),target:'company' as const},
    {label:'Business contact',ready:Boolean(company.email&&company.phone&&company.contact_name),target:'company' as const},
    {label:'Business address',ready:Boolean(company.address_line1&&company.city&&company.postcode&&company.country),target:'company' as const},
    {label:'Personal contact',ready:Boolean(profile?.full_name&&profile.phone),target:'profile' as const},
  ] : [];

  const sections = displayedNav.filter((item) => !item.route);
  const links = displayedNav.filter((item) => item.route);
  const complete = readiness.filter((item) => item.ready).length;
  const companyField = (key: keyof typeof blankCompany) => ({
    disabled: !canEditCompany,
    value: companyForm[key],
    onChange: (event: { target: { value: string } }) => setCompanyForm((form) => ({ ...form, [key]: event.target.value })),
  });

  const renderSection = () => {
    if (loading) return <Message>Loading settings…</Message>;
    if (!company) return <Message title="Company account not found">Your account is not linked to a company record you can read.</Message>;

    if (section === 'overview') return (
      <>
        <SettingsOverview
          role={resolveWorkspaceRole(user)}
          profile={[
            { label: 'Signed-in account', value: user?.email || 'Not signed in' },
            { label: 'Name and workspace', value: `${profile?.full_name || 'Name not recorded'} · ${roleLabel ?? ROLE_LABEL[role]}` },
            { label: 'Company', value: companyDisplay },
            { label: 'Company number', value: company.company_number || 'Not recorded' },
            { label: 'Company ID', value: identityCode },
            { label: 'Member ID', value: memberCode },
            { label: 'Company status', value: company.status?.replace(/_/g, ' ') || 'Not recorded' },
            { label: 'Operating base', value: [company.city, company.postcode].filter(Boolean).join(', ') || 'Not recorded' },
          ]}
          notifications={<NotificationPreferencesPanel driverMode={role === 'driver' || role === 'owner'} />}
          loadAlerts={role === 'owner' ? <LoadAlertSettings /> : undefined}
          readiness={role === 'owner' ? (
            <Panel title="Account readiness" description="Based on your recorded details. This is not compliance approval or permission to trade." bodyClassName="space-y-3 p-4">
              <div className="flex items-center gap-3 text-sm">
                <span className="shrink-0 font-medium">{complete} of {readiness.length} recorded</span>
                <ProgressBar value={(complete / readiness.length) * 100} />
              </div>
              <ul className="divide-y rounded-lg border">
                {readiness.map((item) => (
                  <li key={item.label} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="flex-1 font-medium">{item.label}</span>
                    <StatusBadge tone={item.ready ? 'success' : 'warning'}>{item.ready ? 'Recorded' : 'Needs information'}</StatusBadge>
                    <Button size="sm" variant="ghost" onClick={() => setSection(item.target)}>Review</Button>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : undefined}
          groups={{ rows: privateGroups.groups, loading: privateGroups.loading, error: privateGroups.error }}
        />
        {links.length ? (
          <Panel title="Related pages" description="Settings managed in their own workspace pages." bodyClassName="flex flex-wrap gap-2 p-4">
            {links.map((item) => <Button key={item.label} size="sm" variant="secondary" onClick={item.action}>{item.label}</Button>)}
          </Panel>
        ) : null}
      </>
    );

    if (section === 'company') return (
      <>
        <Panel title="Company Settings" description={canEditCompany ? 'Edit the company record used by this workspace.' : 'You can view these settings. Only a company owner or administrator can edit them.'} bodyClassName="space-y-4 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name"><Input {...companyField('name')} /></Field>
            <Field label="Contact person"><Input {...companyField('contactName')} /></Field>
            <Field label="Email"><Input type="email" {...companyField('email')} /></Field>
            <Field label="Phone"><Input {...companyField('phone')} /></Field>
            <Field label="Website"><Input type="url" placeholder="https://example.co.uk" {...companyField('website')} /></Field>
            <Field label="Country"><Input {...companyField('country')} /></Field>
            <Field label="Address line 1"><Input {...companyField('address1')} /></Field>
            <Field label="Address line 2"><Input {...companyField('address2')} /></Field>
            <Field label="City"><Input {...companyField('city')} /></Field>
            <Field label="Postcode"><Input {...companyField('postcode')} /></Field>
            <Field label="Company description" className="sm:col-span-2"><Textarea rows={3} placeholder="Describe your transport operation and services." {...companyField('description')} /></Field>
          </div>
          <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {role === 'owner' ? <><Fact label="Registered legal name" value={company.legal_name} /><Fact label="Trading name" value={company.trading_name} /></> : null}
            <Fact label="Registered company number" value={company.company_number} />
            <Fact label="VAT number" value={company.vat_number} />
            <Fact label="Company type" value={company.company_type?.replace(/_/g, ' ')} />
            <Fact label="International work approval" value={company.international_work_approved === true ? 'Approved' : 'Not approved / not recorded'} />
            <Fact label="Your company role" value={membershipRole} />
          </div>
        </Panel>
        {memberDirectoryEditorVisible ? (
          <Panel title="Complete your Member Directory profile" description="Your business-facing details. Member IDs, verified identity and reputation cannot be edited here." bodyClassName="divide-y">
            <Task title="Trading contact, services, charges and booking footer" text="These appear on your Directory profile. Do not enter private addresses or sensitive data."><Button size="sm" variant="secondary" onClick={() => setSection('operations')}>Manage Directory profile</Button></Task>
            <Task title="Payment terms" text="Set your payment defaults. Awarded bookings keep their agreed terms."><Button size="sm" variant="secondary" onClick={() => setSection('finance')}>Company finance settings</Button></Task>
            <Task title="Users and business documents" text="Private files are not published to trading members.">
              {routes.team ? <Button size="sm" variant="secondary" onClick={() => router.push(routes.team!)}>Manage users</Button> : null}
              <Button size="sm" variant="secondary" onClick={() => router.push("/onboarding/documents")}>My onboarding documents</Button>
              {(role === 'owner' || role === 'carrier') && routes.documents ? <Button size="sm" variant="secondary" onClick={() => router.push(role === 'carrier' ? '/admin/documents/company' : routes.documents!)}>Manage compliance documents</Button> : null}
            </Task>
            <Task title="Reputation and complaints" text="Feedback, payment reliability and complaints come from verified transactions or authorised processes; they cannot be edited on your own profile." />
          </Panel>
        ) : null}
        {canEditCompany && role!=='owner' && <CompanyDepartmentsPanel companyId={company.id} />}
      </>
    );

    if (section === 'operations') return memberDirectoryEditorVisible
      ? <CompanyOperationsSettingsPanel key={company.id} companyId={company.id} companyName={companyDisplay} memberProfileOnly={!companyOperationsVisible} />
      : <Message title="Company operations">Owner or administrator permission is required.</Message>;
    if (section === 'departments' && companyOperationsVisible) return <CompanyDepartmentsPanel key={company.id} companyId={company.id} />;
    if (section === 'blocked' && companyOperationsVisible) return <CompanyBlockedMembersPanel key={company.id} companyId={company.id} />;
    if (section === 'finance') return canManageBilling
      ? <CompanyFinanceSettingsPanel key={company.id} companyId={company.id} companyName={companyDisplay} />
      : <Message title="Company finance settings">Owner or administrator permission is required.</Message>;

    if (section === 'profile') return (
      <Panel title="My Profile" description="The personal profile attached to your signed-in account." bodyClassName="grid gap-4 p-4 sm:grid-cols-2">
        <Field label="Full name"><Input value={profileForm.fullName} onChange={(e) => setProfileForm((v) => ({ ...v, fullName: e.target.value }))} /></Field>
        <Field label="Phone"><Input value={profileForm.phone} onChange={(e) => setProfileForm((v) => ({ ...v, phone: e.target.value }))} /></Field>
        <Field label="Email"><Input disabled value={user?.email || ''} /></Field>
        <Field label="Member ID"><Input disabled value={memberCode} /></Field>
      </Panel>
    );

    return (
      <>
        <Panel title="Security" description="Change the password for your signed-in account." bodyClassName="grid gap-4 p-4 sm:grid-cols-2">
          <Field label="New password"><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
          <Field label="Confirm password"><Input type="password" value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} autoComplete="new-password" /></Field>
          <div className="sm:col-span-2"><Button disabled={saving} onClick={() => void savePassword()}>{saving ? 'Updating…' : 'Update password'}</Button></div>
        </Panel>
        <MfaSecurityPanel />
      </>
    );
  };

  return (
    <div className="hercules-original-surface" data-hercules-settings data-owner-settings={role === 'owner' ? 'true' : undefined}>
      <PageContainer>
        <PageHeader
          eyebrow="Account"
          title="Settings"
          description="Profile, notification preferences, team permissions and private groups for your workspace."
          actions={
            section === 'company'
              ? <Button disabled={!canEditCompany || saving || loading} onClick={() => void saveCompany()}>{saving ? 'Saving…' : 'Save'}</Button>
              : section === 'profile'
                ? <Button disabled={saving || loading} onClick={() => void saveProfile()}>{saving ? 'Saving…' : 'Save'}</Button>
                : undefined
          }
          toolbar={
            <nav aria-label="Settings sections" className="flex flex-wrap gap-1">
              {sections.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  aria-current={item.active ? 'page' : undefined}
                  onClick={item.action}
                  className={cn('inline-flex h-8 shrink-0 cursor-pointer items-center rounded-md px-3 text-xs font-medium transition-colors', item.active ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          }
        />
        {error ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
        {success ? <p role="status" className="rounded-lg bg-xd-deep-green/10 px-3 py-2 text-sm text-xd-deep-green">{success}</p> : null}
        {renderSection()}
      </PageContainer>
    </div>
  );
}

function Message({ title, children }: { title?: string; children: ReactNode }) {
  return <Panel title={title} bodyClassName="p-6 text-center text-sm text-muted-foreground">{children}</Panel>;
}

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return <Label className={cn('flex-col items-stretch gap-1.5', className)}><span className="text-xs">{label}</span>{children}</Label>;
}

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0 rounded-lg border p-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="truncate pt-0.5 font-medium" title={value || undefined}>{value || 'Not recorded'}</p>
    </div>
  );
}

function Task({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div><p className="font-medium">{title}</p><p className="text-xs text-muted-foreground">{text}</p></div>
      {children ? <div className="flex shrink-0 flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}
