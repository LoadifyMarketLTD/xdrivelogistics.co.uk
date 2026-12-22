'use client';
import ProtectedRoute from '../../components/ProtectedRoute';
import {useState} from 'react';
import Link from 'next/link';
import {DriverAvailabilityLiveWorkspace} from '../availability/live/DriverAvailabilityLiveWorkspace';
import { Button, buttonVariants } from '../../components/workspace/hercules/original-button';
import HerculesFleetRegister from '../../components/workspace/hercules/fleet-register';
import { useCompanyWorkspaceData } from '../../components/workspace/useCompanyWorkspaceData';
import { useAuth } from '../../components/AuthContext';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
export default function DriverFleetPage(){
 const { user } = useAuth();
 const data = useCompanyWorkspaceData();
 const ownerWeb=resolveWorkspaceRole(user)==='owner_driver';
 const [view,setView]=useState<'register'|'live'>('register');
 const routeTabs=ownerWeb?<div className="workspace-tab-strip flex flex-wrap gap-2 pb-3" role="tablist" aria-label="My Fleet tools" ><Button size="sm" variant={view==="register"?"default":"secondary"} type="button" role="tab" aria-selected={view==="register"} aria-pressed={view==="register"} data-active={view==="register"} onClick={()=>setView("register")}>Fleet register</Button><Button size="sm" variant={view==="live"?"default":"secondary"} type="button" role="tab" aria-selected={view==="live"} aria-pressed={view==="live"} data-active={view==="live"} onClick={()=>setView("live")}>Current Position / Live</Button><Link className={buttonVariants({size:"sm",variant:"secondary"})} role="tab" aria-selected={false} href="/driver/availability">Future Position</Link><Link className={buttonVariants({size:"sm",variant:"secondary"})} role="tab" aria-selected={false} href="/driver/returns">Future Journey</Link><Link className={buttonVariants({size:"sm",variant:"secondary"})} role="tab" aria-selected={false} href="/driver/notifications">Notifications</Link>{view==="live" && <><Link className={buttonVariants({size:"sm",variant:"secondary"})} role="tab" aria-selected={false} href="/driver/vehicles">Vehicles</Link><Link className={buttonVariants({size:"sm",variant:"secondary"})} role="tab" aria-selected={false} href="/driver/drivers-vehicles">Drivers &amp; Vehicles</Link><Link className={buttonVariants({size:"sm",variant:"secondary"})} role="tab" aria-selected={false} href="/driver/freight-vision">Tracking</Link></>}</div>:undefined;
 return <ProtectedRoute allowedRoles={['driver']}>
  {ownerWeb&&view==="live"?<DriverAvailabilityLiveWorkspace mode="fleet" routeTabs={routeTabs}/>:<HerculesFleetRegister data={data} driverWorkspace routeTabs={routeTabs} />}
 </ProtectedRoute>;
}
