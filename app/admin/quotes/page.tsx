'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import CorporateRequests from './CorporateRequests';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import type { Quote, VehicleType, CargoType, Company } from '../../../lib/types/database';
import { VEHICLE_GROUPS, VEHICLE_TYPE_LABELS } from '../../../lib/vehicleTypes';
import { useAuth } from '../../components/AuthContext';
import {resolveWorkspaceRole} from '../../../lib/workspaceRole';
import {FilePen,Send,Award,XCircle} from 'lucide-react';
import ExchangeRegister from '../../components/workspace/hercules/exchange-register';
import KpiCard from '../../components/workspace/hercules/kpi-card';
import {customerQuoteMetrics,uniqueRecords} from '../../components/workspace/hercules/commercial-register-model';
import { getAccessToken } from '../_lib/getAccessToken';
import {
  ActionButton,
  AlertBanner,
  DataTable,
  EmptyState,
  PageFrame,
  StatusBadge,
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
  const paginatedQuotes = filteredQuotes.slice(safeQuotePage * QUOTES_PER_PAGE, (safeQuotePage + 1) * QUOTES_PER_PAGE);

  const clearFilters = () => {
    setSearchTerm('');
    setVehicleFilter('all');
  };

  const quotesAvailable=Boolean(companyId)&&quotesLoadedFor===companyId&&!loading;
  const quoteMetrics=customerQuoteMetrics(quotes,companyId,quotesAvailable);
  const quoteActions=(quote:Quote)=>(<div key="actions" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {quote.status === 'draft' && <ActionButton tone="primary" onClick={() => void handleUpdateStatus(quote.id, 'sent')}>Send</ActionButton>}
                      {(quote.status === 'draft' || quote.status === 'sent') && <ActionButton tone="success" onClick={() => void handleUpdateStatus(quote.id, 'accepted')}>Accept</ActionButton>}
                      {(quote.status === 'draft' || quote.status === 'sent') && <ActionButton tone="danger" onClick={() => void handleUpdateStatus(quote.id, 'declined')}>Decline</ActionButton>}
                      {quote.status === 'sent' && <ActionButton tone="warning" onClick={() => void handleReviseQuote(quote.id)}>Revise</ActionButton>}
                      {(quote.status === 'draft' || quote.status === 'sent' || quote.status === 'accepted') && <ActionButton tone="secondary" onClick={() => void handleWithdrawQuote(quote.id)}>Withdraw</ActionButton>}
                      {quote.status === 'accepted' && <ActionButton tone="success" disabled={convertingId === quote.id} onClick={() => void handleConvertToJob(quote)}>{convertingId === quote.id ? 'Converting…' : 'Convert to Job'}</ActionButton>}
                    </div>);
  const quoteAmountLabel=(amount:number|null,currency:string)=>{if(amount===null||!Number.isFinite(amount)||!currency)return 'Not supplied';try{return new Intl.NumberFormat('en-GB',{style:'currency',currency}).format(amount)}catch{return 'Currency unavailable'}};
  return (
    <ProtectedRoute>
      <PageFrame>{companyId && <CorporateRequests key={companyId} companyId={companyId}/>}
        {!isSupabaseConfigured && <AlertBanner tone="warning">Supabase is not configured for this workspace.</AlertBanner>}
        {flowMessage && <AlertBanner tone="success">{flowMessage}</AlertBanner>}
        {flowError && <AlertBanner tone="danger">{flowError}</AlertBanner>}

        {companyAdmin ? <ExchangeRegister title="Customer Quotes" description="Manage customer quotations from draft through conversion into a confirmed booking." actions={<div className="xd-exchange-search"><button type="button" className="xd-exchange-button" disabled={loading} onClick={()=>void loadQuotes()}>{loading?'Refreshing...':'Refresh'}</button><button type="button" className="xd-exchange-button" data-primary="true" disabled={!companyId||!hasSupabaseSession} onClick={()=>setShowModal(true)}>+ New Quote</button></div>} kpis={<div className="xd-exchange-kpis">
<KpiCard label="Draft quotes" value={quoteMetrics?.draft??null} icon={<FilePen size={16}/>} onSelect={()=>setActiveTab('received')} selected={activeTab==='received'}/>
<KpiCard label="Submitted" value={quoteMetrics?.sent??null} icon={<Send size={16}/>} tone="accent" onSelect={()=>setActiveTab('submitted')} selected={activeTab==='submitted'}/>
<KpiCard label="Accepted / converted" value={quoteMetrics?.accepted??null} icon={<Award size={16}/>} tone="success" onSelect={()=>setActiveTab('archived')} selected={activeTab==='archived'}/>
<KpiCard label="Declined / withdrawn" value={quoteMetrics?.declined??null} icon={<XCircle size={16}/>} tone="neutral"/>
</div>} filters={<><div className="xd-exchange-toolbar"><div className="xd-exchange-tabs" role="tablist" aria-label="Quote statuses">{QUOTE_TABS.map(tab=><button type="button" role="tab" key={tab.id} aria-selected={activeTab===tab.id} onClick={()=>setActiveTab(tab.id)}>{tab.label}</button>)}</div><div className="xd-exchange-search"><input aria-label="Search customer quotes" placeholder="Customer, route or email" type="search" value={searchTerm} onChange={e=>setSearchTerm(e.target.value)}/><button className="xd-exchange-button" type="button" onClick={clearFilters}>Clear filters</button></div></div><div className="xd-exchange-filter-grid"><label>Vehicle<select value={vehicleFilter} onChange={e=>setVehicleFilter(e.target.value)}><option value="all">Any vehicle</option>{VEHICLE_GROUPS.map(([group,options])=><optgroup key={group} label={group}>{options.map(([label,value])=><option key={value} value={value}>{label}</option>)}</optgroup>)}</select></label></div></>}>
<div className="xd-exchange-scroll"><table className="xd-exchange-table" aria-label="Customer quotes"><thead><tr>{['Customer','Route','Vehicle','Amount','Status','Created','Actions'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>
{quotesAvailable&&paginatedQuotes.map(quote=><tr key={quote.id}><td><strong>{quote.customer_name||'Not supplied'}</strong></td><td className="xd-route">{quote.pickup_location||'Not set'}<small>to {quote.delivery_location||'Not set'}</small></td><td>{(quote.vehicle_type&&VEHICLE_TYPE_LABELS[quote.vehicle_type])||quote.vehicle_type?.replace(/_/g,' ')||'Not supplied'}</td><td>{quoteAmountLabel(quote.amount,quote.currency)}</td><td><StatusBadge value={quote.status}/></td><td>{new Date(quote.created_at).toLocaleDateString('en-GB')}</td><td>{quoteActions(quote)}</td></tr>)}
{(!quotesAvailable||!paginatedQuotes.length)&&<tr><td colSpan={7} className="xd-exchange-empty" role="status">{loading?'Loading quotes...':!quotesAvailable?'Customer quotes unavailable. Refresh to retry.':'No quotes in this view. Adjust filters or choose another status.'}</td></tr>}
</tbody></table></div>
{quotesAvailable&&<div className="xd-exchange-toolbar"><span>{filteredQuotes.length} quotes - page {safeQuotePage+1} of {totalQuotePages}</span><div className="xd-exchange-search"><button type="button" className="xd-exchange-button" disabled={safeQuotePage===0} onClick={()=>setQuotePage(previous=>Math.max(0,previous-1))}>Previous</button><button type="button" className="xd-exchange-button" disabled={safeQuotePage>=totalQuotePages-1} onClick={()=>setQuotePage(previous=>Math.min(totalQuotePages-1,previous+1))}>Next</button></div></div>}
</ExchangeRegister> : <div className="workspace-board-layout">
          <aside className="workspace-filter-rail" aria-label="Quote filters">
            <div className="workspace-filter-rail__header">Filter Quotes</div>
            <div className="workspace-filter-rail__body">
              <label>
                CUSTOMER / LOCATION
                <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Customer, route or email" />
              </label>
              <label>
                VEHICLE
                <select value={vehicleFilter} onChange={(event) => setVehicleFilter(event.target.value)}>
                  <option value="all">Any vehicle</option>
                  {VEHICLE_GROUPS.map(([group, options]) => (
                    <optgroup key={group} label={group}>
                      {options.map(([label, value]) => <option key={value} value={value}>{label}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              <div style={{ fontSize: 11, color: '#64748b', lineHeight: '15px' }}>Filters apply live to the current status tab.</div>
              <ActionButton tone="secondary" onClick={clearFilters}>Clear filters</ActionButton>
            </div>
          </aside>

          <main style={{ minWidth: 0 }}>
            <div className="workspace-tab-strip cx-quote-state-tabs" role="tablist" aria-label="Quote statuses">
              {QUOTE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  data-active={activeTab === tab.id ? 'true' : 'false'}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
              <span className="cx-quote-state-tabs__action">
                <button type="button" className="cx-expand-entries-control" onClick={() => void loadQuotes()} disabled={loading}>{loading ? 'Refreshing...' : 'Refresh'}</button>
                <ActionButton tone="success" onClick={() => setShowModal(true)}>New Quote</ActionButton>
              </span>
            </div>

            {loading ? (
              <div className="workspace-panel"><EmptyState compact title="Loading quotes…" /></div>
            ) : paginatedQuotes.length === 0 ? (
              <div className="workspace-panel"><EmptyState compact title="No quotes in this view" description="Adjust the filters or choose another status." /></div>
            ) : (
              <div className="workspace-panel" style={{ padding: 0, overflow: 'hidden' }}>
                <DataTable
                  columns={['Customer', 'Pickup', 'Delivery', 'Vehicle', 'Amount', 'Status', 'Created', 'Actions']}
                  rows={paginatedQuotes.map((quote) => [
                    <strong key="customer">{quote.customer_name || '—'}</strong>,
                    quote.pickup_location || '—',
                    quote.delivery_location || '—',
                    (quote.vehicle_type && VEHICLE_TYPE_LABELS[quote.vehicle_type]) || quote.vehicle_type?.replace(/_/g, ' ') || '—',
                    quote.amount != null ? `£${quote.amount.toFixed(2)}` : '—',
                    <StatusBadge key="status" value={quote.status} />,
                    new Date(quote.created_at).toLocaleDateString('en-GB'),
                    quoteActions(quote),
                  ])}
                />
              </div>
            )}

            {!loading && filteredQuotes.length > QUOTES_PER_PAGE && (
              <div style={{ minHeight: 32, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 11, color: '#64748b' }}>
                <span>Showing {safeQuotePage * QUOTES_PER_PAGE + 1}–{Math.min((safeQuotePage + 1) * QUOTES_PER_PAGE, filteredQuotes.length)} of {filteredQuotes.length}</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <ActionButton tone="secondary" onClick={() => setQuotePage((previous) => Math.max(previous - 1, 0))} disabled={safeQuotePage === 0}>Previous</ActionButton>
                  <ActionButton tone="secondary" onClick={() => setQuotePage((previous) => Math.min(previous + 1, totalQuotePages - 1))} disabled={safeQuotePage >= totalQuotePages - 1}>Next</ActionButton>
                </div>
              </div>
            )}
          </main>
        </div>}

        {showModal && (
          <div className="carrier-register-modal-overlay">
            <div className="carrier-register-modal" role="dialog" aria-modal="true" aria-labelledby="carrier-new-quote-title" style={{ maxWidth: 560 }}>
              <div className="carrier-register-modal__header">
                <h2 id="carrier-new-quote-title" style={{ margin: 0 }}>New Quote</h2>
                <button type="button" aria-label="Close quote editor" onClick={() => { setShowModal(false); setError(''); }}>×</button>
              </div>
              <div className="carrier-register-modal__body">
                {error && <AlertBanner tone="danger">{error}</AlertBanner>}
                <QuoteField label="Company *"><select style={modalControl} value={formData.company_id} onChange={(event) => setFormData({ ...formData, company_id: event.target.value })}><option value="">Select a company…</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select></QuoteField>
                <QuoteField label="Customer Name *"><input style={modalControl} value={formData.customer_name} onChange={(event) => setFormData({ ...formData, customer_name: event.target.value })} /></QuoteField>
                <div style={modalFieldPairStyle}>
                  <QuoteField label="Email"><input style={modalControl} type="email" value={formData.customer_email} onChange={(event) => setFormData({ ...formData, customer_email: event.target.value })} /></QuoteField>
                  <QuoteField label="Phone"><input style={modalControl} value={formData.customer_phone} onChange={(event) => setFormData({ ...formData, customer_phone: event.target.value })} /></QuoteField>
                </div>
                <QuoteField label="Pickup Location"><input style={modalControl} value={formData.pickup_location} onChange={(event) => setFormData({ ...formData, pickup_location: event.target.value })} /></QuoteField>
                <QuoteField label="Delivery Location"><input style={modalControl} value={formData.delivery_location} onChange={(event) => setFormData({ ...formData, delivery_location: event.target.value })} /></QuoteField>
                <div style={modalFieldPairStyle}>
                  <QuoteField label="Vehicle Type"><select style={modalControl} value={formData.vehicle_type} onChange={(event) => setFormData({ ...formData, vehicle_type: event.target.value as VehicleType })}>{VEHICLE_GROUPS.map(([group, options]) => <optgroup key={group} label={group}>{options.map(([label, value]) => <option key={value} value={value}>{label}</option>)}</optgroup>)}</select></QuoteField>
                  <QuoteField label="Cargo Type"><select style={modalControl} value={formData.cargo_type} onChange={(event) => setFormData({ ...formData, cargo_type: event.target.value as CargoType })}>{CARGO_TYPES.map((type) => <option key={type} value={type}>{type.replace(/_/g, ' ')}</option>)}</select></QuoteField>
                </div>
                <QuoteField label="Amount (£)"><input style={modalControl} type="number" step="0.01" value={formData.amount} onChange={(event) => setFormData({ ...formData, amount: event.target.value })} /></QuoteField>
              </div>
              <div className="carrier-register-modal__footer">
                <ActionButton tone="secondary" onClick={() => { setShowModal(false); setError(''); }}>Cancel</ActionButton>
                <ActionButton tone="success" disabled={savingQuote} onClick={() => void handleCreate()}>{savingQuote ? 'Creating?' : 'Create Quote'}</ActionButton>
              </div>
            </div>
          </div>
        )}
      </PageFrame>
    </ProtectedRoute>
  );
}

function QuoteField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label style={{ display: 'grid', gap: 4, fontSize: 11, fontWeight: 700, color: '#334155' }}><span>{label}</span>{children}</label>;
}

const modalFieldPairStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))',
  gap: 'var(--ws-gap-internal, 8px)',
};

const modalControl: React.CSSProperties = {
  width: '100%',
  minHeight: 32,
  boxSizing: 'border-box',
  border: '1px solid #cfd7e3',
  borderRadius: 4,
  padding: '5px 8px',
  background: '#fff',
  color: '#172033',
  fontSize: 'var(--ws-font-body, 12px)',
};
