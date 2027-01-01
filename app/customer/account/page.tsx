'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabaseClient';
import { useAuth } from '../../components/AuthContext';

import { useCompanyWorkspaceData } from '../../components/workspace/useCompanyWorkspaceData';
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

type CompanyRow = {
  id: string;
  name: string;
  company_number: string | null;
  vat_number: string | null;
  email: string | null;
  phone: string | null;
  contact_name: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  postcode: string | null;
  country: string | null;
  status: string | null;
  company_type: string | null;
};

type SettingsForm = {
  name: string;
  email: string;
  phone: string;
  contactName: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postcode: string;
  country: string;
};

const EMPTY_FORM: SettingsForm = {
  name: '', email: '', phone: '', contactName: '', addressLine1: '', addressLine2: '', city: '', postcode: '', country: 'United Kingdom',
};

const nullable = (value: string) => value.trim() || null;

const toForm = (company: CompanyRow): SettingsForm => ({
  name: company.name ?? '',
  email: company.email ?? '',
  phone: company.phone ?? '',
  contactName: company.contact_name ?? '',
  addressLine1: company.address_line1 ?? '',
  addressLine2: company.address_line2 ?? '',
  city: company.city ?? '',
  postcode: company.postcode ?? '',
  country: company.country ?? 'United Kingdom',
});

export default function CustomerAccountPage() {
  const router = useRouter();
  const { user } = useAuth();
  const workspace = useCompanyWorkspaceData();
  const [company, setCompany] = useState<CompanyRow | null>(null);
  const [form, setForm] = useState<SettingsForm>(EMPTY_FORM);
  const [membershipRole, setMembershipRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canEdit = membershipRole === 'owner' || membershipRole === 'admin';

  const load = useCallback(async () => {
    if (!workspace.companyId) {
      setCompany(null);
      setMembershipRole(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    const [companyResult, roleResult] = await Promise.all([
      supabase
        .from('companies')
        .select('id, name, company_number, vat_number, email, phone, contact_name, address_line1, address_line2, city, postcode, country, status, company_type')
        .eq('id', workspace.companyId)
        .maybeSingle(),
      user?.id
        ? supabase.rpc('active_company_membership_role', {
            p_company_id: workspace.companyId,
            p_user_id: user.id,
          })
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (companyResult.error) {
      setError(companyResult.error.message);
      setCompany(null);
    } else if (companyResult.data) {
      const resolved = companyResult.data as CompanyRow;
      setCompany(resolved);
      setForm(toForm(resolved));
    } else {
      setCompany(null);
    }

    if (roleResult.error) {
      setMembershipRole(null);
      setError((current) => current || 'Your company editing role could not be verified. The profile remains read-only.');
    } else {
      setMembershipRole(typeof roleResult.data === 'string' ? roleResult.data.toLowerCase() : null);
    }

    setLoading(false);
  }, [user?.id, workspace.companyId]);

  useEffect(() => { void load(); }, [load]);

  const updateField = (field: keyof SettingsForm, value: string) => {
    if (!canEdit) return;
    setForm((current) => ({ ...current, [field]: value }));
    setMessage('');
  };

  const save = async () => {
    if (!workspace.companyId) return;
    if (!canEdit) {
      setError('Only an active company owner or admin can edit the customer company profile.');
      return;
    }
    if (form.name.trim().length < 2) {
      setError('Company name must contain at least two characters.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    const { data, error: updateError } = await supabase
      .from('companies')
      .update({
        name: form.name.trim(),
        email: nullable(form.email),
        phone: nullable(form.phone),
        contact_name: nullable(form.contactName),
        address_line1: nullable(form.addressLine1),
        address_line2: nullable(form.addressLine2),
        city: nullable(form.city),
        postcode: nullable(form.postcode.toUpperCase()),
        country: form.country.trim() || 'United Kingdom',
      })
      .eq('id', workspace.companyId)
      .select('id, name, company_number, vat_number, email, phone, contact_name, address_line1, address_line2, city, postcode, country, status, company_type')
      .maybeSingle();

    if (updateError) {
      setError(updateError.message);
    } else if (data) {
      const resolved = data as CompanyRow;
      setCompany(resolved);
      setForm(toForm(resolved));
      setMessage('Customer company profile saved successfully.');
    } else {
      setError('The company profile could not be reloaded after saving.');
    }
    setSaving(false);
  };

  const field=(key:keyof SettingsForm,label:string,type='text')=><label className="grid gap-1.5 text-sm">{label}<Input type={type} disabled={!canEdit} value={form[key]} onChange={e=>updateField(key,e.target.value)}/></label>;
  const sections=[['Team','/customer/team'],['Invoices','/customer/invoices'],['Legal & Agreements','/customer/account/legal-agreements'],['Notifications','/customer/notifications'],['Settings','/customer/settings']];
  return <div className="hercules-original-surface"><PageContainer>
    <PageHeader eyebrow="Customer account" title="Account" description="Company identity, account tools and customer workspace administration." actions={<Button disabled={loading||saving||!company||!canEdit} onClick={()=>void save()}>{saving?'Saving...':canEdit?'Save profile':'Read-only profile'}</Button>}/>
    {workspace.error&&<Alert>{workspace.error}</Alert>}{error&&<Alert variant="destructive">{error}</Alert>}{message&&<Alert role="status">{message}</Alert>}
    {!loading&&company&&!canEdit&&!error&&<Alert>Company profile editing is available only to an active company owner or admin. Your current account can view this record but cannot change it.</Alert>}
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <Panel title="Account sections" bodyClassName="space-y-2 p-4">
        <Button className="w-full justify-start" aria-current="page">Company Profile</Button>
        {sections.map(([label,path])=><Button key={path} className="w-full justify-start" variant="secondary" onClick={()=>router.push(path)}>{label}</Button>)}
      </Panel>
      <div className="min-w-0 space-y-4">
        {loading?<Panel bodyClassName="p-4"><p role="status">Loading customer account...</p></Panel>:!company?<Panel title="Customer company profile not found" description="The current account is not linked to a readable company record." bodyClassName="p-4"><p role="status" className="text-sm text-muted-foreground">No customer company profile is available to view.</p></Panel>:<>
          <Panel title="Company profile" description={canEdit?'Update company identity and contact details.':'This company profile is read-only for your current role.'} bodyClassName="grid gap-3 p-4 sm:grid-cols-2">
            {field('name','Company name')}{field('contactName','Contact person')}{field('email','Email','email')}{field('phone','Phone')}{field('addressLine1','Address line 1')}{field('addressLine2','Address line 2')}{field('city','City')}{field('postcode','Postcode')}{field('country','Country')}
          </Panel>
          <Panel title="Registered identity" bodyClassName="grid gap-3 p-4 sm:grid-cols-2">
            {[['Company number',company.company_number??'Not recorded'],['VAT number',company.vat_number??'Not recorded'],['Workspace type',company.company_type?.replace(/_/g,' ')??'Customer'],['Status',company.status??'unknown'],['Your company role',membershipRole??'Not verified']].map(([label,value])=><div key={label} className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="font-medium">{value}</p></div>)}
          </Panel>
          <Panel title="Account preferences" description="Only settings currently available for this customer account are shown." bodyClassName="p-4"><p className="text-sm text-muted-foreground">Collection contacts, delivery contacts, payment terms and execution instructions are managed on each transport booking.</p></Panel>
        </>}
      </div>
    </div>
  </PageContainer></div>;
}