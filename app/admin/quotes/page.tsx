'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import CorporateRequests from './CorporateRequests';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import type { Quote, VehicleType, CargoType, Company } from '../../../lib/types/database';
import { VEHICLE_GROUPS } from '../../../lib/vehicleTypes';
import { useAuth } from '../../components/AuthContext';
import {resolveWorkspaceRole} from '../../../lib/workspaceRole';
import OriginalQuotes from '../../components/workspace/hercules/original/routes/_app/quotes';
import { Button as OriginalButton } from '../../components/workspace/hercules/original/components/ui/button';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import {Input} from '../../components/workspace/hercules/original/components/ui/input';
import {NativeSelect} from '../../components/workspace/hercules/original/components/ui/native-select';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from '../../components/workspace/hercules/original/components/ui/dialog';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';
import {customerQuoteMetrics,uniqueRecords} from '../../components/workspace/hercules/commercial-register-model';
import { getAccessToken } from '../_lib/getAccessToken';
import {

  AlertBanner,

} from '../../components/workspace/WorkspaceUI';

const CARGO_TYPES: CargoType[] = ['documents', 'packages', 'pallets', 'furniture', 'machinery', 'retail_goods', 'mixed_freight', 'adr_goods', 'temperature_controlled_freight', 'equipment', 'other'];

const QUOTE_TABS: Array<{ id: string; label: string; statuses: string[] }> = [
  { id: 'received', label: 'Received', statuses: ['draft'] },
  { id: 'archived', label: 'Archived', statuses: ['accepted', 'converted', 'withdrawn'] },
  { id: 'submitted', label: 'Submitted', statuses: ['sent'] },
  { id: 'rejected', label: 'Unsuccessful', statuses: ['declined'] },
] as const;

export default function QuotesPage(){const {user}=useAuth();return <QuotesPageContent key={(user?.id??'unknown')+':'+(user?.companyId??'unknown')}/>;}
function QuotesPageContent() {
  const { user, hasSupabaseSession } = useAuth();
  const router = useRouter();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const companyAdmin=(user?.workspaceRole??resolveWorkspaceRole(user))==='company_admin';
  const [quotesLoadedFor,setQuotesLoadedFor]=useState<string|null>(null);
  const [companies, setCompanies] = useState<Pick<Company, 'id' | 'name'>[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    company_id: '', customer_name: '', customer_email: '', customer_phone: '',
    pickup_location: '', delivery_location: '',
    vehicle_type: 'van_large' as VehicleType, cargo_type: 'packages' as CargoType,
    amount: '', currency: 'GBP',
  });
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('received');
  const [searchTerm, setSearchTerm] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const QUOTES_PER_PAGE = 12;
  const [quotePage, setQuotePage] = useState(0);
  const [flowMessage, setFlowMessage] = useState('');
  const [flowError, setFlowError] = useState('');
  const [savingQuote, setSavingQuote] = useState(false);

  const loadCompanyId = async (userId: string) => {
    const { data: bootstrappedId } = await supabase.rpc('bootstrap_company_membership');
    if (typeof bootstrappedId === 'string' && bootstrappedId.length > 0) {
      setCompanyId(bootstrappedId);
      return;
    }
    const { data: rpcId } = await supabase.rpc('get_or_create_company_for_user');
    if (rpcId) {
      setCompanyId(rpcId as string);
      return;
    }
    const { data: membership } = await supabase
      .from('company_memberships')
      .select('company_id')
      .eq('user_id', userId)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle();
    setCompanyId((membership?.company_id as string) ?? null);
  };

  const loadQuotes = async () => {
    setQuotesLoadedFor(null);
    setLoading(true);
    setFlowError('');
    if (!isSupabaseConfigured || !companyId) { setLoading(false); return; }

    try {
      const { accessToken, error: accessTokenError } = await getAccessToken();
      if (accessTokenError || !accessToken) {
        setFlowError(accessTokenError ?? 'Session expired. Please sign in again.');
          return;
      }

      const response = await fetch(`/api/admin/quotes?companyId=${encodeURIComponent(companyId)}`, {
        headers: { Authorization: 'Bearer ' + accessToken },
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => ({}))) as { quotes?: Quote[]; error?: string };
      if (!response.ok) {
        setQuotes([]);
        setFlowError(payload.error ?? 'Quotes could not be loaded.');
          return;
      }
      setQuotes(companyAdmin?uniqueRecords((payload.quotes??[]).filter(row=>row.company_id===companyId)):(payload.quotes??[]));
      if(Array.isArray(payload.quotes))setQuotesLoadedFor(companyId);
    } catch {
      setQuotes([]);
      setFlowError('Quotes could not be loaded. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const loadCompanies = async () => {
    if (!isSupabaseConfigured || !companyId) return;
    const { data, error: queryError } = await supabase
      .from('companies')
      .select('id, name')
      .eq('id', companyId)
      .order('name');
    if (queryError) { console.error('Failed to load companies:', queryError.message); return; }
    if (data) setCompanies(data as Pick<Company, 'id' | 'name'>[]);
  };

  useEffect(() => {
    if (user?.companyId) {
      setCompanyId(user.companyId);
    } else if (hasSupabaseSession && user?.id) {
      void loadCompanyId(user.id);
    }
  }, [hasSupabaseSession, user?.id, user?.companyId]);

  useEffect(() => {
    if (!companyId) return;
    setFormData((previous) => ({ ...previous, company_id: companyId }));
    void loadQuotes();
    void loadCompanies();
  }, [companyId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCreate = async () => {
    if (!companyId) { setError('Company profile is required'); return; }
    if (!formData.customer_name.trim()) { setError('Customer name is required'); return; }
    if (!isSupabaseConfigured) { setError('Supabase is not configured'); return; }

    const amount = formData.amount.trim() ? Number.parseFloat(formData.amount) : null;
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      setError('Amount must be a valid positive value.');
      return;
    }

    setSavingQuote(true);
    setError('');
    try {
      const { accessToken, error: accessTokenError } = await getAccessToken();
      if (accessTokenError || !accessToken) {
        setError(accessTokenError ?? 'Session expired. Please sign in again.');
        return;
      }
      const response = await fetch('/api/admin/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
        body: JSON.stringify({
          companyId,
          customerName: formData.customer_name,
          customerEmail: formData.customer_email || null,
          customerPhone: formData.customer_phone || null,
          pickupLocation: formData.pickup_location || null,
          deliveryLocation: formData.delivery_location || null,
          vehicleType: formData.vehicle_type,
          cargoType: formData.cargo_type,
          amount,
          currency: formData.currency,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? 'Quote could not be created.');
        return;
      }
      setShowModal(false);
      setFormData({ company_id: companyId, customer_name: '', customer_email: '', customer_phone: '', pickup_location: '', delivery_location: '', vehicle_type: 'van_large', cargo_type: 'packages', amount: '', currency: 'GBP' });
      setFlowMessage('Quote created successfully.');
      setFlowError('');
      void loadQuotes();
    } finally {
      setSavingQuote(false);
    }
  };

  const handleUpdateStatus = async (quoteId: string, status: 'draft' | 'sent' | 'accepted' | 'declined' | 'withdrawn') => {
    if (!isSupabaseConfigured || !companyId) return;
    setFlowError('');
    const { accessToken, error: accessTokenError } = await getAccessToken();
    if (accessTokenError || !accessToken) {
      setFlowError(accessTokenError ?? 'Session expired. Please sign in again.');
      return;
    }
    const response = await fetch(`/api/admin/quotes/${encodeURIComponent(quoteId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
      body: JSON.stringify({ companyId, status }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setFlowError(payload.error ?? 'Quote status could not be updated.');
      return;
    }
    setFlowMessage(`Quote moved to ${status}.`);
    void loadQuotes();
  };

  const handleWithdrawQuote = async (quoteId: string) => {
    await handleUpdateStatus(quoteId, 'withdrawn');
  };

  const handleReviseQuote = async (quoteId: string) => {
    await handleUpdateStatus(quoteId, 'draft');
  };

  const handleConvertToJob = async (quote: Quote) => {
    if (!companyId || !isSupabaseConfigured || !hasSupabaseSession) return;
    setConvertingId(quote.id);
    setFlowMessage('');
    setFlowError('');
    try {
      const { accessToken, error: accessTokenError } = await getAccessToken();
      if (accessTokenError || !accessToken) {
        setFlowError(accessTokenError ?? 'Session expired. Please sign in again.');
        return;
      }
      const response = await fetch(`/api/admin/quotes/${encodeURIComponent(quote.id)}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
        body: JSON.stringify({ companyId }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; jobId?: string };
      if (!response.ok || !payload.jobId) {
        setFlowError(payload.error ?? 'Quote could not be converted to a job.');
        return;
      }
      await loadQuotes();
      setFlowMessage('Quote converted to job successfully.');
      router.push(`/admin/jobs/${payload.jobId}`);
    } finally {
      setConvertingId(null);
    }
  };

  const filteredQuotes = useMemo(() => {
    const activeStatuses = QUOTE_TABS.find((tab) => tab.id === activeTab)?.statuses ?? [];
    return quotes.filter((quote) => {
      if (!activeStatuses.includes((quote.status || '').toLowerCase())) return false;
      if (vehicleFilter !== 'all' && quote.vehicle_type !== vehicleFilter) return false;
      if (!searchTerm.trim()) return true;
      const term = searchTerm.trim().toLowerCase();
      return [quote.customer_name, quote.pickup_location, quote.delivery_location, quote.customer_email]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [quotes, activeTab, vehicleFilter, searchTerm]);

  useEffect(() => {
    setQuotePage(0);
  }, [activeTab, vehicleFilter, searchTerm, quotes.length]);

  const totalQuotePages = Math.max(1, Math.ceil(filteredQuotes.length / QUOTES_PER_PAGE));
  const safeQuotePage = Math.min(quotePage, totalQuotePages - 1);

  const clearFilters = () => {
    setSearchTerm('');
    setVehicleFilter('all');
  };

  const quotesAvailable=Boolean(companyId)&&quotesLoadedFor===companyId&&!loading;
  const quoteMetrics=customerQuoteMetrics(quotes,companyId,quotesAvailable);
  const quoteActions=(quote:Quote)=>(<div key="actions" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {quote.status === 'draft' && <OriginalButton variant="default" onClick={() => void handleUpdateStatus(quote.id, 'sent')}>Send</OriginalButton>}
                      {(quote.status === 'draft' || quote.status === 'sent') && <OriginalButton variant="positive" onClick={() => void handleUpdateStatus(quote.id, 'accepted')}>Accept</OriginalButton>}
                      {(quote.status === 'draft' || quote.status === 'sent') && <OriginalButton variant="danger" onClick={() => void handleUpdateStatus(quote.id, 'declined')}>Decline</OriginalButton>}
                      {quote.status === 'sent' && <OriginalButton variant="commercial" onClick={() => void handleReviseQuote(quote.id)}>Revise</OriginalButton>}
                      {(quote.status === 'draft' || quote.status === 'sent' || quote.status === 'accepted') && <OriginalButton variant="secondary" onClick={() => void handleWithdrawQuote(quote.id)}>Withdraw</OriginalButton>}
                      {quote.status === 'accepted' && <OriginalButton variant="positive" disabled={convertingId === quote.id} onClick={() => void handleConvertToJob(quote)}>{convertingId === quote.id ? 'Converting…' : 'Convert to Job'}</OriginalButton>}
                    </div>);
  const quoteAmountLabel=(amount:number|null,currency:string)=>{if(amount===null||!Number.isFinite(amount)||!currency)return 'Not supplied';try{return new Intl.NumberFormat('en-GB',{style:'currency',currency}).format(amount)}catch{return 'Currency unavailable'}};
  return (
    <ProtectedRoute>
      <div className="hercules-original-surface"><PageContainer>{companyId && <CorporateRequests key={companyId} companyId={companyId}/>}
        {!isSupabaseConfigured && <AlertBanner tone="warning">Supabase is not configured for this workspace.</AlertBanner>}
        {flowMessage && <AlertBanner tone="success">{flowMessage}</AlertBanner>}
        {flowError && <AlertBanner tone="danger">{flowError}</AlertBanner>}

        <OriginalQuotes
          rows={quotesAvailable ? filteredQuotes : []}
          available={quotesAvailable}
          loading={loading}
          metrics={quoteMetrics}
          tabs={QUOTE_TABS.map(t=>({value:t.id,label:t.label,count:quotesAvailable?quotes.filter(q=>t.statuses.includes(q.status)).length:undefined}))}
          tab={activeTab} onTab={setActiveTab}
          search={searchTerm} onSearch={setSearchTerm}
          page={safeQuotePage} onPage={setQuotePage}
          actions={quoteActions} amount={quoteAmountLabel}
          refresh={()=>void loadQuotes()} create={()=>setShowModal(true)}
          canCreate={Boolean(companyId)&&hasSupabaseSession}
          filters={<><NativeSelect className="w-full" aria-label="Vehicle" value={vehicleFilter} onChange={e=>setVehicleFilter(e.target.value)}><option value="all">Any vehicle</option>{VEHICLE_GROUPS.map(([group,options])=><optgroup key={group} label={group}>{options.map(([label,value])=><option key={value} value={value}>{label}</option>)}</optgroup>)}</NativeSelect><OriginalButton variant="secondary" onClick={clearFilters}>Clear filters</OriginalButton></>}
        />
        <Dialog open={showModal} onOpenChange={open=>{if(!open&&!savingQuote){setShowModal(false);setError('')}}}>
          <DialogContent showCloseButton={!savingQuote} className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader><DialogTitle>New Quote</DialogTitle><DialogDescription>Prepare a quotation for an authorised company and customer.</DialogDescription></DialogHeader>
            <div className="space-y-3">                {error && <AlertBanner tone="danger">{error}</AlertBanner>}
                <QuoteField label="Company *"><NativeSelect className="w-full"  value={formData.company_id} onChange={(event) => setFormData({ ...formData, company_id: event.target.value })}><option value="">Select a company…</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</NativeSelect></QuoteField>
                <QuoteField label="Customer Name *"><Input  value={formData.customer_name} onChange={(event) => setFormData({ ...formData, customer_name: event.target.value })} /></QuoteField>
                <div className="grid gap-3 sm:grid-cols-2">
                  <QuoteField label="Email"><Input  type="email" value={formData.customer_email} onChange={(event) => setFormData({ ...formData, customer_email: event.target.value })} /></QuoteField>
                  <QuoteField label="Phone"><Input  value={formData.customer_phone} onChange={(event) => setFormData({ ...formData, customer_phone: event.target.value })} /></QuoteField>
                </div>
                <QuoteField label="Pickup Location"><Input  value={formData.pickup_location} onChange={(event) => setFormData({ ...formData, pickup_location: event.target.value })} /></QuoteField>
                <QuoteField label="Delivery Location"><Input  value={formData.delivery_location} onChange={(event) => setFormData({ ...formData, delivery_location: event.target.value })} /></QuoteField>
                <div className="grid gap-3 sm:grid-cols-2">
                  <QuoteField label="Vehicle Type"><NativeSelect className="w-full"  value={formData.vehicle_type} onChange={(event) => setFormData({ ...formData, vehicle_type: event.target.value as VehicleType })}>{VEHICLE_GROUPS.map(([group, options]) => <optgroup key={group} label={group}>{options.map(([label, value]) => <option key={value} value={value}>{label}</option>)}</optgroup>)}</NativeSelect></QuoteField>
                  <QuoteField label="Cargo Type"><NativeSelect className="w-full"  value={formData.cargo_type} onChange={(event) => setFormData({ ...formData, cargo_type: event.target.value as CargoType })}>{CARGO_TYPES.map((type) => <option key={type} value={type}>{type.replace(/_/g, ' ')}</option>)}</NativeSelect></QuoteField>
                </div>
                <QuoteField label="Amount (£)"><Input  type="number" step="0.01" value={formData.amount} onChange={(event) => setFormData({ ...formData, amount: event.target.value })} /></QuoteField>
              </div>
              <DialogFooter>
                <OriginalButton variant="secondary" onClick={() => { setShowModal(false); setError(''); }}>Cancel</OriginalButton>
                <OriginalButton variant="positive" disabled={savingQuote} onClick={() => void handleCreate()}>{savingQuote ? 'Creating?' : 'Create Quote'}</OriginalButton></DialogFooter></DialogContent></Dialog>
      </PageContainer></div>
    </ProtectedRoute>
  );
}

function QuoteField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2 text-sm font-medium"><span>{label}</span>{children}</label>;
}
