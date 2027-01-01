import {expect,test,type Page,type TestInfo} from '@playwright/test';
import {COMPANY,USER,mockWorkspace,roots} from './helpers/workspaceRecoveryFixtures';
const origin='http://127.0.0.1:3197';
type Role=keyof typeof roots;
const allRoles=['carrier','company-admin','fleet','dispatcher','broker','customer','owner','driver'] as const;
const driverId='44444444-4444-4444-8444-444444444444';
const testInvoice={id:'88888888-8888-4888-8888-888888888888',invoice_number:'FIXTURE-INVOICE-4179',company_id:COMPANY,created_by:USER,supplier_company_id:COMPANY,client_name:'Fixture Customer',status:'Sent',payment_status:'unpaid',amount:120,net_amount:100,vat_amount:20,vat_rate:20,currency:'GBP',invoice_date:'2027-01-01',due_date:'2027-01-31',payment_terms:'30 days',created_at:'2027-01-01T09:00:00Z'};
const ledger=(direction:'receivable'|'payable',id:string,amount:number)=>({id,invoiceNumber:'FIXTURE-'+direction.toUpperCase(),jobId:null,counterpartyName:'Fixture '+direction,direction,lifecycle:'awaiting_payment',invoiceStatus:'Sent',paymentStatus:'unpaid',currency:'GBP',net:amount,vat:0,gross:amount,paidAmount:0,outstandingAmount:amount,vatRate:0,invoiceDate:'2027-01-01',dueDate:'2027-01-31',agingBucket:'current'});
async function setup(page:Page,role:Role,baseURL:string|undefined){
 if(baseURL!==origin||process.env.NEXT_PUBLIC_SUPABASE_URL!=='https://placeholder.supabase.co')throw new Error('Local synthetic fixture only');
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const driver=role==='owner'||role==='driver';
 const profileRole=role==='customer'?'customer':role==='broker'?'broker':role==='owner'?'owner_driver':role==='driver'?'driver':'company_admin';
 const companyType=role==='customer'?'customer':role==='broker'?'broker':'carrier';
 await mockWorkspace(page,role,false,false,{
  profiles:[{user_id:USER,full_name:'Fixture Operator',role:profileRole,status:'active',is_driver:driver,company_id:COMPANY,xd_id:'XD-TEST-USER'}],
  companies:[{id:COMPANY,name:'Fixture Company',trading_name:'Fixture Company',company_type:companyType,status:'active',xd_id:'XD-TEST-001'}],
  ...(driver?{drivers:[{id:driverId,company_id:COMPANY,user_id:USER,driver_type:role==='owner'?'owner_driver':'company_driver',status:'active',app_access:true,can_commercial_bid:role==='owner',must_change_password:false}]}:{}),invoices:[testInvoice]
 });
 // Intercept all state-changing local API routes after the common mock, so no operation
 // from these tests can reach a real service. RPCs / Supabase are already synthetic.
 const mutations:string[]=[];
 await page.route('**/api/**',route=>{const method=route.request().method();if(!['GET','HEAD','OPTIONS'].includes(method)){mutations.push(new URL(route.request().url()).pathname);return route.fulfill({status:409,json:{error:'Fixture mutation blocked'}})}return route.fallback()});
 await page.setViewportSize({width:1440,height:900});return {errors,mutations};
}
async function mount(page:Page,role:Role,screen:string,title:string){
 const response=await page.goto('/visual-fixture/workspace-recovery/'+role+'?screen='+screen,{waitUntil:'domcontentloaded'});expect(response?.status()).toBe(200);
 const content=page.locator('[data-hercules-workspace-content="true"]');
 await expect(content.getByRole('heading',{name:title,exact:true})).toBeVisible({timeout:45000});
 await expect(content.locator('h1')).toHaveCount(1);
 await expect(content.locator('main,.top-workspace-shell,.cx-diary-filter-rail')).toHaveCount(0);
 return content;
}
async function viewportCheck(page:Page,info:TestInfo,name:string,errors:string[],mutations:string[]){
 for(const width of [1440,390]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);await page.screenshot({path:info.outputPath(name+'-'+width+'.png')})}
 expect(errors).toEqual([]);expect(mutations).toEqual([]);
}
test.use({serviceWorkers:'block'});
test.describe('Actual core workspace settings, posting, finance and permissions',()=>{
 test.skip(process.env.E2E_VISUAL_FIXTURE!=='true','Explicit local synthetic fixture only');
 for(const role of allRoles)test(role+' actual Settings sections',async({page,baseURL},info)=>{
  const {errors,mutations}=await setup(page,role,baseURL);
  const c=await mount(page,role,'original-settings','Settings');const nav=c.getByRole('navigation',{name:'Settings sections'});
  const profile=nav.getByRole('button',{name:'My Profile',exact:true});await profile.click();await expect(profile).toHaveAttribute('aria-current','page');
  const security=nav.getByRole('button',{name:'Security',exact:true});await security.click();await expect(security).toHaveAttribute('aria-current','page');await expect(c.getByRole('button',{name:'Update password',exact:true})).toBeVisible();
  await profile.click();await expect(profile).toHaveAttribute('aria-current','page');await viewportCheck(page,info,role+'-settings',errors,mutations);
 });
 for(const role of ['carrier','company-admin','broker','customer','owner'] as const)test(role+' actual Post Load validation and focus',async({page,baseURL},info)=>{
  const {errors,mutations}=await setup(page,role,baseURL);
  const c=await mount(page,role,'original-post-load','Post Load');const form=c.getByTestId('hercules-post-load-form');await expect(form).toBeVisible();
  const publish=form.getByRole('button',{name:'Post Load',exact:true});await expect(publish).toBeEnabled();await publish.click();
  await expect(form.getByRole('alert').filter({hasText:/Load details are incomplete or invalid|fixed-price post needs|schedule|collection date/i})).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>document.activeElement?.closest('[data-testid=hercules-post-load-form]')?document.activeElement.getAttribute('aria-invalid'):null), {timeout:5000}).toBe('true');
  await viewportCheck(page,info,role+'-post-load',errors,mutations);
 });
 for(const role of ['carrier','company-admin','broker','customer'] as const)test(role+' actual finance ledger and direction',async({page,baseURL},info)=>{
  const {errors,mutations}=await setup(page,role,baseURL);
  await page.route('**/api/workspace/finance/control',route=>route.fulfill({json:{invoices:[ledger('receivable','11111111-1111-4111-8111-111111111199',120),ledger('payable','22222222-2222-4222-8222-222222222299',75)],readyToInvoice:[],counterparties:[],summary:{receivableOutstanding:120,payableOutstanding:75,overdueCount:0,overdueValue:0,paidValue:0,readyToInvoiceCount:0,receivableAging:{current:120},payableAging:{current:75}},generatedAt:'2027-01-01T12:00:00.000Z'}}));
  const c=await mount(page,role,'original-finance','Finance and Invoicing');const sales=c.getByRole('row').filter({hasText:'FIXTURE-RECEIVABLE'});const purchases=c.getByRole('row').filter({hasText:'FIXTURE-PAYABLE'});
  if(role==='customer'){await expect(purchases).toBeVisible();await expect(sales).toHaveCount(0);await expect(c.getByRole('button',{name:/Sales invoices/})).toHaveCount(0)}else{await expect(sales).toBeVisible();await expect(purchases).toHaveCount(0);await c.getByRole('button',{name:/Purchase invoices/}).click();await expect(purchases).toBeVisible();await expect(sales).toHaveCount(0);await c.getByRole('button',{name:/Sales invoices/}).click();await expect(sales).toBeVisible()}
  await viewportCheck(page,info,role+'-finance',errors,mutations);
 });
 for(const role of ['owner','driver'] as const)test(role+' actual Network tools enforce real capabilities',async({page,baseURL},info)=>{
  const {errors,mutations}=await setup(page,role,baseURL);const c=await mount(page,role,'original-network','Network & Tools');
  await expect(c.getByRole('link',{name:'Open Messages',exact:true})).toBeVisible();
  for(const label of ['Open Freight Marketplace','Open Directory','Open Return Journeys']){const link=c.getByRole('link',{name:label,exact:true});if(role==='owner')await expect(link).toBeVisible();else await expect(link).toHaveCount(0)}
  await viewportCheck(page,info,role+'-network',errors,mutations);
 });
 for(const role of ['carrier','company-admin'] as const)test(role+' actual Invoice register search and new invoice route',async({page,baseURL},info)=>{
  const {errors,mutations}=await setup(page,role,baseURL);const c=await mount(page,role,'original-invoices','Invoices');
  const row=c.getByRole('row').filter({hasText:'FIXTURE-INVOICE-4179'});await expect(row).toBeVisible();
  const search=c.getByRole('searchbox');await search.fill('NO-INVOICE-4179');await expect(row).toHaveCount(0);await search.clear();await expect(row).toBeVisible();
  await c.getByRole('button',{name:'Create Invoice',exact:true}).click();await expect(page.getByTestId('navigation-target')).toHaveText('/admin/invoices/new');
  await viewportCheck(page,info,role+'-invoices',errors,mutations);
 });
});
test.describe('Owner Driver actual full page mounts and 4179 system',()=>{
 test.skip(process.env.E2E_VISUAL_FIXTURE!=='true','Explicit isolated local fixture only');
 for(const [screen,title] of [['alerts','Load Alerts'],['finance','Finance and Invoicing'],['documents','Documents'],['availability','Availability'],['posted-loads','My Posted Loads & Drafts'],['quotes','Quotes'],['freight-vision','Live Operations Map'],['fleet','My Fleet'],['reports','Reports'],['history','Diary'],['load-search','Marketplace search']] as const)test('Owner Driver '+screen,async({page,baseURL},info)=>{
   test.setTimeout(120000);const {errors,mutations}=await setup(page,'owner',baseURL);
   await page.route('**/api/driver/load-alert-preferences',r=>r.request().method()==='GET'?r.fulfill({json:{preference:{enabled:false,currentRadiusEnabled:true,homeOutcodeEnabled:false,homeOutcode:'BB1',futurePositionEnabled:false,radiusMiles:30,currentLocationMaxAgeMinutes:60,requireVehicleMatch:false,minimumBudgetGbp:null,inAppEnabled:true,emailEnabled:false,pushEnabled:false},context:{futurePosition:null,futurePositionDate:null,availabilityStatus:'available',vehicleType:'luton',vehicleRegistration:'TEST'}}}):r.fallback());
   await page.route('**/api/driver/finance/invoices?*',r=>r.fulfill({json:{rows:[{id:testInvoice.id,invoice_number:testInvoice.invoice_number,job_ref:'FIXTURE',job_id:null,invoice_date:'2027-01-01',due_date:'2027-01-31',status:'Sent',payment_status:'unpaid',client_name:'Fixture Customer',amount:120,net_amount:100,vat_amount:20,paid_amount:0,outstanding_amount:120,currency:'GBP'}],invoiceSummary:{total:1,draft:0,sent:1,overdue:0,paid:0,disputed:0,cancelled:0},valueSummary:{net:100,vat:20,gross:120,paid:0,outstanding:120,issuedNet:100,issuedVat:20,issuedGross:120,issuedOutstanding:120}}}));
   await page.route('**/api/driver/finance/jobs/eligible',r=>r.fulfill({json:{rows:[]}}));
   await page.route('**/api/driver/documents',r=>r.request().method()==='GET'?r.fulfill({json:{driverId,companyId:COMPANY,documents:[]}}):r.fallback());
   await page.route('**/api/driver/vehicles',r=>r.request().method()==='GET'?r.fulfill({json:{vehicles:[],canonicalVehicleSignalAvailable:true,canonicalVehicleId:null}}):r.fallback());
   await page.route('**/api/driver/availability-slots',r=>r.request().method()==='GET'?r.fulfill({json:{slots:[]}}):r.fallback());
   await page.route('**/api/driver/posted-loads',r=>r.fulfill({json:{jobs:[]}}));
   await page.route('**/api/driver/marketplace/loads?view=quote_history',r=>r.fulfill({json:{loads:[]}}));
   await page.route('**/api/driver/diary/company-names',r=>r.fulfill({json:{members:[]}}));
   await page.route('**/api/driver/diary/company-snapshot',r=>r.fulfill({json:{jobs:[],reviews:[]}}));
   await page.route('**/api/location/postcode-addresses?*',r=>r.fulfill({json:{suggestions:['Blackburn, Lancashire','Blackburn, Lancashire, GB']}}));
   const c=await mount(page,'owner','original-driver-'+screen,title);
   if(screen==='reports'){
     await page.setViewportSize({width:320,height:900});
     const tabs=c.getByRole('tablist',{name:'Report categories'});
     for(const [label,heading] of [['Loads','Load records'],['Quotes','Quotation records'],['Bookings','Booking records'],['Invoices','Invoice records']] as const){
       await tabs.getByRole('tab',{name:label,exact:true}).click();
       await expect(c.getByRole('heading',{name:heading,exact:true})).toBeVisible();
       expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),label+' report at 320').toBeLessThanOrEqual(1);
     }
     await expect(c.getByRole('row').filter({hasText:testInvoice.invoice_number})).toBeVisible();
     await tabs.getByRole('tab',{name:'Overview',exact:true}).click();
     await expect(c.getByRole('heading',{name:'Job activity',exact:true})).toBeVisible();
     await expect(c.getByRole('combobox',{name:'Reporting period'})).toBeVisible();
   }
   if(screen==='finance'){await expect(c.getByRole('row').filter({hasText:testInvoice.invoice_number})).toBeVisible();await expect(c.getByRole('heading',{name:'Ageing',exact:true})).toBeVisible();await expect(c.getByText('Net VAT position',{exact:true})).toBeVisible();await expect(c.getByRole('button',{name:'Export ledger'})).toBeEnabled();await c.getByRole('button',{name:'Export ledger'}).click();const download=page.waitForEvent('download');await page.getByRole('menuitem',{name:'CSV',exact:true}).click();expect((await download).suggestedFilename()).toContain('xdrive-owner-receivables-ledger');await c.getByRole('tab',{name:'Invoices',exact:true}).click();await expect(c.getByRole('row').filter({hasText:testInvoice.invoice_number})).toBeVisible();await c.getByRole('searchbox').fill('not-found');await expect(c.getByRole('row').filter({hasText:testInvoice.invoice_number})).toHaveCount(0);await c.getByRole('searchbox').clear();await expect(c.getByRole('row').filter({hasText:testInvoice.invoice_number})).toBeVisible();}
   if(screen==='load-search'){const input=c.getByPlaceholder('Location / postcode').first();await input.fill('Blackburn');const popup=page.locator('[data-xdrive-location-suggestions="true"]');await expect(popup).toBeVisible();await expect(popup).toContainText('Blackburn, Lancashire');await expect(popup).not.toContainText('BLACKB URN');await input.press('ArrowDown');await input.press('Enter');await expect(input).toHaveValue(/Blackburn/);await expect(popup).toHaveCount(0);}
   if(screen==='fleet'){await expect(c.getByRole('tab',{name:'Fleet register'})).toHaveAttribute('aria-selected','true');}
   if(screen==='alerts'){await expect(c.getByText('Matching & Alerts',{exact:true})).toBeVisible();}
   for(const width of [1920,1440,1024,768,390,360,320]){await page.setViewportSize({width,height:900});await page.evaluate(()=>document.fonts.ready);expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),screen+' width '+width).toBeLessThanOrEqual(1);const style=await c.evaluate(e=>({family:getComputedStyle(e).fontFamily,primary:getComputedStyle(e).getPropertyValue('--primary').trim(),radius:getComputedStyle(e).getPropertyValue('--radius').trim()}));expect(style.family).toContain('Inter');expect(style.primary).toBe('#0b2f6b');expect(style.radius).toBe('0.75rem');if(width===1440||width===390)await page.screenshot({path:info.outputPath(screen+'-'+width+'.png')});}
   expect(errors).toEqual([]);expect(mutations).toEqual([]);
 });
});
test('Authentic 4179 actual control geometry, color and contextual navigation',async({page,baseURL},info)=>{
 test.skip(process.env.E2E_VISUAL_FIXTURE!=='true','Isolated local fixture only');test.setTimeout(120000);
 const {errors,mutations}=await setup(page,'owner',baseURL);
 const c=await mount(page,'owner','original-driver-load-search','Marketplace search');
 const shell=page.locator('[data-hercules-workspace-shell="true"]'),nav=shell.locator('[data-slot="sidebar-content"][role="navigation"]');
 await expect(nav.getByRole('link',{name:'Find loads',exact:true})).toHaveAttribute('aria-current','page');
 await expect(nav.locator('a[href="/driver/load-alerts"]')).toHaveCount(0);
 const tools=shell.getByRole('button',{name:'Page tools'});await expect(tools).toBeVisible();await tools.click();
 const alerts=page.getByRole('menuitem',{name:'Auto-match & Alerts',exact:true});await expect(alerts).toBeVisible();
 await alerts.click();await expect(page.getByTestId('navigation-target')).toHaveText('/driver/load-alerts');
 const action=shell.getByRole('button',{name:'POST LOAD',exact:true});await expect(action).toBeVisible();
 const actual=await action.evaluate(e=>{const s=getComputedStyle(e),b=e.getBoundingClientRect();return {fill:s.backgroundColor,color:s.color,radius:parseFloat(s.borderTopLeftRadius),height:b.height,font:s.fontFamily,weight:s.fontWeight}});
 expect(actual.fill).toBe('rgb(14, 63, 169)');expect(actual.color).toBe('rgb(255, 255, 255)');expect(actual.radius).toBeGreaterThanOrEqual(actual.height/2);expect(actual.font).toContain('Inter');expect(actual.weight).toBe('600');
 for(const width of [768,390]){
   await page.setViewportSize({width,height:844});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),'compact topbar '+width).toBeLessThanOrEqual(1);
   await expect(shell.getByRole('button',{name:'POST LOAD',exact:true})).not.toBeVisible();
   await shell.getByRole('button',{name:'Account menu'}).click();
   for(const name of ['Auto-match & Alerts','POST LOAD','BOOK DIRECT'])await expect(page.getByRole('menuitem',{name,exact:true})).toBeVisible();
   await page.keyboard.press('Escape');
 }

 expect(await c.evaluate(e=>getComputedStyle(e).fontFamily)).toContain('Inter');expect(errors).toEqual([]);expect(mutations).toEqual([]);await page.screenshot({path:info.outputPath('authentic-context-and-geometry.png')});
});
