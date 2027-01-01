'use client';
import {useContext,useEffect,useMemo,useState} from 'react';
import {AppRouterContext} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {PathnameContext,SearchParamsContext} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import {useAuth} from '../AuthContext';
import SuperAdminDirectoryPage from '../../super-admin/directory/page';
import SuperAdminDashboardPage from '../../super-admin/page';
import SuperAdminWorkspaceShell from '../../super-admin/_components/SuperAdminWorkspaceShell';
import CorporateShell from '../../corporate-customer/_components/CorporateShell';
import CorporateDashboard from '../../corporate-customer/_components/CorporateDashboard';
import { SuperAdminPage, SuperAdminPageHeader, SuperAdminSectionCard, SuperAdminMetricGrid, SuperAdminMetricCard, SuperAdminDataGrid, SuperAdminStatusBadge, SuperAdminPager } from '../../super-admin/_components/SuperAdminEnterprisePrimitives';
import { ActionConfirmModal } from '../../super-admin/_components/ActionConfirmModal';
import PlatformEntityLink from '../../super-admin/_components/control-plane/PlatformEntityLink';
import { Button } from './hercules/original/components/ui/button';
import { Input } from './hercules/original/components/ui/input';

// Exclusively imported by the exact loopback-only development fixture route.
// Super Admin uses real AuthContext and its real role gate; no fixture role override.
// Corporate shell receives a synthetic account label only. It is not a corporate server-session test.
export default function ExtendedWorkspaceFixture({role,screen}:{role:'super-admin'|'corporate-customer';screen:'directory'|'controls'|'dashboard'}) {
  const actual = useContext(AppRouterContext);
  const { user, isLoading } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [path, setPath] = useState(role === 'super-admin' ? (screen === 'directory' ? '/super-admin/directory' : screen === 'dashboard' ? '/super-admin' : '/super-admin/operations/control-centre') : '/visual-fixture/corporate-customer');
  const [target, setTarget] = useState('');
  const [showConfirmation,setShowConfirmation] = useState(false);
  const [settled,setSettled] = useState('');
  const [refreshes,setRefreshes] = useState(0);
  const [page,setPage] = useState(1);
  const [filter,setFilter] = useState('');
  useEffect(() => { setMounted(true); const refresh=()=>setRefreshes(n=>n+1); window.addEventListener('xdrive-super-admin-refresh-live-data',refresh); return()=>window.removeEventListener('xdrive-super-admin-refresh-live-data',refresh); }, []);
  const router = useMemo(() => actual ? { ...actual, push: (href:string) => { setTarget(href); setPath(href.split('?')[0]); }, replace: (href:string) => { setTarget(href); setPath(href.split('?')[0]); } } : null, [actual]);
  const params = useMemo(() => new URLSearchParams(), []);
  if (!mounted || !router) return null;
  const authorized = !isLoading && user?.workspaceRole === 'platform_owner';
  const rows = [{id:'11111111-1111-4111-8111-111111111111',name:'Fixture record',status:'Review required'},{id:'33333333-3333-4333-8333-333333333333',name:'Second fixture record',status:'Recorded'}].filter(row=>row.name.toLowerCase().includes(filter.toLowerCase()));
  return <AppRouterContext.Provider value={router}><PathnameContext.Provider value={path}><SearchParamsContext.Provider value={params}>
    {role === 'super-admin' ? <SuperAdminWorkspaceShell>
      <p>LOCAL TEST DATA - no production actions</p>
      <output hidden data-testid='fixture-auth-role'>{isLoading?'loading':user?.workspaceRole??'none'}</output>
      {authorized ? screen === 'directory' ? <SuperAdminDirectoryPage /> : screen === 'dashboard' ? <SuperAdminDashboardPage /> : <SuperAdminPage>
        <SuperAdminPageHeader eyebrow='Local fixture' title='Owner governance controls' description='Synthetic data only' actions={<Button type='button' onClick={()=>setShowConfirmation(true)}>Review synthetic case</Button>} />
        <SuperAdminMetricGrid><SuperAdminMetricCard label='Fixture records' value={2} tone='info' /><SuperAdminMetricCard label='Unavailable value' value={null} tone='unavailable' /></SuperAdminMetricGrid>
        <SuperAdminSectionCard title='Fixture register' actions={<Input aria-label='Filter fixture records' value={filter} onChange={event=>setFilter(event.target.value)} />} flush>
          <SuperAdminDataGrid rows={rows} rowKey={row=>row.id} minWidth={900} columns={[{key:'name',label:'Name',render:row=>row.name},{key:'status',label:'Status',render:row=><SuperAdminStatusBadge label={row.status} tone='warning'/>},{key:'action',label:'Action',render:row=><PlatformEntityLink entityType='company' entityId={row.id} compact>Inspect company</PlatformEntityLink>}]} />
          <SuperAdminPager page={page} totalCount={2} canPrev={page>1} canNext={page<2} onPrev={()=>setPage(1)} onNext={()=>setPage(2)} />
        </SuperAdminSectionCard>
        <ActionConfirmModal open={showConfirmation} title='Review synthetic case' description='Only changes local React fixture state.' confirmLabel='Confirm synthetic review' onConfirm={reason=>{setSettled(reason);setShowConfirmation(false)}} onCancel={()=>setShowConfirmation(false)} />
        <output data-testid='synthetic-review'>{settled}</output><output data-testid='refresh-count'>{refreshes}</output>
      </SuperAdminPage> : <p data-testid='permission-held'>Owner-only content withheld.</p>}
    </SuperAdminWorkspaceShell> : <CorporateShell account='corporate-fixture@example.invalid'>
      <p>LOCAL TEST DATA - no production actions</p>
      <CorporateDashboard requests={[{id:'fixture-transport-1',collection_address:'Fixture collection',delivery_address:'Fixture delivery',status:'accepted',created_at:'2026-01-01T00:00:00Z'}]} commercial={{quotes:1,shipments:2,pods:1}} preview />
    </CorporateShell>}
    <output hidden data-testid='navigation-target'>{target}</output>
  </SearchParamsContext.Provider></PathnameContext.Provider></AppRouterContext.Provider>;
}
