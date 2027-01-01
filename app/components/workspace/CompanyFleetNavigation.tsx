'use client';
import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {ChevronDown} from 'lucide-react';
import {buttonVariants} from './hercules/original/components/ui/button';
import './hercules/original/hercules-source-scoped.css';
import type {WorkspaceNavGroup} from '../../../lib/workspaceRole';
import {fleetHubContains,fleetHubLinks,fleetLinkActive} from './companyFleetNavigationModel';

const staffPaths=['/admin/team','/admin/fleet/managers','/admin/dispatchers'];
export default function CompanyFleetNavigation({group}:{group:WorkspaceNavGroup|undefined}){
 const pathname=usePathname()??'';
 const params=useSearchParams();
 if(!group||!fleetHubContains(group,pathname))return null;
 const {tabs,tools}=fleetHubLinks(group);
 const active=(href:string)=>fleetLinkActive(href,pathname,params.get('manage'));
 const staffContext=pathname==='/admin/drivers'||pathname==='/admin/fleet/drivers'||staffPaths.includes(pathname);
 const personnel=staffContext?tools.filter(item=>staffPaths.includes(item.href)):[];
 const otherTools=tools.filter(item=>!personnel.some(p=>p.href===item.href));
 return <nav className="hercules-original-surface min-w-0 space-y-3 rounded-xl border bg-card p-3" aria-label="My Fleet sections">
   <div className="flex min-w-0 flex-wrap items-center gap-2">
     {tabs.map(item=><Link key={item.href} href={item.href} prefetch={false} className={buttonVariants({variant:(active(item.href)||(item.href==="/admin/drivers"&&staffPaths.includes(pathname)))?"default":"secondary",size:"sm"})} aria-current={active(item.href)?'page':undefined} data-section-active={item.href==='/admin/drivers'&&staffPaths.includes(pathname)?'true':undefined}>{item.label}</Link>)}
     {otherTools.length>0&&<details className="relative max-sm:w-full" key={pathname}><summary className={buttonVariants({variant:"secondary"})+" cursor-pointer list-none"} data-active={otherTools.some(item=>active(item.href))}>{otherTools.find(item=>active(item.href))?.label??'Fleet tools'} <ChevronDown size={15} aria-hidden="true"/></summary><div className="z-40 mt-1 grid gap-1 rounded-lg border bg-popover p-2 shadow-sm sm:absolute sm:right-0 sm:min-w-48">{otherTools.map(item=><Link key={item.href} href={item.href} prefetch={false} className={buttonVariants({variant:active(item.href)?"default":"secondary",size:"sm"})} aria-current={active(item.href)?'page':undefined}>{item.label}</Link>)}</div></details>}
   </div>
   {personnel.length>0&&<div className="flex flex-wrap items-center gap-2 border-t pt-3 text-sm" role="group" aria-label="Staff administration"><span>Staff administration</span>{personnel.map(item=><Link key={item.href} href={item.href} prefetch={false} className={buttonVariants({variant:active(item.href)?"default":"secondary",size:"sm"})} aria-current={active(item.href)?'page':undefined}>{item.label}</Link>)}</div>}
 </nav>
}
