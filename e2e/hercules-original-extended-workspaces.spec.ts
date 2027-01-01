import { expect, test, type Page } from '@playwright/test';
import { COMPANY, USER, mockWorkspace } from './helpers/workspaceRecoveryFixtures';
import { corporateNavigation } from '../app/corporate-customer/_components/navigation';

const origin = 'http://127.0.0.1:3197';
const provider = 'https://placeholder.supabase.co';
const route = '/visual-fixture/extended-workspace/';
const ownerProfile = {user_id:USER,full_name:'Fixture Platform Owner',role:'owner',status:'active',is_driver:false,company_id:COMPANY,xd_id:'XD-TEST-OWNER'};
test.use({serviceWorkers:'block'});
async function isolate(page:Page,baseURL:string|undefined,owner:boolean){
  if(baseURL!==origin||process.env.NEXT_PUBLIC_SUPABASE_URL!==provider||process.env.E2E_VISUAL_FIXTURE!=='true') throw new Error('Local isolated fixture only');
  await page.route('**/*', r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await mockWorkspace(page,owner?'carrier':'customer',false,!owner,owner?{profiles:[ownerProfile]}:{});
  const forbidden:string[]=[];
  await page.route('**/*', async r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin!==origin&&u.origin!==provider){forbidden.push('external-origin');return r.abort();}
    if(req.isNavigationRequest()&&u.origin===origin&&!u.pathname.startsWith(route)){forbidden.push('non-fixture-navigation');return r.abort();}
    if(!['GET','HEAD','OPTIONS'].includes(req.method())){
      // The existing browser mock handles only synthetic auth/session calls, never the live provider.
      const benign=u.origin===provider&&['/rest/v1/rpc/active_company_membership_role'].includes(u.pathname);
      if(!benign){forbidden.push('non-read-request '+req.method()+':'+u.pathname);return r.abort();}
    }
    return r.fallback();
  });
  return forbidden;
}
async function mounted(page:Page,role:string){
  const response=await page.goto(route+role,{waitUntil:'domcontentloaded'});
  expect(response?.status()).toBe(200);
  const shell=page.locator('[data-hercules-workspace-shell="true"]');
  await expect(shell).toHaveCount(1);
  await expect(shell).toHaveAttribute('data-hydrated','true');
  await expect(shell.locator('main[data-slot="sidebar-inset"]')).toHaveCount(1);
  await expect(shell.locator('[data-hercules-workspace-content="true"]')).toHaveCount(1);
  await expect(shell.getByText('LOCAL TEST DATA - no production actions')).toBeVisible();
  await expect(page.locator('.super-admin-enterprise-root,.ccw-hercules,.top-workspace-shell')).toHaveCount(0);
  return shell;
}
test.describe('Original extended workspaces, bounded synthetic browser proof',()=>{
 test.skip(process.env.E2E_VISUAL_FIXTURE!=='true','Requires exact development fixture');
 for(const width of [1440,390]){
  test('Platform Owner shell and governance controls '+width,async({page,baseURL},info)=>{
   const forbidden=await isolate(page,baseURL,true), errors:string[]=[]; page.on('pageerror',e=>errors.push(e.message));
   await page.setViewportSize({width,height:900});
   const shell=await mounted(page,'super-admin');
   await expect(page.getByTestId('fixture-auth-role')).toHaveText('platform_owner');
   await expect(shell).toHaveAttribute('data-workspace-role','platform_owner');
   await expect(shell).toHaveAttribute('data-role-ready','true');
   await expect(shell.getByRole('heading',{name:'Owner governance controls'})).toBeVisible();
   await expect(shell.getByRole('button',{name:'Refresh Live Data'})).toBeVisible();
   await shell.getByRole('button',{name:'Refresh Live Data'}).click(); await expect(page.getByTestId('refresh-count')).toHaveText('1');
   const trigger=shell.locator('[data-slot="sidebar-trigger"]');
   const nav=page.locator('[data-slot="sidebar-content"][role="navigation"]');
   if(width<768){await expect(shell.getByRole('navigation',{name:'Platform Owner quick navigation'})).toBeVisible();await trigger.click();await expect(page.getByRole('dialog',{name:'Sidebar'})).toBeVisible();}
   await expect(nav).toBeVisible();
   const hrefs=await nav.getByRole('link').evaluateAll(links=>links.map(a=>a.getAttribute('href')??''));
   expect(hrefs.length).toBeLessThanOrEqual(22);expect(hrefs.length).toBeGreaterThan(10);expect(hrefs).not.toContain('/super-admin/support/tickets');expect(new Set(hrefs).size).toBe(hrefs.length);expect(hrefs.every(h=>h==='/super-admin'||h.startsWith('/super-admin/'))).toBe(true);
   for(const href of ['/super-admin/companies/approvals','/super-admin/settings/audit-logs','/super-admin/search','/super-admin/health'])expect(hrefs).toContain(href);
   if(width<768){await page.keyboard.press('Escape');await expect(page.getByRole('dialog',{name:'Sidebar'})).toHaveCount(0);}
   await shell.getByRole('button',{name:'Account menu'}).click();
   await expect(page.getByText('workspace-fixture@example.invalid',{exact:true})).toBeVisible();
   await expect(page.getByRole('menuitem',{name:'My account'})).toBeVisible();
   await expect(page.getByRole('menuitem',{name:'Sign out'})).toBeVisible();
   await page.keyboard.press('Escape'); await expect(page.getByRole('menuitem',{name:'Sign out'})).toHaveCount(0);
   const table=shell.getByRole('table'); await expect(table.getByRole('row')).toHaveCount(3);
   const scroller=shell.locator('[data-slot="table-container"]'); if(width<768)expect(await scroller.evaluate(e=>e.scrollWidth>e.clientWidth)).toBe(true);
   await shell.getByRole('textbox',{name:'Filter fixture records'}).fill('Second');await expect(table.getByRole('row')).toHaveCount(2);
   await shell.getByRole('button',{name:'Next',exact:true}).click();await expect(shell.getByText('Page 2',{exact:false})).toBeVisible();
   await shell.getByRole('button',{name:'Review synthetic case'}).click();const dialog=page.getByRole('dialog',{name:'Review synthetic case'});
   await expect(dialog).toBeVisible();await expect(dialog.getByRole('button',{name:'Confirm synthetic review'})).toBeDisabled();
   await dialog.getByRole('textbox').fill('local fixture reason');await expect(dialog.getByRole('button',{name:'Confirm synthetic review'})).toBeEnabled();
   await dialog.getByRole('button',{name:'Confirm synthetic review'}).click();await expect(dialog).toHaveCount(0);await expect(page.getByTestId('synthetic-review')).toHaveText('local fixture reason');
   if(width>=1024){await shell.getByRole('searchbox',{name:'Search platform'}).fill('fixture query');await shell.getByRole('button',{name:'Search platform'}).click();await expect(page.getByTestId('navigation-target')).toHaveText('/super-admin/search?q=fixture%20query');}
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);expect(errors).toEqual([]);expect(forbidden).toEqual([]);
   await page.screenshot({path:info.outputPath('platform-owner-'+width+'.png')});
  });
  test('Corporate shell and actual dashboard '+width,async({page,baseURL},info)=>{
   const forbidden=await isolate(page,baseURL,false),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
   await page.setViewportSize({width,height:900});const shell=await mounted(page,'corporate-customer');
   await expect(shell).toHaveAttribute('data-workspace-role','corporate_customer');await expect(shell).toHaveAttribute('data-role-ready','true');
   await expect(shell.getByRole('heading',{name:'Corporate Customer Dashboard'})).toBeVisible();await expect(shell.getByText('Fixture collection to Fixture delivery')).toBeVisible();
   const nav=page.locator('[data-slot="sidebar-content"][role="navigation"]');if(width<768){await expect(shell.getByRole('navigation',{name:'Corporate Customer quick navigation'})).toBeVisible();await shell.locator('[data-slot="sidebar-trigger"]').click();await expect(page.getByRole('dialog',{name:'Sidebar'})).toBeVisible();}
   await expect(nav).toBeVisible();const hrefs=await nav.getByRole('link').evaluateAll(links=>links.map(a=>a.getAttribute('href')??''));
   expect(hrefs).toHaveLength(8);expect(hrefs.every(h=>corporateNavigation.some(([,p])=>h==='/visual-fixture'+p))).toBe(true);expect(hrefs).not.toContain('/visual-fixture/corporate-customer/request-quote');expect(hrefs).not.toContain('/visual-fixture/corporate-customer/shipments');
   if(width<768){await page.keyboard.press('Escape');await expect(page.getByRole('dialog',{name:'Sidebar'})).toHaveCount(0);}
   await expect(shell.getByRole('link',{name:'Open messenger'})).toBeVisible();await expect(shell.getByRole('link',{name:/^Notifications/i})).toHaveCount(0);
   await shell.getByRole('button',{name:'Account menu'}).click();await expect(page.getByText('corporate-fixture@example.invalid',{exact:true})).toBeVisible();await expect(page.getByRole('menuitem',{name:'My account'})).toBeVisible();await page.keyboard.press('Escape');
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);expect(errors).toEqual([]);expect(forbidden).toEqual([]);await page.screenshot({path:info.outputPath('corporate-customer-'+width+'.png')});
  });
 }
 test('actual Directory page retains every original authorized destination',async({page,baseURL})=>{
   const forbidden=await isolate(page,baseURL,true);await page.setViewportSize({width:390,height:844});const shell=await mounted(page,'super-admin?screen=directory');
   await expect(shell).toHaveAttribute('data-role-ready','true');await expect(shell.getByRole('heading',{name:'Explore all areas'})).toBeVisible();
   const directoryLinks=await shell.locator('[data-hercules-workspace-content="true"]').getByRole('link').evaluateAll(links=>links.map(a=>a.getAttribute('href')??''));
   expect(directoryLinks).toHaveLength(62);
   await shell.locator('[data-slot="sidebar-trigger"]').click();const nav=page.locator('[data-slot="sidebar-content"][role="navigation"]');await expect(nav).toBeVisible();
   const sidebarLinks=await nav.getByRole('link').evaluateAll(links=>links.map(a=>a.getAttribute('href')??''));
   expect(new Set(directoryLinks).size).toBe(directoryLinks.length);expect(sidebarLinks.every(h=>directoryLinks.includes(h))).toBe(true);expect(sidebarLinks.length).toBeLessThan(directoryLinks.length);expect(directoryLinks).toContain('/super-admin/support/tickets');expect(sidebarLinks).not.toContain('/super-admin/support/tickets');
   await page.keyboard.press('Escape');expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);expect(forbidden).toEqual([]);
 });
 test('invalid role and unsupported screen fail closed',async({page,baseURL})=>{
   const forbidden=await isolate(page,baseURL,false);
   for(const invalid of ['not-a-role','corporate-customer?screen=directory']){
      const response=await page.goto(route+invalid,{waitUntil:'domcontentloaded'});
      expect([200,404]).toContain(response?.status()); // Next.js can stream a genuine notFound after headers.
      await expect(page.getByRole('heading',{name:'404',exact:true})).toBeVisible();
      await expect(page.getByRole('heading',{name:'Page Not Found',exact:true})).toBeVisible();
      await expect(page.locator('[data-hercules-workspace-shell="true"]')).toHaveCount(0);
      await expect(page.getByRole('button',{name:'Review synthetic case'})).toHaveCount(0);
   }
   expect(forbidden).toEqual([]);
 });
 test('actual non-owner session receives no owner navigation or controls',async({page,baseURL})=>{
   const forbidden=await isolate(page,baseURL,false);await page.setViewportSize({width:1440,height:900});const shell=await mounted(page,'super-admin');
   await expect(page.getByTestId('fixture-auth-role')).toHaveText('customer');await expect(shell).toHaveAttribute('data-role-ready','false');await expect(page.getByTestId('permission-held')).toBeVisible();
   await expect(shell.locator('[data-slot="sidebar-content"][role="navigation"] a')).toHaveCount(0);await expect(shell.getByRole('button',{name:'Refresh Live Data'})).toHaveCount(0);await expect(shell.getByRole('button',{name:'Review synthetic case'})).toHaveCount(0);await expect(shell.getByRole('link',{name:/^Notifications/i})).toHaveCount(0);expect(forbidden).toEqual([]);
 });
});
test.describe('Original extended touch geometry',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
 test.skip(process.env.E2E_VISUAL_FIXTURE!=='true','Requires exact local fixture');
 for(const role of ['super-admin','corporate-customer'] as const)test(role+' touch targets and keyboard close',async({page,baseURL})=>{
   const forbidden=await isolate(page,baseURL,role==='super-admin');const shell=await mounted(page,role);await expect(shell).toHaveAttribute('data-role-ready','true');expect(await page.evaluate(()=>matchMedia('(pointer:coarse)').matches)).toBe(true);
   const trigger=shell.locator('[data-slot="sidebar-trigger"]'),account=shell.getByRole('button',{name:'Account menu'});
   for(const c of [trigger,account]){const box=await c.boundingBox();expect(box?.width).toBeGreaterThanOrEqual(44);expect(box?.height).toBeGreaterThanOrEqual(44);}
   await trigger.click();const dialog=page.getByRole('dialog',{name:'Sidebar'});await expect(dialog).toBeVisible();const first=dialog.locator('[data-slot="sidebar-content"] a').first();const box=await first.boundingBox();expect(box?.height).toBeGreaterThanOrEqual(44);await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
   await account.click();const item=page.getByRole('menuitem',{name:'My account'});await expect(item).toBeVisible();await expect.poll(async()=>(await item.boundingBox())?.height??0,{timeout:3000,message:'Touch menu after original opening animation'}).toBeGreaterThanOrEqual(44);await page.keyboard.press('Escape');await expect(item).toHaveCount(0);
   if(role==='super-admin'){const entity=shell.getByRole('link',{name:'Inspect company'}).first();await expect(entity).toBeVisible();expect((await entity.boundingBox())?.height??0).toBeGreaterThanOrEqual(44);}
   expect(forbidden).toEqual([]);
 });
});
