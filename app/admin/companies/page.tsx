'use client';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import DataTable, { type Column } from '../../components/workspace/hercules/original/components/data-table';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { Field, FieldLabel } from '../../components/workspace/hercules/original/components/ui/field';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../components/workspace/hercules/original/components/ui/dialog';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';


import { useState, useEffect } from 'react';
import ProtectedRoute from '../../components/ProtectedRoute';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import type { Company } from '../../../lib/types/database';
import { useAuth } from '../../components/AuthContext';
import { selectWithMissingColumnFallback } from '../../../lib/supabaseSchemaCompat';
import { registerValidatedCompany } from '../../actions/companies';
import { getAccessToken } from '../_lib/getAccessToken';
import { AlertBanner } from '../../components/workspace/WorkspaceUI';

export default function CompaniesPage() {
  const { user, hasSupabaseSession } = useAuth();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [formData, setFormData] = useState({ company_number: '' });
  const [editData, setEditData] = useState({
    name: '', company_number: '', vat_number: '', email: '', phone: '',
    address_line1: '', city: '', postcode: '',
  });
  const [error, setError] = useState('');
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);
  const [registering, setRegistering] = useState(false);
  const COMPANIES_PER_PAGE = 12;
  const [companyPage, setCompanyPage] = useState(0);

  const loadCompanies = async () => {
    setLoading(true);
    if (!isSupabaseConfigured || !companyId) { setLoading(false); return; }
    const companyIds = [companyId];

    const { rows, missingColumns, error: companyError } = await selectWithMissingColumnFallback<Record<string, unknown>>({
      table: 'companies',
      columns: ['id', 'name', 'company_number', 'vat_number', 'email', 'phone', 'address_line1', 'city', 'postcode', 'created_at'],
      execute: async (activeColumns) => {
        const companyRes = await supabase
          .from('companies')
          .select(activeColumns.join(', '))
          .in('id', companyIds)
          .order('created_at', { ascending: false });
        return {
          data: ((companyRes.data ?? []) as unknown) as Array<Record<string, unknown>>,
          error: companyRes.error,
        };
      },
    });

    if (!companyError) {
      setCompanies(rows.map((row) => ({
        ...row,
        email: missingColumns.has('email') ? null : (row.email as string | null | undefined) ?? null,
        phone: missingColumns.has('phone') ? null : (row.phone as string | null | undefined) ?? null,
      })) as Company[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!hasSupabaseSession || !user?.id) {
      setCompanyId(null);
      return;
    }
    setCompanyId(user.companyId ?? null);
  }, [hasSupabaseSession, user?.id, user?.companyId]);

  useEffect(() => {
    if (!companyId) return;
    loadCompanies();
  }, [companyId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setCompanyPage(0);
  }, [companies.length]);

  const handleCreate = async () => {
    if (!formData.company_number.trim()) { setError('Companies House number is required.'); return; }
    if (!isSupabaseConfigured) { setError('Supabase is not configured'); return; }
    if (!user?.id) { setError('Session expired. Please sign in again.'); return; }

    setRegistering(true);
    setError('');
    try {
      const { accessToken, error: accessTokenError } = await getAccessToken();
      if (accessTokenError || !accessToken) {
        setError(accessTokenError ?? 'Session expired. Please sign in again.');
        return;
      }

      const result = await registerValidatedCompany(formData.company_number, accessToken);
      if (!result.success || !result.companyId) {
        setError(result.error ?? 'Verified company registration failed.');
        return;
      }

      setCompanyId(result.companyId);
      setShowModal(false);
      setFormData({ company_number: '' });
      setError('');
    } finally {
      setRegistering(false);
    }
  };


  const openEditModal = (company: Company) => {
    setEditingCompany(company);
    setEditData({
      name: company.name ?? '',
      company_number: company.company_number ?? '',
      vat_number: company.vat_number ?? '',
      email: company.email ?? '',
      phone: company.phone ?? '',
      address_line1: company.address_line1 ?? '',
      city: company.city ?? '',
      postcode: company.postcode ?? '',
    });
    setEditError('');
  };

  const handleUpdate = async () => {
    if (!editingCompany || !isSupabaseConfigured) return;
    if (!editData.name.trim()) { setEditError('Company name is required'); return; }
    setSaving(true);
    const updatePayload: Record<string, string | null> = {
      name: editData.name.trim(),
      vat_number: editData.vat_number.trim() || null,
      email: editData.email.trim() || null,
      phone: editData.phone.trim() || null,
      address_line1: editData.address_line1.trim() || null,
      city: editData.city.trim() || null,
      postcode: editData.postcode.trim() || null,
    };
    const { accessToken, error: tokenError } = await getAccessToken();
    if (tokenError || !accessToken) {
      setSaving(false);
      setEditError(tokenError ?? 'Session expired. Please sign in again.');
      return;
    }
    const response = await fetch(`/api/admin/companies/${encodeURIComponent(editingCompany.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(updatePayload),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    setSaving(false);
    if (!response.ok) { setEditError(payload.error ?? 'Failed to update company.'); return; }
    setEditingCompany(null);
    await loadCompanies();
  };


  const columns: Column<Company>[] = [
    {key:'name',header:'Name',cell:company=><strong>{company.name}</strong>},
    {key:'number',header:'Company No.',cell:company=>company.company_number||'-'},
    {key:'email',header:'Email',cell:company=>company.email||'-'},
    {key:'phone',header:'Phone',cell:company=>company.phone||'-'},
    {key:'city',header:'City',cell:company=>company.city||'-'},
    {key:'created',header:'Created',cell:company=>new Date(company.created_at).toLocaleDateString('en-GB')},
    {key:'actions',header:'Actions',align:'right',cell:company=><Button variant="secondary" size="sm" onClick={()=>openEditModal(company)}>Edit</Button>},
  ];
  return (
    <ProtectedRoute>
      <PageContainer>
        <PageHeader title="Companies" description="Manage companies and memberships" actions={!companyId && <Button onClick={()=>{setError('');setShowModal(true)}}>+ Register Company</Button>}/>
        {!isSupabaseConfigured && <AlertBanner tone="warning">Supabase is not configured. Database features are disabled.</AlertBanner>}
        <Panel title="Company directory">
          <DataTable columns={columns} rows={loading?[]:companies} rowKey={company=>company.id} pageSize={COMPANIES_PER_PAGE} pageIndex={companyPage} onPageIndexChange={setCompanyPage} boundaryControls emptyTitle={loading?'Loading companies…':'No companies yet'} emptyDescription={loading?'':'Create your first company.'}/>
        </Panel>
        <Dialog open={showModal} onOpenChange={open=>{if(!open&&!registering){setShowModal(false);setError('')}}}>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader><DialogTitle>Register Company</DialogTitle><DialogDescription>Verify company identity against Companies House.</DialogDescription></DialogHeader>
            {error && <AlertBanner tone="danger">{error}</AlertBanner>}
            <AlertBanner tone="info">Company identity is verified against Companies House. The registered name is taken from the registry and the company enters the canonical approval workflow.</AlertBanner>
            <Field><FieldLabel htmlFor="register-number">Companies House Number *</FieldLabel><Input id="register-number" value={formData.company_number} onChange={e=>setFormData({company_number:e.target.value})} placeholder="12345678" autoComplete="off"/></Field>
            <DialogFooter><Button variant="secondary" onClick={()=>{setShowModal(false);setError('')}} disabled={registering}>Cancel</Button><Button variant="positive" onClick={handleCreate} disabled={registering}>{registering?'Verifying…':'Verify & Register'}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={Boolean(editingCompany)} onOpenChange={open=>{if(!open)setEditingCompany(null)}}>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader><DialogTitle>Edit Company</DialogTitle><DialogDescription>Manage company contact information.</DialogDescription></DialogHeader>
            {editError && <AlertBanner tone="danger">{editError}</AlertBanner>}
            <Field><FieldLabel htmlFor="company-name">Company Name *</FieldLabel><Input id="company-name" value={editData.name} onChange={e=>setEditData({...editData,name:e.target.value})}/></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field><FieldLabel htmlFor="company-number">Companies House Number</FieldLabel><Input id="company-number" value={editData.company_number} readOnly aria-readonly="true" title="Verified company identity cannot be edited here."/></Field>
              <Field><FieldLabel htmlFor="company-vat">VAT Number</FieldLabel><Input id="company-vat" value={editData.vat_number} onChange={e=>setEditData({...editData,vat_number:e.target.value})}/></Field>
              <Field><FieldLabel htmlFor="company-email">Email</FieldLabel><Input id="company-email" type="email" value={editData.email} onChange={e=>setEditData({...editData,email:e.target.value})}/></Field>
              <Field><FieldLabel htmlFor="company-phone">Phone</FieldLabel><Input id="company-phone" value={editData.phone} onChange={e=>setEditData({...editData,phone:e.target.value})}/></Field>
            </div>
            <Field><FieldLabel htmlFor="company-address">Address</FieldLabel><Input id="company-address" value={editData.address_line1} onChange={e=>setEditData({...editData,address_line1:e.target.value})}/></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field><FieldLabel htmlFor="company-city">City</FieldLabel><Input id="company-city" value={editData.city} onChange={e=>setEditData({...editData,city:e.target.value})}/></Field>
              <Field><FieldLabel htmlFor="company-postcode">Postcode</FieldLabel><Input id="company-postcode" value={editData.postcode} onChange={e=>setEditData({...editData,postcode:e.target.value})}/></Field>
            </div>
            <DialogFooter><Button variant="secondary" onClick={()=>setEditingCompany(null)} disabled={saving}>Cancel</Button><Button variant="positive" onClick={handleUpdate} disabled={saving}>{saving?'Saving…':'Save Changes'}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </PageContainer>
    </ProtectedRoute>
  );
}