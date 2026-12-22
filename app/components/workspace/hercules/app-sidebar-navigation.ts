import { activeCompany5301Href, organisationForAdminRole5301 } from '../companyAdmin5301Navigation';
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
 const [path,query]=href.split('?');if(path==='/admin'&&pathname!==path)return false;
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



const originalGroupOrder=['Workspace','Freight exchange','Operations','Resources','Business'] as const;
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
/** Original group hierarchy, preserving every route supplied by the role's existing permission filter. */
export function herculesRoleNav(authorized: readonly WorkspaceNavGroup[],homeHref:string): HerculesNavGroup[] {
 const grouped=new Map<string,HerculesNavItem[]>();
 for(const group of organisationForAdminRole5301(authorized,homeHref)){
  const label=group.label==='Overview'||group.label==='Communication'?'Workspace':group.label==='Commercial'?'Freight exchange':group.label==='Operations'?'Operations':group.label==='My resources'?'Resources':'Business';
  const items=group.items.map(item=>({...item,herculesIcon:roleIcon(item.href,homeHref)}));
  grouped.set(label,[...(grouped.get(label)??[]),...items]);
 }
 return originalGroupOrder.flatMap(label=>grouped.has(label)?[{label,items:grouped.get(label)!}]:[]);
}
export function herculesRoleActiveHref(authorized:readonly WorkspaceNavGroup[],pathname:string,search:string,homeHref:string){
 return activeCompany5301Href(authorized,pathname,search,homeHref)??undefined;
}
