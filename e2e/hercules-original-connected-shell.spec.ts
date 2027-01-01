import { expect, test } from '@playwright/test';
import { COMPANY, USER, mockWorkspace, roots } from './helpers/workspaceRecoveryFixtures';
// Actual connected UI with synthetic identities. Not real tenant/backend qualification.
const cases = [['carrier','company_owner'],['company-admin','company_admin'],['fleet','fleet_manager'],['dispatcher','dispatcher'],['broker','broker'],['customer','customer'],['owner','owner_driver'],['driver','driver']] as const;
const origin='http://127.0.0.1:3197';
// Exact original 4179 mobileNavFor role labels, not the misleading four-module comment.
const mobileLabels:Record<keyof typeof roots,readonly string[]>={carrier:['Jobs','Diary'],'company-admin':['Jobs','Diary'],fleet:['Jobs','Diary'],dispatcher:['Jobs','Diary'],broker:['Loads','Bookings','Track'],customer:['Loads','Bookings','Track','Invoices'],owner:['Loads','Quotes','My Jobs','Diary'],driver:['Jobs','Diary']};
test.use({serviceWorkers:'block'});
test.describe('4179 original connected shell',()=>{
  test.skip(process.env.E2E_VISUAL_FIXTURE!=='true','Requires the explicit local fixture');
  test.beforeEach(async({page,baseURL})=>{
    if(process.env.E2E_VISUAL_FIXTURE!=='true'||process.env.NEXT_PUBLIC_SUPABASE_URL!=='https://placeholder.supabase.co'||baseURL!==origin) throw new Error('Local isolated fixture only');
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  });
  for(const [fixture,role] of cases) for(const width of [1440,390]){
    test(fixture+' at '+width,async({page},info)=>{
      test.setTimeout(120000);
      const errors:string[]=[];
      page.on('pageerror',error=>errors.push(error.message));
      const fontRequests:string[]=[];page.on('request',request=>{if(request.resourceType()==='font')fontRequests.push(request.url());});
      // Driver routes require a real-shaped active, scoped driver record.
      // The generic fixture deliberately has no driver row; preserve that fail-closed policy.
      const driver=fixture==='owner'||fixture==='driver';
      const datasets:Record<string,unknown[]>=driver?{
        profiles:[{user_id:USER,full_name:'Fixture Driver',role:fixture==='owner'?'owner_driver':'driver',status:'active',is_driver:true,company_id:COMPANY,xd_id:'XD-TEST-USER'}],
        drivers:[{id:'44444444-4444-4444-8444-444444444444',company_id:COMPANY,user_id:USER,driver_type:fixture==='owner'?'owner_driver':'company_driver',status:'active',app_access:true,can_commercial_bid:fixture==='owner',must_change_password:false}],
      }:{};
      await mockWorkspace(page,fixture,false,false,datasets);
      await page.setViewportSize({width,height:900});
      const response=await page.goto('/visual-fixture/workspace-recovery/'+fixture+'?screen=shell',{waitUntil:'domcontentloaded'});
      expect(response?.status()).toBe(200);
      const shell=page.locator('[data-hercules-workspace-shell="true"]');
      await expect(shell).toHaveCount(1);
      await expect(shell).toHaveAttribute('data-hydrated','true');
      await expect(shell).toHaveAttribute('data-role-ready','true');
      await expect(shell).toHaveAttribute('data-workspace-role',role);
      if(fixture==='carrier'&&width===1440){
        const loaded=await page.evaluate(async()=>{
          const sans=await document.fonts.load('400 16px "Instrument Sans"');
          const mono=await document.fonts.load('400 16px "JetBrains Mono"');
          await document.fonts.ready;
          const scope=document.querySelector('[data-hercules-workspace-shell="true"]')!;
          return {sans:sans.some(f=>f.status==='loaded'),mono:mono.some(f=>f.status==='loaded'),family:getComputedStyle(scope).fontFamily};
        });
        expect(loaded.sans).toBe(true);
        expect(loaded.mono).toBe(true);
        expect(loaded.family).toContain('Instrument Sans');
        expect(fontRequests.some(url=>url===origin+'/brand/hercules-4179/fonts/InstrumentSans-variable.ttf')).toBe(true);
        expect(fontRequests.some(url=>url===origin+'/brand/hercules-4179/fonts/JetBrainsMono-variable.ttf')).toBe(true);
        expect(fontRequests.every(url=>new URL(url).origin===origin)).toBe(true);
      }
      await expect(shell.locator('main[data-slot="sidebar-inset"]')).toHaveCount(1);
      const content=shell.locator('main > [data-hercules-workspace-content="true"]');
      await expect(content.getByText('LOCAL TEST DATA - no production actions')).toBeVisible();
      await expect(content.locator('main')).toHaveCount(0);
      await expect(page.locator('.top-workspace-shell,.driver-prototype-port,.driver-full-prototype')).toHaveCount(0);
      const trigger=shell.locator('[data-slot="sidebar-trigger"]');
      await expect(trigger).toBeVisible();
      const nav=page.locator('[data-slot="sidebar-content"][role="navigation"]');
      if(width<768){
        const quick=shell.getByRole('navigation',{name:/quick navigation/});
        await expect(quick).toBeVisible();
        await expect(quick.getByRole('link')).toHaveText([...mobileLabels[fixture]]);
        await trigger.click();
        await expect(page.getByRole('dialog',{name:'Sidebar'})).toBeVisible();
      }else{
        const sidebar=page.locator('[data-slot="sidebar"]').first();
        await expect(sidebar).toHaveAttribute('data-state','expanded');
        await trigger.click(); await expect(sidebar).toHaveAttribute('data-state','collapsed'); await page.reload({waitUntil:'domcontentloaded'}); await expect(shell).toHaveAttribute('data-role-ready','true'); await expect(sidebar).toHaveAttribute('data-state','collapsed');
        await trigger.click(); await expect(sidebar).toHaveAttribute('data-state','expanded');
      }
      await expect(nav).toBeVisible();
      const hrefs=await nav.getByRole('link').evaluateAll(links=>links.map(link=>link.getAttribute('href')??''));
      expect(hrefs.length).toBeGreaterThan(0);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      expect(hrefs.every(href=>href.startsWith(roots[fixture])&&!href.startsWith('/super-admin'))).toBe(true);
      if(width<768){await page.keyboard.press('Escape');await expect(page.getByRole('dialog',{name:'Sidebar'})).toHaveCount(0);}
      await shell.getByRole('button',{name:'Account menu'}).click();
      await expect(page.getByRole('menuitem',{name:'Sign out'})).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menuitem',{name:'Sign out'})).toHaveCount(0);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
      expect(errors).toEqual([]);
      await page.screenshot({path:info.outputPath(fixture+'-'+width+'.png')});
    });
  }
  for(const fixture of ['owner','driver'] as const){
    test(fixture+' without scoped driver evidence denies protected links',async({page})=>{
      test.setTimeout(120000);
      await mockWorkspace(page,fixture);
      await page.setViewportSize({width:1440,height:900});
      await page.goto('/visual-fixture/workspace-recovery/'+fixture+'?screen=shell',{waitUntil:'domcontentloaded'});
      const shell=page.locator('[data-hercules-workspace-shell="true"]');
      await expect(shell).toHaveAttribute('data-role-ready','true');
      await expect(shell.locator('[data-slot="sidebar-content"][role="navigation"] a')).toHaveCount(0);
      await expect(shell.getByRole('button',{name:/^post load$/i})).toHaveCount(0);
      await expect(shell.getByRole('button',{name:/^book direct$/i})).toHaveCount(0);
      await expect(shell.getByRole('link',{name:/^notifications/i})).toHaveCount(0);
      await expect(shell.getByRole('link',{name:'Open messenger'})).toHaveCount(0);
      await expect(shell.getByRole('button',{name:'Account menu'})).toBeVisible();
    });
  }
});
test.describe('Original touch controls',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  test.skip(process.env.E2E_VISUAL_FIXTURE!=='true','Requires local fixture');
  test('carrier touch target geometry',async({page,baseURL},info)=>{
    test.setTimeout(120000);
    if(baseURL!==origin||process.env.NEXT_PUBLIC_SUPABASE_URL!=='https://placeholder.supabase.co')throw new Error('Local isolated fixture only');
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    await mockWorkspace(page,'carrier');
    await page.goto('/visual-fixture/workspace-recovery/carrier?screen=shell',{waitUntil:'domcontentloaded'});
    const shell=page.locator('[data-hercules-workspace-shell="true"]');
    await expect(shell).toHaveAttribute('data-role-ready','true');
    expect(await page.evaluate(()=>matchMedia('(pointer:coarse)').matches)).toBe(true);
    const trigger=shell.locator('[data-slot="sidebar-trigger"]');
    const account=shell.getByRole('button',{name:'Account menu'});
    for(const control of [trigger,account]){
      const box=await control.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    await trigger.click();
    const dialog=page.getByRole('dialog',{name:'Sidebar'});
    await expect(dialog).toBeVisible();
    const link=dialog.locator('[data-slot="sidebar-menu-button"]').first();
    await expect(link).toBeVisible();
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Escape');
    await account.click();
    const signout=page.getByRole('menuitem',{name:'Sign out'});
    await expect(signout).toBeVisible();
    await expect.poll(async()=>(await signout.boundingBox())?.height??0,{timeout:3000,message:"Touch menu after original opening animation"}).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Escape');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({path:info.outputPath('carrier-touch.png')});
  });
});
test.describe('Actual common original dialog adapter',()=>{
  test.skip(process.env.E2E_VISUAL_FIXTURE!=='true','Requires local fixture');
  test('locked dismiss and explicit callback behavior',async({page,baseURL},info)=>{
    test.setTimeout(120000);
    if(baseURL!==origin||process.env.NEXT_PUBLIC_SUPABASE_URL!=='https://placeholder.supabase.co')throw new Error('Local isolated fixture only');
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    await mockWorkspace(page,'carrier');
    await page.setViewportSize({width:390,height:844});
    await page.goto('/visual-fixture/workspace-recovery/carrier?screen=dialog',{waitUntil:'domcontentloaded'});
    const open=page.getByRole('button',{name:'Open dialog',exact:true});
    await open.click();
    const dialog=page.getByRole('dialog',{name:'Fixture confirmation'});
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Fixture subheader')).toBeVisible();
    await expect(dialog.getByText('Fixture footer')).toBeVisible();
    await expect(dialog.getByRole('textbox',{name:'Fixture input'})).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button',{name:'Confirm fixture'})).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('textbox',{name:'Fixture input'})).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('dialog-dismissals')).toHaveText('1');
    await page.getByRole('button',{name:'Open locked dialog',exact:true}).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await page.mouse.click(2,2);
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('dialog-dismissals')).toHaveText('1');
    await page.screenshot({path:info.outputPath('actual-original-locked-dialog.png')});
    await dialog.getByRole('button',{name:'Confirm fixture'}).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('dialog-confirmations')).toHaveText('1');
  });
});