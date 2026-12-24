import {describe,it,expect} from 'vitest';
import {herculesCompanyNav,herculesActiveHref} from '../app/components/workspace/hercules/app-sidebar-navigation';
import {composeCompanyAdminSidebarNav} from '../app/components/workspace/companyAdminSidebarNav';
const groups=composeCompanyAdminSidebarNav([{id:'allowed',label:'Allowed',items:['/admin','/admin/action-centre','/admin/fleet/vehicles','/admin/drivers','/admin/vehicles','/admin/fleet/returns','/admin/jobs','/admin/settings','/admin/messages'].map((href,i)=>({id:String(i),href,label:href}))}]);
describe('Hercules Company Admin sidebar adapter',()=>{
 it('retains grouped ordering and one fleet entry',()=>{const sections=herculesCompanyNav(groups);expect(sections.map(g=>g.label)).toEqual(['Workspace','Freight exchange','Operations','Resources','Business']);expect(sections.find(g=>g.label==='Resources')?.items.map(i=>i.label)).toEqual(['Fleet and drivers']);expect(sections.flatMap(g=>g.items).some(i=>i.href.startsWith('/driver'))).toBe(false)});
 it('selects My Fleet for authorized subpages and the longest separate route otherwise',()=>{expect(herculesActiveHref(groups,'/admin/drivers','manage=1')).toBe('/admin/fleet/vehicles');expect(herculesActiveHref(groups,'/admin/fleet/returns','')).toBe('/admin');expect(herculesActiveHref(groups,'/admin/jobs/abc','')).toBe('/admin/jobs');expect(herculesActiveHref(groups,'/admin/unknown','')).toBeUndefined()});
 it('renders no unauthorized links',()=>expect(herculesCompanyNav([])).toEqual([]));
});