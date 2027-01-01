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