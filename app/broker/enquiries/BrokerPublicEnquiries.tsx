'use client';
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


import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../components/AuthContext';
import { isSupabaseConfigured, supabase } from '../../../lib/supabaseClient';


type PublicEnquiry = {
  id: string;
  company_id: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  pickup_location: string | null;
  delivery_location: string | null;
  vehicle_type: string | null;
  cargo_type: string | null;
  amount: number | null;
  currency: string | null;
  status: string | null;
  notes: string | null;
  created_at: string;
};

type EnquiryTab = 'all' | 'new' | 'priced' | 'archived';

const when = (value: string) => new Date(value).toLocaleString('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const money = (amount: number | null, currency: string | null) =>
  typeof amount === 'number'
    ? new Intl.NumberFormat('en-GB', { style: 'currency', currency: currency || 'GBP' }).format(amount)
    : 'Not priced';

const statusOf = (value: string | null) => String(value || 'draft').toLowerCase();
const normaliseStatus = (value: string | null) => statusOf(value).replaceAll('_', ' ');

function matchesTab(row: PublicEnquiry, tab: EnquiryTab) {
  const status = statusOf(row.status);
  if (tab === 'all') return true;
  if (tab === 'new') return ['draft', 'new', 'pending', 'received'].includes(status);
  if (tab === 'priced') return typeof row.amount === 'number' && row.amount > 0 && !['archived', 'cancelled', 'closed'].includes(status);
  return ['archived', 'cancelled', 'closed', 'expired'].includes(status);
}

export default function BrokerPublicEnquiries() {
  const { user } = useAuth();
  const [rows, setRows] = useState<PublicEnquiry[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<EnquiryTab>('all');
  const [customer, setCustomer] = useState('');
  const [pickup, setPickup] = useState('');
  const [delivery, setDelivery] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [reference, setReference] = useState('');

  const load = async () => {
    if (!isSupabaseConfigured) {
      setError('Supabase is not configured for this workspace.');
      setLoading(false);
      return;
    }
    if (!user?.companyId) {
      setError('No active broker company is available for this account.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    const { data, error: queryError } = await supabase
      .from('quotes')
      .select('id,company_id,customer_name,customer_email,customer_phone,pickup_location,delivery_location,vehicle_type,cargo_type,amount,currency,status,notes,created_at')
      .eq('company_id', user.companyId)
      .order('created_at', { ascending: false })
      .limit(250);

    if (queryError) {
      setRows([]);
      setError(queryError.message || 'Unable to load public enquiries.');
    } else {
      setRows((data ?? []) as PublicEnquiry[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.companyId]);

  const filtered = useMemo(() => {
    const customerTerm = customer.trim().toLowerCase();
    const pickupTerm = pickup.trim().toLowerCase();
    const deliveryTerm = delivery.trim().toLowerCase();
    const vehicleTerm = vehicle.trim().toLowerCase();
    const referenceTerm = reference.trim().toLowerCase();

    return rows
      .filter((row) => matchesTab(row, tab))
      .filter((row) => !customerTerm || `${row.customer_name || ''} ${row.customer_email || ''}`.toLowerCase().includes(customerTerm))
      .filter((row) => !pickupTerm || String(row.pickup_location || '').toLowerCase().includes(pickupTerm))
      .filter((row) => !deliveryTerm || String(row.delivery_location || '').toLowerCase().includes(deliveryTerm))
      .filter((row) => !vehicleTerm || `${row.vehicle_type || ''} ${row.cargo_type || ''}`.toLowerCase().includes(vehicleTerm))
      .filter((row) => !referenceTerm || row.id.toLowerCase().includes(referenceTerm));
  }, [customer, delivery, pickup, reference, rows, tab, vehicle]);

  const counts = useMemo(() => ({
    all: rows.length,
    new: rows.filter((row) => matchesTab(row, 'new')).length,
    priced: rows.filter((row) => matchesTab(row, 'priced')).length,
    archived: rows.filter((row) => matchesTab(row, 'archived')).length,
  }), [rows]);

  const clearFilters = () => {
    setCustomer('');
    setPickup('');
    setDelivery('');
    setVehicle('');
    setReference('');
  };

  const tabs: Array<{ id: EnquiryTab; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'new', label: 'New', count: counts.new },
    { id: 'priced', label: 'Priced', count: counts.priced },
    { id: 'archived', label: 'Archived', count: counts.archived },
  ];

  const field=(label:string,value:string,set:(v:string)=>void,placeholder:string)=><label className="grid gap-1.5 text-sm">{label}<Input value={value} onChange={e=>set(e.target.value)} placeholder={placeholder}/></label>;
  const selected=filtered.find(row=>row.id===expanded);
  const columns:Column<PublicEnquiry>[]=[
    {key:'customer',header:'Customer / origin',cell:r=><div><strong>{r.customer_name||'Customer'}</strong><p className="text-xs text-muted-foreground">{r.pickup_location||'Collection not supplied'}</p></div>},
    {key:'destination',header:'Destination / vehicle',cell:r=><div><strong>{r.delivery_location||'Delivery not supplied'}</strong><p className="text-xs text-muted-foreground">{r.vehicle_type?.replaceAll('_',' ')||'Vehicle not specified'}</p></div>},
    {key:'price',header:'Customer price / carrier cost',cell:r=><div><strong>{money(r.amount,r.currency)}</strong><p className="text-xs text-muted-foreground">Carrier cost unavailable</p></div>,sortValue:r=>r.amount??null},
    {key:'margin',header:'Margin',cell:()=> 'Unavailable'},
    {key:'date',header:'Created',cell:r=>when(r.created_at),sortValue:r=>r.created_at},
    {key:'status',header:'Status',cell:r=><StatusBadge tone="neutral">{normaliseStatus(r.status)}</StatusBadge>},
    {key:'action',header:'',align:'right',cell:r=><Button size="sm" variant="secondary" aria-expanded={expanded===r.id} onClick={()=>setExpanded(expanded===r.id?null:r.id)}>{expanded===r.id?'Close':'Open'}</Button>}
  ];
  return <div className="hercules-original-surface"><PageContainer>
    <PageHeader eyebrow="Broker enquiries" title="Enquiries" description="Review customer transport requests, route details and commercial status." actions={<Button variant="secondary" disabled={loading} onClick={()=>void load()}>{loading?'Refreshing...':'Refresh'}</Button>}/>
    {error&&<Alert>{error}</Alert>}
    <Panel title="Enquiry register">
      <TableToolbar search={reference} onSearch={setReference} placeholder="Enquiry ID" value={tab} onChange={setTab} filters={tabs.map(t=>({value:t.id,label:t.label,count:loading?undefined:t.count}))}><Button variant="secondary" onClick={clearFilters}>Clear</Button></TableToolbar>
      <details className="border-b p-4"><summary className="cursor-pointer text-sm font-semibold">Additional filters</summary><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{field('Customer',customer,setCustomer,'Name / email')}{field('From',pickup,setPickup,'Collection location')}{field('To',delivery,setDelivery,'Delivery location')}{field('Vehicle / cargo',vehicle,setVehicle,'Vehicle or freight')}</div></details>
      <DataTable rows={filtered} columns={columns} rowKey={r=>r.id} emptyTitle={loading?'Loading enquiries...':'No matching enquiries'} emptyDescription="Adjust the filters or select another status."/>
    </Panel>
    {selected&&<Panel title={'Enquiry #'+selected.id.slice(0,8).toUpperCase()} description={when(selected.created_at)} bodyClassName="space-y-4 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ['Quote history','Current enquiry price: '+money(selected.amount,selected.currency)+'. Historical quote revisions unavailable.'],
          ['Carrier offers','Unavailable from enquiry dataset.'],['Booking','Unavailable from enquiry dataset.'],['POD','Unavailable until a real booked job is linked.'],['Customer invoice','Unavailable from enquiry dataset.'],['Carrier invoice','Unavailable from enquiry dataset.'],['Margin','Unavailable because carrier cost is not supplied.'],['Customer contact',(selected.customer_name||'Not recorded')+' · '+(selected.customer_email||'No email')+' · '+(selected.customer_phone||'No phone')],['Cargo',selected.cargo_type||'Cargo not specified']
        ].map(([label,value])=><div className="rounded-lg border p-3" key={label}><p className="text-xs text-muted-foreground">{label}</p><p>{value}</p></div>)}
      </div>
      <div className="rounded-lg border p-3"><p className="font-semibold">Request notes</p><p className="whitespace-pre-wrap">{selected.notes||'No notes supplied'}</p></div>
      <div className="flex flex-wrap gap-2">{selected.customer_phone&&<Button onClick={()=>{window.location.href='tel:'+selected.customer_phone;}}>Call customer</Button>}{selected.customer_email&&<Button variant="secondary" onClick={()=>{window.location.href='mailto:'+selected.customer_email;}}>Email customer</Button>}</div>
    </Panel>}
  </PageContainer></div>;
}