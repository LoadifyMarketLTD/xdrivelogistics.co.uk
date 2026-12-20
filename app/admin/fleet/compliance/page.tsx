'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import { useCompanyWorkspaceData } from '../../../components/workspace/useCompanyWorkspaceData';
import { useAuth } from '../../../components/AuthContext';
import { supabase } from '../../../../lib/supabaseClient';
import { hasWorkspaceCapability,resolveWorkspaceRole } from '../../../../lib/workspaceRole';
import { fleetKnown } from '../../../components/workspace/hercules/fleet-model';
import OriginalCompliance,{type ComplianceDocument} from '../../../components/workspace/hercules/original/routes/_app/compliance';
import { Button,buttonVariants } from '../../../components/workspace/hercules/original/components/ui/button';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';

export default function FleetCompliancePage() {
  const {user,hasSupabaseSession}=useAuth(),data=useCompanyWorkspaceData();
  const companyId=data.companyId;
  const authorized=!!user&&hasSupabaseSession&&!!companyId&&user.companyId===companyId&&hasWorkspaceCapability(user.workspaceRole??resolveWorkspaceRole(user),'documents.company.manage');
  const ready=authorized&&fleetKnown(data,'drivers','vehicles','driverDocuments','vehicleDocuments');
  const [reminderWorking,setReminderWorking]=useState(false);
  const [reminderMessage,setReminderMessage]=useState<{scope:string;text:string;error:boolean}|null>(null);
  const lock=useRef(false),scope=JSON.stringify([user?.id,companyId]);
  const drivers=new Map(data.drivers.map(d=>[d.id,d])),vehicles=new Map(data.vehicles.map(v=>[v.id,v]));
  const docRows:ComplianceDocument[]=ready?[
    ...data.driverDocuments.flatMap(d=>{
      const driver=d.driver_id?drivers.get(d.driver_id):undefined;
      if(!driver)return [];
      return [{id:d.id,entity:'driver' as const,entityName:driver.display_name??driver.email??'Driver',type:(d.doc_type??'Driver document').replace(/_/g,' '),uploadedAt:null,expiresAt:d.expiry_date,rawStatus:d.status??'Not recorded',action:<Link className={buttonVariants({variant:'secondary',size:'sm'})} href={'/admin/documents?type=driver&subject='+encodeURIComponent(driver.id)}>Review</Link>}];
    }),
    ...data.vehicleDocuments.flatMap(d=>{
      const vehicle=d.vehicle_id?vehicles.get(d.vehicle_id):undefined;
      if(!vehicle)return [];
      return [{id:d.id,entity:'vehicle' as const,entityName:vehicle.reg_plate??'Vehicle',type:(d.doc_type??'Vehicle document').replace(/_/g,' '),uploadedAt:null,expiresAt:d.expiry_date,rawStatus:d.status??'Not recorded',action:<Link className={buttonVariants({variant:'secondary',size:'sm'})} href={'/admin/documents?type=vehicle&subject='+encodeURIComponent(vehicle.id)}>Review</Link>}];
    }),
  ]:[];
  async function sendDocumentReminders(){
    if(!authorized||!companyId||lock.current)return;
    lock.current=true;setReminderWorking(true);setReminderMessage(null);
    try{
      const {data:sessionData}=await supabase.auth.getSession();
      if(!sessionData.session?.access_token)throw new Error('Your session has expired. Sign in again.');
      const response=await fetch('/api/admin/fleet/document-reminders',{method:'POST',headers:{Authorization:'Bearer '+sessionData.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({companyId,daysAhead:30})});
      const payload=await response.json().catch(()=>({})) as {error?:string;message?:string};
      if(!response.ok)throw new Error(payload.error??'Document reminders could not be queued.');
      setReminderMessage({scope,text:payload.message??'Document reminders checked.',error:false});
    }catch(e){setReminderMessage({scope,text:e instanceof Error?e.message:'Document reminders could not be queued.',error:true});}
    finally{lock.current=false;setReminderWorking(false);}
  }
  return <div className="hercules-original-surface"><OriginalCompliance documents={docRows} available={ready} loading={data.loading} error={data.error} entities={['driver','vehicle']} actions={<><Link href="/admin/documents/company" className={buttonVariants({variant:'secondary'})}>Company documents</Link><Button variant="secondary" disabled={data.loading} onClick={()=>void data.refresh()}>Refresh</Button><Button disabled={!authorized||reminderWorking} onClick={()=>void sendDocumentReminders()}>{reminderWorking?'Checking...':'Send due reminders'}</Button></>}>
    {reminderMessage?.scope===scope&&<p role={reminderMessage.error?'alert':'status'}>{reminderMessage.text}</p>}
  </OriginalCompliance></div>;
}