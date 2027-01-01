import { expect, test } from '@playwright/test';
import { COMPANY, USER, mockWorkspace } from './helpers/workspaceRecoveryFixtures';
const origin='http://127.0.0.1:3197';
const cases=[['carrier','My Jobs'],['fleet','My Jobs'],['dispatcher','My Jobs'],['broker','Bookings'],['customer','Bookings'],['owner','My Jobs'],['driver','My Jobs']] as const;
const driverId='44444444-4444-4444-8444-444444444444';
const jobId='55555555-5555-4555-8555-555555555555';
test.use({serviceWorkers:'block'});
test.describe('Actual 4179 jobs and diary page renderers with isolated records',()=>{
  test.skip(process.env.E2E_VISUAL_FIXTURE!=='true','Requires explicit local test fixtures');
  for(const [role,title] of cases){
    test(role+' original jobs renderer',async({page,baseURL},info)=>{
      test.setTimeout(120000);
      if(baseURL!==origin||process.env.NEXT_PUBLIC_SUPABASE_URL!=='https://placeholder.supabase.co') throw new Error('Local isolated fixture only');
      const errors:string[]=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      const driver=role==='owner'||role==='driver';
      const profileRole=role==='customer'?'customer':role==='broker'?'broker':role==='owner'?'owner_driver':role==='driver'?'driver':'company_admin';
      const companyType=role==='customer'?'customer':role==='broker'?'broker':'carrier';
      const datasets:Record<string,unknown[]>={
        profiles:[{user_id:USER,full_name:'Fixture Operator',role:profileRole,status:'active',is_driver:driver,company_id:COMPANY,xd_id:'XD-TEST-USER'}],
        companies:[{id:COMPANY,name:'Fixture Company',trading_name:'Fixture Company',company_type:companyType,status:'active'}],
        jobs:[{id:jobId,company_id:COMPANY,owner_company_id:COMPANY,created_by:USER,assigned_driver_id:driverId,awarded_carrier_company_id:COMPANY,status:'in_transit',load_reference:'FIXTURE-BOOKING-555',client_name:'Fixture Customer',pickup_location:'Blackburn',pickup_postcode:'BB1 1AA',delivery_location:'Leeds',delivery_postcode:'LS1 1AA',pickup_datetime:'2027-01-01T10:00:00Z',delivery_datetime:'2027-01-01T13:00:00Z',pickup_date:'2027-01-01',delivery_date:'2027-01-01',created_at:'2027-01-01T09:00:00Z'}],
      };
      if(driver)datasets.drivers=[{id:driverId,company_id:COMPANY,user_id:USER,driver_type:role==='owner'?'owner_driver':'company_driver',status:'active',app_access:true,can_commercial_bid:role==='owner',must_change_password:false}];
      await mockWorkspace(page,role,false,false,datasets);
      await page.setViewportSize({width:1440,height:900});
      const response=await page.goto('/visual-fixture/workspace-recovery/'+role+'?screen=original-jobs',{waitUntil:'domcontentloaded'});
      expect(response?.status()).toBe(200);
      const content=page.locator('[data-hercules-workspace-content="true"]');
      await expect(content.getByRole('heading',{name:title,exact:true})).toBeVisible({timeout:45000});
      await expect(content.locator('h1')).toHaveCount(1);
      await expect(content.locator('main,.top-workspace-shell,.cx-diary-filter-rail')).toHaveCount(0);
      const row=content.getByRole('row').filter({hasText:/FIXTURE-BOOKING-555|55555555/i}).first();
      await expect(row).toBeVisible({timeout:20000});
      const search=content.getByRole('searchbox');
      await expect(search).toHaveCount(1);
      await search.fill('NO-MATCH-4179-TEST');
      await expect(row).toHaveCount(0);
      await search.clear();
      await expect(row).toBeVisible();
      if(role==='broker'||role==='customer'){
        await row.click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect(page.getByRole('dialog').getByText('FIXTURE-BOOKING-555',{exact:true})).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
      if(driver){
        const expand=content.getByRole('button',{name:'Expand all jobs',exact:true});
        await expect(expand).toBeEnabled();
        await expand.click();
        await expect(content.getByRole('button',{name:'Collapse all jobs',exact:true})).toHaveAttribute('aria-expanded','true');
        await content.getByRole('button',{name:'Collapse all jobs',exact:true}).click();
        await expect(expand).toHaveAttribute('aria-expanded','false');
      }
      await expect(content.getByText('Blackburn',{exact:false}).first()).toBeVisible();
      for(const width of [1440,390]){
        await page.setViewportSize({width,height:900});
        expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
        await page.screenshot({path:info.outputPath(role+'-jobs-'+width+'.png')});
      }
      expect(errors).toEqual([]);
    });
  }
});