'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { useCompanyWorkspaceData } from './useCompanyWorkspaceData';
import PageContainer from './hercules/original/components/page-container';
import PageHeader from './hercules/original/components/page-header';
import Panel from './hercules/original/components/panel';
import DataTable from './hercules/original/components/data-table';
import { Alert } from './hercules/original/components/ui/alert';
import './hercules/original/hercules-source-scoped.css';
type Vehicle = {
  id: string; reg_plate: string | null; type: string | null;
  body_type: string | null; payload_kg: number | null; pallets_capacity: number | null;
  has_tail_lift: boolean | null; assigned_driver_id: string | null; is_available: boolean | null;
};
type Driver = {
  id: string; display_name: string | null; status: string | null; availability_status: string | null;
};
type FleetResponse = { companyId?: string; vehicles?: Vehicle[]; drivers?: Driver[]; documents?: Array<{id:string;vehicle_id:string|null;doc_type:string|null;status:string|null;expiry_date:string|null}>; driverDocuments?: Array<{id:string;driver_id:string|null;doc_type:string|null;status:string|null;expiry_date:string|null}>; documentsUnavailable?: boolean; documentsRestricted?: boolean; limited?: boolean; error?: string; access?: string };

export default function MemberFleetOverview({ section, canManage = false, manageHref }: { section: 'fleet'|'drivers'; canManage?: boolean; manageHref?: string }) {
  const data = useCompanyWorkspaceData();
  const [fleet,setFleet] = useState<FleetResponse | null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const companyId = data.companyId;

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setFleet(null); setError(''); setLoading(true);
      if (!companyId) {
        if (alive) {setError('Company membership is unavailable.');setLoading(false);}
        return;
      }
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) {
        if (alive) {setError('Your session has expired.');setLoading(false);}
        return;
      }
      try {
        const response = await fetch(`/api/workspace/fleet-overview?companyId=${encodeURIComponent(companyId)}&includeDocuments=true`,{
          headers:{Authorization:`Bearer ${token}`}, cache:'no-store'
        });
        const body = await response.json().catch(()=>null) as FleetResponse | null;
        if (!response.ok) throw new Error(body?.error||'Company fleet information could not be verified.');
        if (body?.companyId!==companyId || !Array.isArray(body.vehicles)||!Array.isArray(body.drivers))
          throw new Error('Fleet data did not match the active company.');
        if(alive)setFleet(body);
      } catch(reason) {
        if(alive) {setFleet(null);setError(reason instanceof Error?reason.message:'Fleet unavailable.');}
      } finally {if(alive)setLoading(false);}
    };
    void load();
    return ()=>{alive=false;};
  },[companyId,section]);

  const activeFleet = fleet?.companyId === companyId ? fleet : null;

  return <div className="hercules-original-surface"><PageContainer>
    <PageHeader eyebrow="Resources" title={section==='drivers'?'Drivers':'Fleet'} description="Verified company resources" actions={canManage&&manageHref?<a href={manageHref}>Manage resources</a>:undefined}/>
    {error&&<Alert variant="destructive">{error}</Alert>}
    {activeFleet&&(activeFleet.documentsUnavailable||activeFleet.documentsRestricted||activeFleet.limited)&&<Alert>Some company records are restricted or unavailable.</Alert>}
    <Panel title={section==='drivers'?'Driver register':'Vehicle register'}>
    {section==='drivers'?<DataTable rows={activeFleet?.drivers??[]} rowKey={d=>d.id} emptyTitle={loading?'Loading company records':'No verified driver records'} columns={[
      {key:'name',header:'Driver',cell:d=>d.display_name??'Not supplied'},
      {key:'status',header:'Status',cell:d=>d.status??'Unavailable'},
      {key:'availability',header:'Availability',cell:d=>d.availability_status??'Unavailable'},
      {key:'vehicle',header:'Vehicle',cell:d=>activeFleet?.vehicles?.filter(v=>v.assigned_driver_id===d.id).map(v=>v.reg_plate??'Not supplied').join(', ')||'Not assigned'},
      {key:'documents',header:'Documents',cell:d=>activeFleet?.documentsUnavailable||activeFleet?.documentsRestricted?'Unavailable':activeFleet?.driverDocuments?.filter(x=>x.driver_id===d.id).map(x=>[x.doc_type,x.status,x.expiry_date].filter(Boolean).join(' / ')).join('; ')||'No records'}
    ]}/>:<DataTable rows={activeFleet?.vehicles??[]} rowKey={v=>v.id} emptyTitle={loading?'Loading company records':'No verified vehicle records'} columns={[
      {key:'registration',header:'Registration',cell:v=>v.reg_plate??'Not supplied'},
      {key:'type',header:'Type',cell:v=>v.type??'Not supplied'},
      {key:'payload',header:'Payload (kg)',cell:v=>v.payload_kg??'Unavailable'},
      {key:'driver',header:'Driver',cell:v=>activeFleet?.drivers?.find(d=>d.id===v.assigned_driver_id)?.display_name??'Not assigned'},
      {key:'documents',header:'Documents',cell:v=>activeFleet?.documentsUnavailable||activeFleet?.documentsRestricted?'Unavailable':activeFleet?.documents?.filter(x=>x.vehicle_id===v.id).map(x=>[x.doc_type,x.status,x.expiry_date].filter(Boolean).join(' / ')).join('; ')||'No records'}
    ]}/>}
    </Panel>
  </PageContainer></div>;
}