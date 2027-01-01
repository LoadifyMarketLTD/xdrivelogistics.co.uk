import { mobileNavFor, site } from './original/lib/site';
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
 const [path,query]=href.split('?');if(['/admin','/broker','/customer','/driver'].includes(path)&&pathname!==path)return false;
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



const originalGroups = site.consoleNav.filter(group => group.label !== 'Platform governance' && group.label !== 'Prototype');
const groupByIcon: Record<string, string> = {
 dashboard: 'Workspace', command: 'Workspace', map: 'Workspace', alerts: 'Workspace', messages: 'Workspace',
 post: 'Freight exchange', find: 'Freight exchange', loads: 'Freight exchange', quotes: 'Freight exchange', won: 'Freight exchange',
 jobs: 'Operations', diary: 'Operations', tracking: 'Operations', pod: 'Operations',
 fleet: 'Resources', availability: 'Resources',
};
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
 {label:'Command centre',icon:'command',hrefs:['/admin/operations-centre']},
 {label:'Live map',icon:'map',hrefs:['/admin/fleet/positions','/broker/jobs?view=map','/customer/tracking?view=map']},
 {label:'Alerts',icon:'alerts',hrefs:['/admin/action-centre','/broker/action-centre','/customer/action-centre','/driver/action-centre']},
 {label:'Messenger',icon:'messages',hrefs:['/admin/messages','/broker/messages','/customer/messages','/driver/messages']},
 {label:'Find loads',icon:'find',hrefs:['/admin/marketplace','/driver/loads']},
 {label:'My loads',icon:'loads',hrefs:['/broker/loads','/customer/loads','/driver/posted-loads']},
 {label:'Quotes',icon:'quotes',hrefs:['/admin/exchange','/driver/quotes']},
 {label:'Jobs and bookings',icon:'jobs',hrefs:['/admin/fleet/jobs','/admin/jobs','/admin/fleet/active-jobs','/driver/jobs','/broker/jobs','/customer/bookings']},
 {label:'Transport diary',icon:'diary',hrefs:['/admin/diary','/driver/history','/broker/diary','/customer/diary']},
 {label:'Tracking',icon:'tracking',hrefs:['/admin/freight-vision','/driver/freight-vision','/broker/jobs?view=tracking','/customer/tracking']},
 {label:'Proof of delivery',icon:'pod',hrefs:['/admin/pod','/broker/pod-review','/customer/documents']},
 {label:'Fleet and drivers',icon:'fleet',hrefs:['/admin/fleet/resources','/driver/fleet']},
 {label:'Availability',icon:'availability',hrefs:['/admin/live-availability','/driver/availability']},
 {label:'Finance',icon:'finance',hrefs:['/admin/invoices','/broker/finance','/driver/finance','/customer/invoices']},
 {label:'Compliance',icon:'compliance',hrefs:['/admin/fleet/compliance','/admin/documents','/driver/documents']},
 {label:'Analytics',icon:'analytics',hrefs:['/admin/finance/reports','/broker/reports','/driver/reports']},
 {label:'Settings',icon:'settings',hrefs:['/admin/settings','/broker/settings','/customer/settings','/driver/settings','/broker/account','/customer/account']},
];
/** Original groups and labels first, then every other route the role's permission filter supplied. */
export function herculesRoleNav(authorized: readonly WorkspaceNavGroup[],homeHref:string): HerculesNavGroup[] {
 const items=allowedItems(authorized);
 // The original Tracking/Live Map views use the existing authorized job
 // tracking route; aliases carry exactly the base capability and are not
 // independent permissions. No route is inferred for another workspace.
 const addTrackingView=(baseHref:string,view:'tracking'|'map')=>{
  const base=items.get(baseHref);
  if(base?.capability!=='jobs.track')return;
  const href=baseHref+'?view='+view;
  if(!items.has(href))items.set(href,{...base,id:base.id+'-'+view+'-view',href});
 };
 if(homeHref==='/broker'){addTrackingView('/broker/jobs','tracking');addTrackingView('/broker/jobs','map');}
 if(homeHref==='/customer'){addTrackingView('/customer/tracking','map');}
 const grouped=new Map<string,HerculesNavItem[]>();
 const add=(label:string,item:HerculesNavItem)=>grouped.set(label,[...(grouped.get(label)??[]),item]);
 const home=items.get(homeHref);
 if(home){add('Workspace',{...home,label:'Dashboard',herculesIcon:'dashboard'});items.delete(homeHref);}
 for(const group of originalGroups){
  for(const navModule of group.items){
   const row=originalRows.find(candidate=>candidate.label===navModule.label);
   if(!row)continue;
   const item=row.hrefs.map(href=>items.get(href)).find(Boolean);
   if(item){add(group.label,{...item,label:navModule.label,herculesIcon:row.icon});items.delete(item.href);}
  }
 }
 for(const item of items.values()){
  const icon=roleIcon(item.href,homeHref);
  add(groupByIcon[icon]??'Business',{...item,herculesIcon:icon});
 }
 return originalGroups.flatMap(({label})=>grouped.has(label)?[{label,items:grouped.get(label)!}]:[]);
}

type OriginalRole = Parameters<typeof mobileNavFor>[0];
const mobileRoles: Record<string, OriginalRole> = {
 company_owner:'company_admin', company_admin:'company_admin', carrier_admin:'company_admin',
 fleet_manager:'fleet_manager', dispatcher:'dispatcher', broker:'broker', customer:'customer',
 driver:'company_driver', owner_driver:'owner_driver',
};

export function herculesMobileNav(groups:readonly HerculesNavGroup[],role:string):HerculesNavItem[]{
 const originalRole=mobileRoles[role];
 const items=groups.flatMap(group=>group.items);
 if(!originalRole){
  return [['Jobs and bookings','Jobs'],['Transport diary','Diary']].flatMap(([label,mobileLabel])=>{
   const item=items.find(candidate=>candidate.label===label);
   return item?[{...item,label:mobileLabel}]:[];
  });
 }
 const modules=mobileNavFor(originalRole);
 return modules.flatMap(navModule=>{
  const original=originalGroups.flatMap(group=>group.items).find(item=>item.to===navModule.to);
  const item=items.find(candidate=>candidate.label===original?.label);
  return item?[{...item,label:navModule.label}]:[];
 });
}

export function herculesRoleActiveHref(authorized:readonly WorkspaceNavGroup[],pathname:string,search:string,homeHref:string){
 const params=new URLSearchParams(search);
 return herculesRoleNav(authorized,homeHref).flatMap(group=>group.items)
  .filter(item=>match(item.href,pathname,params))
  .sort((a,b)=>b.href.split('?')[0].length-a.href.split('?')[0].length||Number(b.href.includes('?'))-Number(a.href.includes('?')))[0]?.href;
}

// Dedicated workspace adapters pass real permission-filtered groups.
export function herculesAuthorizedGroupNav(authorized: readonly WorkspaceNavGroup[],homeHref:string): HerculesNavGroup[] {
  return authorized.filter(group=>group.items.length>0).map(group=>({label:group.label,items:group.items.map(item=>({...item,herculesIcon:roleIcon(item.href,homeHref)}))}));
}
export function herculesAuthorizedActiveHref(groups:readonly HerculesNavGroup[],pathname:string,search:string,homeHref:string):string|undefined {
  const params=new URLSearchParams(search);
  return groups.flatMap(group=>group.items)
    .filter(item=>(item.href!==homeHref||pathname===homeHref)&&match(item.href,pathname,params))
    .sort((a,b)=>b.href.split('?')[0].length-a.href.split('?')[0].length||Number(b.href.includes('?'))-Number(a.href.includes('?')))[0]?.href;
}
export function herculesAuthorizedMobileNav(groups:readonly HerculesNavGroup[],hrefs:readonly string[]):HerculesNavItem[] {
  const allowed=new Map(groups.flatMap(group=>group.items).map(item=>[item.href,item]));
  return [...new Set(hrefs)].flatMap(href=>{const item=allowed.get(href);return item?[item]:[];}).slice(0,4);
}
