'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabaseClient';
import { MemberIdentityLink } from '../../components/workspace/MemberProfile';
import { useCompanyWorkspaceData } from '../../components/workspace/useCompanyWorkspaceData';
import DataTable from '../../components/workspace/hercules/original/components/data-table';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';
import TableToolbar from '../../components/workspace/hercules/original/components/table-toolbar';

type BidderIdentity = {
  bidId: string;
  companyId: string | null;
  driverId: string | null;
  companyName: string | null;
  personName: string | null;
  displayName: string;
};

const money = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value)
    ? new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value)
    : 'Not supplied';

export default function CustomerNetworkPage() {
  const router = useRouter();
  const data = useCompanyWorkspaceData();
  const [companySearch, setCompanySearch] = useState('');
  const [relationship, setRelationship] = useState<'all' | 'booked' | 'quoted'>('all');
  const [identities, setIdentities] = useState<Map<string, BidderIdentity>>(new Map());
  const [identityError, setIdentityError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!data.bids.length) { setIdentities(new Map()); setIdentityError(''); return; }
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) { setIdentityError('Member identities are unavailable until the session is refreshed.'); return; }
      const response = await fetch('/api/workspace/bids/identities', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const payload = await response.json().catch(() => ({})) as { identities?: BidderIdentity[]; error?: string };
      if (cancelled) return;
      if (!response.ok) { setIdentityError(payload.error ?? 'Member identities could not be resolved.'); return; }
      setIdentities(new Map((payload.identities ?? []).map((identity) => [identity.bidId, identity])));
      setIdentityError('');
    };
    void load();
    return () => { cancelled = true; };
  }, [data.bids]);

  const carriers = useMemo(() => {
    const map = new Map<string, {
      key: string;
      companyId: string | null;
      driverId: string | null;
      ownerDriver: boolean;
      name: string;
      quotes: number;
      accepted: number;
      latestPrice: number | null;
      jobIds: Set<string>;
    }>();

    for (const bid of data.bids) {
      const identity = identities.get(bid.id);
      const ownerDriver = !bid.company_id && Boolean(identity?.driverId);
      const companyId = bid.company_id ?? (!ownerDriver ? identity?.companyId ?? null : null);
      const driverId = ownerDriver ? identity?.driverId ?? null : null;
      const name = ownerDriver
        ? (identity?.personName || identity?.displayName || 'Owner Driver')
        : (identity?.companyName || bid.companies?.name?.trim() || identity?.displayName || 'Carrier profile incomplete');
      const key = companyId || driverId || bid.company_id || bid.id;
      const row = map.get(key) ?? { key, companyId, driverId, ownerDriver, name, quotes: 0, accepted: 0, latestPrice: null, jobIds: new Set<string>() };
      row.quotes += 1;
      if (bid.status === 'accepted') row.accepted += 1;
      const price = Number(bid.bid_price_gbp ?? bid.amount ?? 0);
      if (price > 0 && row.latestPrice == null) row.latestPrice = price;
      row.jobIds.add(bid.job_id);
      map.set(key, row);
    }

    return [...map.values()].sort((a, b) => b.accepted - a.accepted || b.quotes - a.quotes || a.name.localeCompare(b.name));
  }, [data.bids, identities]);

  const visibleCarriers = useMemo(() => {
    const needle = companySearch.trim().toLowerCase();
    return carriers.filter((carrier) => {
      if (needle && !`${carrier.name} ${carrier.companyId ?? ''} ${carrier.driverId ?? ''}`.toLowerCase().includes(needle)) return false;
      if (relationship === 'booked' && carrier.accepted === 0) return false;
      if (relationship === 'quoted' && carrier.accepted > 0) return false;
      return true;
    });
  }, [carriers, companySearch, relationship]);

  return (
    <PageContainer className="hercules-original-surface">
      <PageHeader
        title="Companies"
        description="Carrier companies and owner drivers that quoted for or were booked on your transport requests."
        meta={<span>{visibleCarriers.length} member relationship{visibleCarriers.length === 1 ? '' : 's'} · {carriers.length} authorised relationship record{carriers.length === 1 ? '' : 's'}</span>}
        actions={<Button variant="secondary" onClick={() => void data.refresh()}>Refresh</Button>}
      />
      {identityError && <Alert>{identityError}</Alert>}
      <Panel>
        <TableToolbar
          search={companySearch}
          onSearch={setCompanySearch}
          placeholder="Company, owner driver or member ID"
          value={relationship}
          onChange={setRelationship}
          filters={[
            { value: 'all', label: 'All relationships' },
            { value: 'booked', label: 'Booked carriers' },
            { value: 'quoted', label: 'Quote activity only' },
          ]}
        >
          <Button variant="secondary" onClick={() => { setCompanySearch(''); setRelationship('all'); }}>Clear</Button>
        </TableToolbar>
        <DataTable
          rows={visibleCarriers}
          rowKey={carrier => carrier.key}
          columns={[
            { key: 'member', header: 'Member', cell: carrier => <strong><MemberIdentityLink companyId={carrier.ownerDriver ? null : carrier.companyId} driverId={carrier.ownerDriver ? carrier.driverId : null}>{carrier.name}</MemberIdentityLink></strong> },
            { key: 'loads', header: 'Loads quoted', cell: carrier => carrier.jobIds.size },
            { key: 'quotes', header: 'Quotes', cell: carrier => carrier.quotes },
            { key: 'accepted', header: 'Accepted', cell: carrier => carrier.accepted },
            { key: 'price', header: 'Latest visible price', cell: carrier => money(carrier.latestPrice) },
            { key: 'relationship', header: 'Relationship', cell: carrier => <StatusBadge tone={carrier.accepted > 0 ? 'success' : 'info'}>{carrier.accepted > 0 ? 'Booked carrier' : 'Quote activity'}</StatusBadge> },
            { key: 'action', header: 'Action', cell: () => <Button variant="secondary" onClick={() => router.push('/customer/quotes')}>View quote activity</Button> },
          ]}
          emptyTitle={data.loading ? 'Loading carrier relationships…' : 'No members in this view'}
          emptyDescription={carriers.length === 0 ? 'Carrier companies and owner drivers appear here after they submit quotes on your loads.' : 'Adjust the member or relationship filter.'}
        />
      </Panel>
    </PageContainer>
  );
}
