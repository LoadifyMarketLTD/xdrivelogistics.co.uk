import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { COMPANY, USER, mockWorkspace } from './helpers/workspaceRecoveryFixtures';
const origin='http://127.0.0.1:3197', provider='https://placeholder.supabase.co';
const driverId='44444444-4444-4444-8444-444444444444';
const roles=['owner','driver','carrier','company-admin','fleet','dispatcher','broker','customer'] as const;
const widths=[1920,1440,1024,768,390,360,320];
const uuid=(i:number)=>'55555555-5555-4555-8555-'+String(i).padStart(12,'0');
const jobs=Array.from({length:65},(_,i)=>({
 id:uuid(i+1),company_id:COMPANY,owner_company_id:COMPANY,created_by:USER,assigned_driver_id:driverId,
 awarded_carrier_company_id:COMPANY,assigned_company_id:COMPANY,status:'in_transit',current_status:'in_transit',
 load_reference:'FIXTURE-BOOKING-'+String(i+1).padStart(3,'0'),booking_reference:'FIXTURE-BOOKING-'+String(i+1).padStart(3,'0'),
 client_name:'Synthetic Commercial Transport Company Limited',pickup_location:'Long Test Collection Address, Industrial Estate, Blackburn BB1 1AA FIXTURE-UNIQUE-'+String(i+1).padStart(3,'0'),
 delivery_location:'Long Test Delivery Address, Distribution Centre, Leeds LS1 1AA',pickup_postcode:'BB1 1AA',delivery_postcode:'LS1 1AA',
 pickup_datetime:'2027-01-01T10:00:00Z',delivery_datetime:'2027-01-01T13:00:00Z',pickup_date:'2027-01-01',delivery_date:'2027-01-01',
 created_at:'2027-01-01T09:00:00Z',updated_at:'2027-01-01T10:30:00Z',vehicle_type:'luton'
}));
async function measurements(page:Page){
 return page.evaluate(()=>{
  const scope=document.querySelector('[data-hercules-workspace-shell="true"]'), content=scope?.querySelector('[data-hercules-workspace-content="true"]');
  if(!scope||!content)throw Error('Actual Hercules component missing');
  const visible=(e:Element)=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
  const own=(e:Element)=>[...e.childNodes].some(n=>n.nodeType===Node.TEXT_NODE&&n.textContent?.trim());
  const textNodes=[...content.querySelectorAll('h1,h2,h3,p,span,label,th,td,button,a,input,select,textarea')].filter(e=>visible(e)&&(own(e)||e.matches('input,select,textarea')));
  const box=(e:Element)=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)}};
  const describe=(e:Element)=>{const s=getComputedStyle(e);return {tag:e.tagName,label:(e.textContent||e.getAttribute('aria-label')||'').trim().slice(0,110),font:s.fontFamily,size:parseFloat(s.fontSize),line:s.lineHeight,weight:s.fontWeight,overflow:s.overflowX,ellipsis:s.textOverflow,box:box(e)}};
  const histogram:Record<string,number>={};for(const e of textNodes){const size=getComputedStyle(e).fontSize;histogram[size]=(histogram[size]||0)+1;}
  const controls=textNodes.filter(e=>e.matches('button,a,input,select,textarea,[role=tab]'));
  const smallControl=controls.filter(e=>parseFloat(getComputedStyle(e).fontSize)<12).map(describe);
  const clipped=textNodes.filter(e=>e.scrollWidth>e.clientWidth+2&&e.clientWidth>0&&getComputedStyle(e).overflowX==='hidden').map(describe);
  const controlsOutside=controls.filter(e=>{const r=e.getBoundingClientRect();return (r.left<-1||r.right>innerWidth+1)&&!e.closest('[data-slot="table-container"],[style*="overflow"],.overflow-x-auto');}).map(describe);
  const heading=[...content.querySelectorAll('h1,h2,h3')].filter(visible).map(describe);
  const tables=[...content.querySelectorAll('table')].filter(visible).map(e=>({rows:e.querySelectorAll('tbody tr').length,box:box(e),scroll:e.parentElement?.scrollWidth,client:e.parentElement?.clientWidth}));
  const pagination=[...content.querySelectorAll('button,[role=button],a')].filter(e=>visible(e)&&/^(next|previous|prev|first|last)( page)?$/i.test((e.getAttribute('aria-label')||e.textContent||'').trim())).map(e=>({...describe(e),disabled:e.hasAttribute('disabled')||e.getAttribute('aria-disabled')==='true'}));
  const originalTypography=[...content.querySelectorAll('[data-hercules-kpi-label],[data-hercules-table-heading]')].filter(visible).map(describe);
  const fixtureBanner=[...content.querySelectorAll(':scope > p')].find(e=>e.textContent?.trim()==='LOCAL TEST DATA - no production actions');
  const fixtureBannerHeight=fixtureBanner?.getBoundingClientRect().height??0;
  const root=getComputedStyle(document.documentElement);
  return {width:innerWidth,dpr:devicePixelRatio,rootFont:root.fontSize,family:getComputedStyle(scope).fontFamily,scope:box(scope),content:box(content),viewportOverflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),textCount:textNodes.length,histogram,heading,smallControl,clipped,controlsOutside,tables,pagination,originalTypography,fixtureBannerHeight};
 });
}
test.use({serviceWorkers:'block'});
for(const role of roles)test('visual metrics '+role,async({page,baseURL},info)=>{
 test.setTimeout(180000);
 if(baseURL!==origin||process.env.NEXT_PUBLIC_SUPABASE_URL!==provider||process.env.E2E_VISUAL_FIXTURE!=='true')throw Error('Local isolated fixture only');
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const driver=role==='owner'||role==='driver';
 const profileRole=role==='customer'?'customer':role==='broker'?'broker':role==='owner'?'owner_driver':role==='driver'?'driver':'company_admin';
 const companyType=role==='customer'?'customer':role==='broker'?'broker':'carrier';
 const datasets:Record<string,unknown[]>={profiles:[{user_id:USER,full_name:'Fixture Operator',role:profileRole,status:'active',is_driver:driver,company_id:COMPANY,xd_id:'XD-TEST-USER'}],companies:[{id:COMPANY,name:'Fixture Company',company_type:companyType,status:'active'}],jobs,bids:jobs.slice(0,7).map((j,i)=>({id:uuid(100+i),job_id:j.id,company_id:COMPANY,status:i%2?'accepted':'submitted',amount:123.45,bid_price_gbp:123.45,currency:'GBP',bidder_driver_id:driverId,bidder_user_id:USER,created_at:'2027-01-01T10:00:00Z'}))};
 if(driver)datasets.drivers=[{id:driverId,user_id:USER,company_id:COMPANY,driver_type:role==='owner'?'owner_driver':'company_driver',status:'active',app_access:true,can_commercial_bid:role==='owner',availability_status:'available',future_position:'BB1 1AA',future_position_date:'2027-01-01T09:00:00Z'}];
 await mockWorkspace(page,role,false,false,datasets);
 await page.route('**/api/driver/marketplace/loads',r=>r.fulfill({json:{loads:[{id:uuid(400),pickup_area:'Synthetic long collection town address',delivery_area:'Synthetic long delivery town address',pickup_datetime:'2027-01-01T15:00:00Z',distance_miles:25,distance_to_pickup_miles:null,budget_amount:123.45,currency:'GBP'}]}}));
 await page.route('**/api/driver/dashboard/commercial-summary?*',r=>r.fulfill({json:{recordedGrossMargin:120,subcontractSpend:10,accountsPayable:{received:1,dueForPayment:1,awaitingPayment:1,totalGross:10},bookingsSubcontracted:1,feedback90Days:{received:2,given:1,receivedRatingAverage:4.5}}}));
 await page.route('**/api/driver/diary/company-names',r=>r.fulfill({json:{members:[]}}));
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const records:unknown[]=[];
 for(const screen of ['original-dashboard','original-jobs']){
  await page.setViewportSize({width:1920,height:950});
  const response=await page.goto('/visual-fixture/workspace-recovery/'+role+'?screen='+screen,{waitUntil:'domcontentloaded'});
  expect(response?.status()).toBe(200);
  const content=page.locator('[data-hercules-workspace-content="true"]');
  await expect(content.locator('h1').first()).toBeVisible({timeout:60000});
  if(role==='owner'&&screen==='original-dashboard')await expect(content.getByRole('heading',{name:'Owner Driver Dashboard',exact:true})).toBeVisible();
  expect(await content.locator('h1').first().textContent()).not.toContain('Account recovery');
  if(screen==='original-jobs'){
    await expect(content.getByText(/FIXTURE-BOOKING|Long Test Collection/).first()).toBeVisible({timeout:30000});
    if(driver){
      const pagination=content.getByRole('navigation',{name:'Pagination'});
      await expect(pagination).toBeVisible();
      await expect(content.locator('tbody tr')).toHaveCount(12);
      await expect(pagination).toContainText(/1.?12 of 65/);
      await pagination.getByRole('button',{name:'Next',exact:true}).click();
      await expect(pagination).toContainText(/13.?24 of 65/);
      await pagination.getByRole('button',{name:'Previous',exact:true}).click();
      await expect(pagination).toContainText(/1.?12 of 65/);
      await pagination.getByRole('button',{name:'Next',exact:true}).click();
      await content.getByRole('searchbox').fill('FIXTURE-UNIQUE-065');
      await expect(content.locator('tbody tr')).toHaveCount(1);
      await content.getByRole('searchbox').clear();
      await expect(pagination).toContainText(/1.?12 of 65/);
    }
  }
  await page.evaluate(()=>document.fonts.ready);
  for(const width of widths){
    await page.setViewportSize({width,height:width<768?844:950});
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const geometry=await measurements(page);
    records.push({role,screen,...geometry});
    expect(geometry.viewportOverflow).toBeLessThanOrEqual(1);
    expect(geometry.originalTypography.every(entry=>Math.abs(entry.size-11)<0.1)).toBe(true);
    expect(Math.abs(geometry.heading[0].box.y-geometry.content.y-geometry.fixtureBannerHeight-45)).toBeLessThanOrEqual(1);
    if(role==='owner'&&screen==='original-dashboard'){
      expect(geometry.clipped.filter(e=>/Long Test Collection Address|Synthetic long collection town address|Matching loads|Live quotes|Unpaid invoices/i.test(e.label))).toEqual([]);
    }
    if(width===1920||width===390||width===320)await page.screenshot({path:info.outputPath(role+'-'+screen+'-'+width+'.png'),fullPage:true});
  }
 }
 fs.writeFileSync(info.outputPath('measured-geometry.json'),JSON.stringify({role,fixture:true,errors,records},null,2));
 expect(errors).toEqual([]);
});
for(const role of ['super-admin','corporate-customer'] as const)test('visual metrics '+role,async({page,baseURL},info)=>{
 test.setTimeout(120000);
 if(baseURL!==origin||process.env.NEXT_PUBLIC_SUPABASE_URL!==provider||process.env.E2E_VISUAL_FIXTURE!=='true')throw Error('Local isolated fixture only');
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const owner=role==='super-admin';
 await mockWorkspace(page,owner?'carrier':'customer',false,!owner,owner?{profiles:[{user_id:USER,full_name:'Fixture Platform Owner',role:'owner',status:'active',is_driver:false,company_id:COMPANY,xd_id:'XD-TEST-OWNER'}]}:{});
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const records:unknown[]=[];
 // Corporate dashboard and Super Admin Directory are actual renderers. The
 // governance controls screen is a bounded synthetic primitive fixture.
 for(const screen of owner?['controls','directory']:['corporate-dashboard']){
  await page.setViewportSize({width:1920,height:950});
  const response=await page.goto('/visual-fixture/extended-workspace/'+role+(screen==='directory'?'?screen=directory':''),{waitUntil:'domcontentloaded'});
  expect(response?.status()).toBe(200);
  const shell=page.locator('[data-hercules-workspace-shell="true"]');
  await expect(shell).toHaveAttribute('data-role-ready','true',{timeout:60000});
  const content=shell.locator('[data-hercules-workspace-content="true"]');
  await expect(content.locator('h1').first()).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  for(const width of widths){
    await page.setViewportSize({width,height:width<768?844:950});
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const geometry=await measurements(page);records.push({role,screen,...geometry});expect(geometry.viewportOverflow).toBeLessThanOrEqual(1);
    expect(geometry.originalTypography.every(entry=>Math.abs(entry.size-11)<0.1)).toBe(true);
    if(width===1920||width===390||width===320)await page.screenshot({path:info.outputPath(role+'-'+screen+'-'+width+'.png'),fullPage:true});
  }
 }
 fs.writeFileSync(info.outputPath('measured-geometry.json'),JSON.stringify({role,fixture:true,errors,records},null,2));expect(errors).toEqual([]);
});