import { mobileNavFor, navFor, site } from './original/lib/site';
import type { WorkspaceNavGroup, WorkspaceNavItem } from '../../../../lib/workspaceRole';
import { fleetHubContains, fleetHubGroupId, fleetHubHref } from '../companyFleetNavigationModel';

/** Exact production-relevant Company Admin navigation from Hercules src/lib/site.ts.
 * These are the original groups and links, translated to existing XDrive route
 * contracts. Super Admin governance links are intentionally omitted.
 * Extra XDrive actions are not appended to the sidebar. */
const definitions = [
 ['Workspace', [
  ['/admin','Dashboard','dashboard'], ['/admin/operations-centre','Command centre','command'],
  ['/admin/fleet/positions','Live map','map'], ['/admin/action-centre','Alerts','alerts'],
  ['/admin/messages','Messenger','messages'],
 ]],
 ['Freight exchange', [
  ['/admin/marketplace','Find loads','find'], ['/admin/jobs?view=my-loads','My loads','loads','/admin/jobs'],
  ['/admin/exchange','Quotes','quotes'],
 ]],
 ['Operations', [
  ['/admin/jobs','Jobs and bookings','jobs'], ['/admin/diary','Transport diary','diary'],
  ['/admin/freight-vision','Tracking','tracking'], ['/admin/pod','Proof of delivery','pod'],
 ]],
 ['Resources', [
  [fleetHubHref,'Fleet and drivers','fleet'], ['/admin/live-availability','Availability','availability'],
 ]],
 ['Business', [
  ['/admin/invoices','Finance','finance'], ['/admin/documents','Compliance','compliance'],
  ['/admin/finance/reports/analytics','Analytics','analytics','/admin/finance/reports'], ['/admin/settings','Settings','settings'],
 ]],
 // Original "Prototype" group; both pages now report live XDrive state.
 ['Platform', [
  ['/admin/coverage','Coverage','coverage'], ['/admin/integrations','Integrations','integrations'],
 ]],
] as const;
export type HerculesNavItem = WorkspaceNavItem & { herculesIcon: string };
export type HerculesNavGroup = { label: string; items: HerculesNavItem[] };
const allowedItems=(groups:readonly WorkspaceNavGroup[])=>new Map(groups.flatMap(g=>g.items).map(i=>[i.href,i]));
export function herculesCompanyNav(authorized: readonly WorkspaceNavGroup[]): HerculesNavGroup[] {
 const allowed=allowedItems(authorized);
 return definitions.map(([label,paths])=>({label,items:paths.flatMap(def=>{
  const [href,name,icon]=def; const authority=def.length===4?def[3]:href;
  const item=allowed.get(authority);return item?[{...item,href,label:name,herculesIcon:icon}]:[];
 })})).filter(group=>group.items.length);
}
function match(href:string,pathname:string,params:URLSearchParams){
 const [path,query]=href.split('?');if(['/admin','/broker','/customer','/driver','/super-admin','/corporate-customer'].includes(path)&&pathname!==path)return false;
 return (pathname===path||pathname.startsWith(path+'/'))&&(!query||(pathname===path&&[...new URLSearchParams(query)].every(([k,v])=>params.get(k)===v)));
}
function extraParent(href:string):string {
 const p=href.split('?')[0];
 if(p==='/admin/notifications')return '/admin/action-centre';
 if(p==='/admin/event-log')return '/admin/operations-centre';
 if(p==='/admin/post-load'||p==='/admin/posted-loads')return '/admin/jobs?view=my-loads';
 if(/^\/admin\/(quotes|bids|won-work|exchange-quotes)(\/|$)/.test(p))return '/admin/exchange';
 if(p==='/admin/bulk-import')return '/admin/jobs';
 if(/^\/admin\/marketplace\//.test(p))return '/admin/marketplace';
 if(/^\/admin\/fleet\/returns/.test(p)||p==='/admin/returns')return '/admin/diary';
 if(/^\/admin\/(fleet|drivers|vehicles|team|dispatchers|drivers-vehicles)(\/|$)/.test(p))return fleetHubHref;
 if(/^\/admin\/(invoices|finance)(\/|$)/.test(p))return '/admin/invoices';
 if(/^\/admin\/documents(\/|$)/.test(p))return '/admin/documents';
 if(/^\/admin\/(incidents|disputes|collections|deliveries)(\/|$)/.test(p))return '/admin/jobs';
 return '/admin/settings';
}
function contextualParent(primary:HerculesNavItem[],href:string):string|undefined {
 const preferred=extraParent(href);
 return primary.find(i=>i.href===preferred)?.href??primary.find(i=>i.href==='/admin')?.href??primary[0]?.href;
}
export function herculesActiveHref(authorized:readonly WorkspaceNavGroup[],pathname:string,search:string):string|undefined {
 const primary=herculesCompanyNav(authorized).flatMap(g=>g.items),params=new URLSearchParams(search);
 const matches=primary.filter(i=>match(i.href,pathname,params)).sort((a,b)=>b.href.split('?')[0].length-a.href.split('?')[0].length||Number(b.href.includes('?'))-Number(a.href.includes('?')));
 if(matches.length)return matches[0].href;
 const fleet=authorized.find(g=>g.id===fleetHubGroupId);
 if(fleetHubContains(fleet,pathname)&&primary.some(i=>i.href===fleetHubHref))return fleetHubHref;
 const extra=[...allowedItems(authorized).values()].filter(i=>match(i.href,pathname,params)).sort((a,b)=>b.href.length-a.href.length)[0];
 return extra?contextualParent(primary,extra.href):undefined;
}
/** Additional permitted XDrive features are contextual page tools, not sidebar links. */
export function herculesContextLinks(authorized:readonly WorkspaceNavGroup[],pathname:string,search:string):WorkspaceNavItem[]{
 const primary=herculesCompanyNav(authorized).flatMap(g=>g.items),active=herculesActiveHref(authorized,pathname,search);
 if(!active)return [];
 const primaryPaths=new Set(primary.map(i=>i.href));
 const seen=new Set<string>();
 return authorized.flatMap(g=>g.items).filter(i=>{
  if(primaryPaths.has(i.href)||seen.has(i.href)||i.href==='/admin/post-load'||i.href==='/admin/notifications')return false;
  if(contextualParent(primary,i.href)!==active)return false;
  seen.add(i.href);return true;
 });
}



function roleIcon(href:string, homeHref:string):string {
 const path=href.split('?')[0];
 if(path===homeHref)return 'dashboard';
 if(/operations-centre$/.test(path))return 'command';
 if(/positions|nearby|live-availability/.test(path))return 'map';
 if(/messages/.test(path))return 'messages';
 if(/alerts|action-centre|notifications|incidents/.test(path))return 'alerts';
 if(/post-load/.test(path))return 'post';
 if(/marketplace|\/loads$/.test(path))return 'find';
 if(/posted-loads|enquiries/.test(path))return 'loads';
 if(/quotes|bids|exchange/.test(path))return 'quotes';
 if(/won-work/.test(path))return 'won';
 if(/pod/.test(path))return 'pod';
 if(/tracking|freight-vision/.test(path))return 'tracking';
 if(/diary|history/.test(path))return 'diary';
 if(/availability/.test(path))return 'availability';
 if(/jobs|bookings|collections|deliveries|returns/.test(path))return 'jobs';
 if(/fleet|drivers|vehicles|team|dispatchers/.test(path))return 'fleet';
 if(/invoices|finance|margin/.test(path))return 'finance';
 if(/documents|compliance/.test(path))return 'compliance';
 if(/reports|analytics/.test(path))return 'analytics';
 if(/network|directory|customers/.test(path))return 'network';
 if(/settings|account|profile|support|password/.test(path))return 'settings';
 return 'other';
}
/** Original src/lib/site.ts order, labels and mobile labels, matched to the XDrive route that serves
 * the same module. The first authorized route of a row takes the original label. */
type OriginalRow={label:string;icon:string;hrefs:readonly string[]};
const originalRows:readonly OriginalRow[]=[
 {label:'Command centre',icon:'command',hrefs:['/admin/operations-centre','/super-admin']},
 {label:'Live map',icon:'map',hrefs:['/admin/fleet/positions','/driver/availability/live','/broker/jobs?view=map','/customer/tracking?view=map','/super-admin/operations/fleet-positions']},
 {label:'Alerts',icon:'alerts',hrefs:['/admin/action-centre','/broker/action-centre','/customer/action-centre','/driver/action-centre','/super-admin/action-centre','/super-admin/notifications']},
 {label:'Messenger',icon:'messages',hrefs:['/admin/messages','/broker/messages','/customer/messages','/driver/messages','/corporate-customer/messages']},
 {label:'Find loads',icon:'find',hrefs:['/admin/marketplace','/driver/loads','/super-admin/marketplace']},
 {label:'My loads',icon:'loads',hrefs:['/broker/loads','/customer/loads','/customer/quotes','/driver/posted-loads','/corporate-customer/quotes','/super-admin/xdrive-logistics/marketplace']},
 {label:'Quotes',icon:'quotes',hrefs:['/admin/exchange','/driver/quotes']},
 {label:'Jobs and bookings',icon:'jobs',hrefs:['/admin/fleet/jobs','/admin/jobs','/admin/fleet/active-jobs','/driver/jobs','/broker/jobs','/customer/bookings','/customer/jobs','/corporate-customer/bookings','/super-admin/operations/jobs']},
 {label:'Transport diary',icon:'diary',hrefs:['/admin/diary','/driver/history','/broker/diary','/customer/diary']},
 {label:'Tracking',icon:'tracking',hrefs:['/admin/freight-vision','/driver/freight-vision','/broker/jobs?view=tracking','/customer/tracking','/corporate-customer/tracking','/super-admin/operations/tracking-eta']},
 {label:'Proof of delivery',icon:'pod',hrefs:['/admin/pod','/broker/pod-review','/customer/documents','/corporate-customer/documents','/super-admin/operations/pods']},
 {label:'Fleet and drivers',icon:'fleet',hrefs:['/admin/fleet/resources','/driver/fleet','/admin/fleet/vehicles']},
 {label:'Availability',icon:'availability',hrefs:['/admin/live-availability','/driver/availability']},
 {label:'Finance',icon:'finance',hrefs:['/admin/invoices','/broker/finance','/driver/finance','/customer/invoices','/corporate-customer/invoices','/super-admin/finance']},
 {label:'Compliance',icon:'compliance',hrefs:['/admin/fleet/compliance','/admin/documents','/driver/documents','/super-admin/compliance']},
 {label:'Analytics',icon:'analytics',hrefs:['/admin/finance/reports','/broker/reports','/driver/reports','/super-admin/analytics']},
 {label:'Settings',icon:'settings',hrefs:['/admin/settings','/broker/settings','/customer/settings','/driver/settings','/broker/account','/customer/account','/corporate-customer/settings','/driver/settings?section=overview']},
 {label:'Platform health',icon:'health',hrefs:['/super-admin/health']},
 {label:'Companies',icon:'companies',hrefs:['/super-admin/companies']},
 {label:'Drivers',icon:'drivers',hrefs:['/super-admin/users/drivers']},
 {label:'Identity and access',icon:'identity',hrefs:['/super-admin/users']},
 {label:'Approvals',icon:'approvals',hrefs:['/super-admin/companies/approvals']},
 {label:'Record inspector',icon:'inspector',hrefs:['/super-admin/search']},
 {label:'Audit log',icon:'audit',hrefs:['/super-admin/settings/audit-logs']},
];
type OriginalRole = Parameters<typeof mobileNavFor>[0];
const visualRoles: Record<string, OriginalRole> = {
 company_owner:'company_admin', company_admin:'company_admin', carrier_admin:'company_admin',
 fleet_manager:'fleet_manager', dispatcher:'dispatcher', broker:'broker', customer:'customer',
 driver:'company_driver', company_driver:'company_driver', owner_driver:'owner_driver',
 platform_owner:'super_admin', super_admin:'super_admin', corporate_customer:'customer',
 finance:'company_admin', compliance:'company_admin', viewer:'company_admin',
};
function visualRole(authorized:readonly WorkspaceNavGroup[],homeHref:string,role?:string): OriginalRole {
 if(role&&visualRoles[role])return visualRoles[role];
 if(homeHref.startsWith('/super-admin'))return 'super_admin';
 if(homeHref.startsWith('/corporate-customer')||homeHref.startsWith('/customer'))return 'customer';
 if(homeHref.startsWith('/broker'))return 'broker';
 if(homeHref.startsWith('/driver'))return authorized.some(g=>g.items.some(i=>i.href==='/driver/loads'||i.href==='/driver/finance'))?'owner_driver':'company_driver';
 if(homeHref.startsWith('/admin/fleet'))return 'fleet_manager';
 return 'company_admin';
}

function roleItems(authorized:readonly WorkspaceNavGroup[],homeHref:string) {
 const items=allowedItems(authorized);
 // Alias only the tracking views that already share the authorized route and capability.
 const addTrackingView=(baseHref:string,view:'tracking'|'map')=>{
  const base=items.get(baseHref);
  if(base?.capability!=='jobs.track')return;
  const href=baseHref+'?view='+view;
  if(!items.has(href))items.set(href,{...base,id:base.id+'-'+view+'-view',href});
 };
 if(homeHref==='/broker'){addTrackingView('/broker/jobs','tracking');addTrackingView('/broker/jobs','map');}
 if(homeHref==='/customer')addTrackingView('/customer/tracking','map');
 return items;
}

/** Physical visual replacement: only modules in the ORIGINAL role navigation
 * appear in the sidebar. Every other authorized action remains contextual. */
export function herculesRoleNav(authorized: readonly WorkspaceNavGroup[],homeHref:string,role?:string): HerculesNavGroup[] {
 const items=roleItems(authorized,homeHref);
 const original=visualRole(authorized,homeHref,role);
 const displayed:HerculesNavGroup[]=[];
 for(const group of navFor(original)){
  const groupItems:HerculesNavItem[]=[];
  for(const navModule of group.items){
   if(navModule.to==='/dashboard'){
    const home=items.get(homeHref);
    if(home){groupItems.push({...home,label:navModule.label,herculesIcon:'dashboard'});items.delete(homeHref);}
    continue;
   }
   const row=originalRows.find(candidate=>candidate.label===navModule.label);
   if(!row)continue;
   const item=row.hrefs.map(href=>items.get(href)).find(Boolean);
   if(item){groupItems.push({...item,label:navModule.label,herculesIcon:row.icon});items.delete(item.href);}
  }
  if(groupItems.length)displayed.push({label:group.label,items:groupItems});
 }
 // Roles with a dedicated home still need one reachable home, not a second sidebar.
 const unmatchedHome=items.get(homeHref);
 if(unmatchedHome){
  const first=displayed.find(g=>g.label==='Workspace');
  const item={...unmatchedHome,label:original==='super_admin'?'Command centre':'Dashboard',herculesIcon:original==='super_admin'?'command':'dashboard'};
  if(first)first.items.unshift(item);else displayed.unshift({label:'Workspace',items:[item]});
 }
 return displayed;
}

const contextParentLabels:Record<string,readonly string[]>={
 dashboard:['Dashboard','Command centre'],command:['Command centre','Dashboard'],map:['Live map','Tracking','Availability'],
 alerts:['Alerts','Platform health'],messages:['Messenger','Alerts'],post:['My loads','Find loads'],find:['Find loads','My loads'],
 loads:['My loads','Find loads'],quotes:['Quotes','My loads','Jobs and bookings'],won:['Quotes','Jobs and bookings'],
 jobs:['Jobs and bookings','Transport diary'],diary:['Transport diary','Jobs and bookings'],tracking:['Tracking','Live map'],
 pod:['Proof of delivery','Jobs and bookings'],fleet:['Fleet and drivers','Drivers','Availability'],availability:['Availability','Fleet and drivers'],
 finance:['Finance'],compliance:['Compliance'],analytics:['Analytics'],network:['Fleet and drivers','Companies','Settings'],
 settings:['Settings','Platform health','Identity and access'],other:['Dashboard','Command centre','Settings'],
};
function roleContextParent(primary:readonly HerculesNavItem[],href:string,homeHref:string):string|undefined{
 const pathname=href.split('?')[0];
 const exact=primary.filter(item=>item.href!==homeHref&&pathname.startsWith(item.href.split('?')[0]+'/')).sort((a,b)=>b.href.length-a.href.length)[0];
 if(exact)return exact.href;
 let labels=contextParentLabels[roleIcon(href,homeHref)]??[];
 if(pathname==='/driver/load-alerts')labels=['Find loads','Alerts'];
 if(pathname==='/driver/nearby')labels=['Availability','Live map'];
 if(pathname==='/driver/returns')labels=['Transport diary','Fleet and drivers'];
 if(pathname.startsWith('/super-admin/companies/'))labels=['Companies','Approvals'];
 if(pathname.startsWith('/super-admin/support/'))labels=['Messenger','Alerts','Command centre'];
 if(pathname.startsWith('/super-admin/users/'))labels=['Identity and access','Drivers'];
 if(pathname.startsWith('/super-admin/settings/'))labels=['Audit log','Platform health','Identity and access'];
 if(pathname==='/corporate-customer/request-quote')labels=['My loads','Quotes','Jobs and bookings'];
 return labels.map(label=>primary.find(item=>item.label===label)?.href).find(Boolean)??primary.find(item=>item.href===homeHref)?.href??primary[0]?.href;
}

export function herculesRoleActiveHref(authorized:readonly WorkspaceNavGroup[],pathname:string,search:string,homeHref:string,role?:string){
 const params=new URLSearchParams(search);
 const primary=herculesRoleNav(authorized,homeHref,role).flatMap(g=>g.items);
 const eligible=(item:WorkspaceNavItem)=>(item.href!==homeHref||pathname===homeHref)&&match(item.href,pathname,params);
 const sort=(a:WorkspaceNavItem,b:WorkspaceNavItem)=>b.href.split('?')[0].length-a.href.split('?')[0].length||Number(b.href.includes('?'))-Number(a.href.includes('?'));
 const direct=primary.filter(eligible).sort(sort)[0];
 if(direct)return direct.href;
 const extra=[...roleItems(authorized,homeHref).values()].filter(eligible).sort(sort)[0];
 return extra?roleContextParent(primary,extra.href,homeHref):undefined;
}

/** All real extra routes are accessible in original controls, never appended to the sidebar. */
export function herculesRoleContextLinks(authorized:readonly WorkspaceNavGroup[],pathname:string,search:string,homeHref:string,role?:string):WorkspaceNavItem[]{
 const primary=herculesRoleNav(authorized,homeHref,role).flatMap(g=>g.items);
 const active=herculesRoleActiveHref(authorized,pathname,search,homeHref,role);
 if(!active)return [];
 const primaryHrefs=new Set(primary.map(i=>i.href));
 return [...roleItems(authorized,homeHref).values()].filter(item=>!primaryHrefs.has(item.href)&&roleContextParent(primary,item.href,homeHref)===active);
}

const mobileRoles:Record<string,OriginalRole>={
 company_owner:'company_admin',company_admin:'company_admin',carrier_admin:'company_admin',
 fleet_manager:'fleet_manager',dispatcher:'dispatcher',broker:'broker',customer:'customer',
 driver:'company_driver',company_driver:'company_driver',owner_driver:'owner_driver',
 platform_owner:'super_admin',super_admin:'super_admin',corporate_customer:'customer',
};
export function herculesMobileNav(groups:readonly HerculesNavGroup[],role:string):HerculesNavItem[]{
 const originalRole=mobileRoles[role];
 const items=groups.flatMap(g=>g.items);
 if(!originalRole)return [['Jobs and bookings','Jobs'],['Transport diary','Diary']].flatMap(([label,mobileLabel])=>{const item=items.find(i=>i.label===label);return item?[{...item,label:mobileLabel}]:[];});
 return mobileNavFor(originalRole).flatMap(navModule=>{
  const original=site.consoleNav.flatMap(g=>g.items).find(i=>i.to===navModule.to);
  const item=items.find(i=>i.label===original?.label);
  return item?[{...item,label:navModule.label}]:[];
 });
}
