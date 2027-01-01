'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { classifyWorkspaceJobStage } from '../../../lib/jobs/workspaceJobStage';
import { isSupabaseConfigured, supabase } from '../../../lib/supabaseClient';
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

type CustomerRow = {
  name: string;
  jobs: number;
  open: number;
  awarded: number;
  active: number;
  completed: number;
  budgetValue: number;
  last: string | null;
};

type SavedCustomer = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
};

const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';
const money = (value: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value);

export default function BrokerCustomersPage() {
  const router = useRouter();
  const { user } = useAuth();
  const data = useCompanyWorkspaceData();
  const [search, setSearch] = useState('');
  const [activity, setActivity] = useState<'all' | 'active' | 'completed'>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [savedCustomers, setSavedCustomers] = useState<SavedCustomer[]>([]);
  const [customerError, setCustomerError] = useState('');
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [customerForm, setCustomerForm] = useState({ name: '', email: '', phone: '', address: '', notes: '' });

  useEffect(() => {
    let cancelled = false;
    const loadCustomers = async () => {
      if (!data.companyId || !isSupabaseConfigured) {
        setSavedCustomers([]);
        return;
      }
      const { data: rows, error } = await supabase
        .from('company_customers')
        .select('id,name,email,phone,address,notes,created_at')
        .eq('company_id', data.companyId)
        .order('name');
      if (cancelled) return;
      if (error) {
        setCustomerError(error.message);
        setSavedCustomers([]);
        return;
      }
      setCustomerError('');
      setSavedCustomers((rows ?? []) as SavedCustomer[]);
    };
    void loadCustomers();
    return () => { cancelled = true; };
  }, [data.companyId]);

  const customers = useMemo(() => {
    const map = new Map<string, CustomerRow>();
    for (const saved of savedCustomers) {
      map.set(saved.name, { name: saved.name, jobs: 0, open: 0, awarded: 0, active: 0, completed: 0, budgetValue: 0, last: saved.created_at });
    }
    for (const job of data.jobs) {
      const name = job.client_name?.trim() || 'Unassigned customer';
      const stage = classifyWorkspaceJobStage(job);
      const current = map.get(name) ?? { name, jobs: 0, open: 0, awarded: 0, active: 0, completed: 0, budgetValue: 0, last: null };
      current.jobs += 1;
      if (stage === 'open') current.open += 1;
      if (stage === 'awarded' || stage === 'allocated') current.awarded += 1;
      if (stage === 'in_progress') current.active += 1;
      if (stage === 'completed') current.completed += 1;
      current.budgetValue += Number(job.budget_amount ?? 0);
      const candidate = job.updated_at ?? job.created_at ?? null;
      if (candidate && (!current.last || candidate > current.last)) current.last = candidate;
      map.set(name, current);
    }
    return [...map.values()].sort((a, b) => String(b.last ?? '').localeCompare(String(a.last ?? '')));
  }, [data.jobs, savedCustomers]);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return customers.filter((customer) => {
      if (term && !customer.name.toLowerCase().includes(term)) return false;
      if (activity === 'active' && customer.active === 0) return false;
      if (activity === 'completed' && customer.completed === 0) return false;
      return true;
    });
  }, [activity, customers, search]);

  const saveCustomer = async () => {
    const name = customerForm.name.trim();
    if (!name) {
      setCustomerError('Customer name is required.');
      return;
    }
    if (!data.companyId || !isSupabaseConfigured) {
      setCustomerError('Company workspace is not available.');
      return;
    }
    setSavingCustomer(true);
    setCustomerError('');
    const { data: row, error } = await supabase
      .from('company_customers')
      .insert({
        company_id: data.companyId,
        name,
        email: customerForm.email.trim() || null,
        phone: customerForm.phone.trim() || null,
        address: customerForm.address.trim() || null,
        notes: customerForm.notes.trim() || null,
        created_by: user?.id ?? null,
      })
      .select('id,name,email,phone,address,notes,created_at')
      .single();
    setSavingCustomer(false);
    if (error) {
      setCustomerError(error.code === '23505' ? 'This customer already exists in the company customer book.' : error.message);
      return;
    }
    setSavedCustomers((current) => [...current, row as SavedCustomer].sort((a, b) => a.name.localeCompare(b.name)));
    setCustomerForm({ name: '', email: '', phone: '', address: '', notes: '' });
    setShowAddCustomer(false);
  };

  const savedByName = useMemo(() => new Map(savedCustomers.map((customer) => [customer.name, customer])), [savedCustomers]);

  const field=(key:keyof typeof customerForm,label:string,type='text')=><label className="grid gap-1.5 text-sm">{label}<Input type={type} value={customerForm[key]} onChange={e=>setCustomerForm(current=>({...current,[key]:e.target.value}))}/></label>;
  const selected=rows.find(row=>row.name===expanded);
  const saved=selected?savedByName.get(selected.name):undefined;
  const columns:Column<CustomerRow>[]=[
    {key:'customer',header:'Customer',cell:row=><strong>{row.name}</strong>,sortValue:row=>row.name},
    {key:'jobs',header:'Managed loads',cell:row=>row.jobs,sortValue:row=>row.jobs},
    {key:'active',header:'Operational work',cell:row=><div className="space-y-1"><strong>{row.active} active</strong><div className="text-xs text-muted-foreground">{row.awarded} awarded / allocated · {row.open} open</div></div>,sortValue:row=>row.active},
    {key:'budget',header:'Customer budgets',align:'right',cell:row=><div>{money(row.budgetValue)}<div className="text-xs text-muted-foreground">{row.completed} completed</div></div>,sortValue:row=>row.budgetValue},
    {key:'last',header:'Last activity',cell:row=>when(row.last),sortValue:row=>row.last??''},
    {key:'status',header:'Status',cell:row=><StatusBadge tone={row.active?'success':row.awarded?'info':'neutral'}>{row.active?'Active execution':row.awarded?'Awarded work':savedByName.has(row.name)?'Saved customer':'Relationship'}</StatusBadge>},
    {key:'action',header:'',align:'right',cell:row=><Button size="sm" variant="secondary" aria-expanded={expanded===row.name} onClick={()=>setExpanded(expanded===row.name?null:row.name)}>{expanded===row.name?'Close':'Details'}</Button>}
  ];
  return <div className="hercules-original-surface"><PageContainer>
    <PageHeader eyebrow="Broker customers" title="Customers" description="Customer book plus relationships derived from broker-managed transport activity." actions={<Button onClick={()=>setShowAddCustomer(true)}>+ Add Customer</Button>}/>
    {data.error&&<Alert>{data.error}</Alert>}{customerError&&<Alert variant="destructive">{customerError}</Alert>}
    {showAddCustomer&&<Panel title="Add Customer" bodyClassName="p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {field('name','Customer name')}{field('email','Email','email')}{field('phone','Phone')}{field('address','Address')}
        <label className="grid gap-1.5 text-sm sm:col-span-2">Notes<Textarea value={customerForm.notes} onChange={e=>setCustomerForm(current=>({...current,notes:e.target.value}))}/></label>
        <div className="flex flex-wrap justify-end gap-2 sm:col-span-2"><Button variant="secondary" onClick={()=>setShowAddCustomer(false)}>Cancel</Button><Button disabled={savingCustomer} onClick={()=>void saveCustomer()}>{savingCustomer?'Saving...':'Add Customer'}</Button></div>
      </div>
    </Panel>}
    <Panel title="Customer book" description={rows.length+' customer relationships from your customer book and job history'}>
      <TableToolbar search={search} onSearch={setSearch} placeholder="Customer name" value={activity} onChange={setActivity} filters={[{value:'all',label:'All relationships'},{value:'active',label:'Active execution'},{value:'completed',label:'Completed history'}]}>
        <Button variant="secondary" onClick={()=>{setSearch('');setActivity('all');}}>Clear</Button>
      </TableToolbar>
      <DataTable rows={rows} columns={columns} rowKey={row=>row.name} emptyTitle="No matching customers" emptyDescription="Add a customer or adjust the filters."/>
    </Panel>
    {selected&&<Panel title={selected.name} description="Customer relationship detail" bodyClassName="space-y-4 p-4">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[
        ['Total loads',selected.jobs],['Open',selected.open],['Awarded / allocated',selected.awarded],['In execution',selected.active],['Completed',selected.completed],['Recorded customer budget',money(selected.budgetValue)],
        ...(saved?[['Contact',saved.email||saved.phone||'No contact details yet']]:[]),...(saved?.address?[['Address',saved.address]]:[])
      ].map(([label,value])=><div key={label} className="rounded-lg border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}</dl>
      <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={()=>router.push('/broker/loads?customer='+encodeURIComponent(selected.name))}>View loads</Button><Button onClick={()=>router.push('/broker/post-load?customer='+encodeURIComponent(selected.name))}>Post load for customer</Button><Button variant="secondary" onClick={()=>setExpanded(null)}>Close</Button></div>
    </Panel>}
  </PageContainer></div>;
}