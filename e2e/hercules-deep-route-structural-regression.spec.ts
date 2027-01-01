import { expect, test, type Page } from '@playwright/test';
import { COMPANY, USER, mockWorkspace } from './helpers/workspaceRecoveryFixtures';
const origin='http://127.0.0.1:3197',provider='https://placeholder.supabase.co';
const id='55555555-5555-4555-8555-555555555555',driverId='44444444-4444-4444-8444-444444444444';
const stops=[
 {id:'stop1',sequence:1,type:'collection',status:'completed',address:'Synthetic long collection address, Blackburn BB1 1AA',company:'Fixture Depot Collection',contactPerson:'Fixture contact one',telephone:'01234567890',timeWindowFrom:'2027-01-01T09:00:00Z'},
 {id:'stop2',sequence:2,type:'delivery',status:'arrived',address:'Synthetic long first delivery address, Doncaster DN4 0HJ',company:'Fixture Depot One',contactPerson:'Fixture contact two',notes:'Synthetic first delivery instructions',timeWindowFrom:'2027-01-01T11:00:00Z'},
 {id:'stop3',sequence:3,type:'delivery',status:'pending',address:'Synthetic second delivery address, Blackburn BB1 6DZ',company:'Fixture Depot Two',contactPerson:'Fixture contact three',notes:'Synthetic second delivery instructions',timeWindowFrom:'2027-01-01T13:00:00Z'},
 {id:'stop4',sequence:4,type:'delivery',status:'pending',address:'Synthetic final delivery address, Leeds LS1 1AA',company:'Fixture Depot Final',contactPerson:'Fixture contact four',timeWindowFrom:'2027-01-01T15:00:00Z'}
];
const job={id,company_id:COMPANY,created_by:USER,assigned_driver_id:driverId,awarded_carrier_company_id:COMPANY,status:'loaded',current_status:'loaded',pickup_location:stops[0].address,pickup_postcode:'BB1 1AA',delivery_location:stops[3].address,delivery_postcode:'LS1 1AA',pickup_datetime:'2027-01-01T09:00:00Z',delivery_datetime:'2027-01-01T15:00:00Z',vehicle_type:'luton',cargo_type:'packages',currency:'GBP',pickup_photos:[],delivery_photos:[],pod_photos:[],created_at:'2027-01-01T08:00:00Z',updated_at:'2027-01-01T10:00:00Z',pod_required:true,pod_generated:false};
const loads=[
 {id,company_id:COMPANY,status:'posted',pickup_area:'Blackburn',pickup_postcode_area:'BB1',pickup_datetime:'2027-01-02T09:00:00Z',delivery_area:'Leeds',delivery_postcode_area:'LS1',delivery_datetime:'2027-01-02T13:00:00Z',pickup_country_code:'GB',delivery_country_code:'GB',vehicle_type:'luton',requested_vehicle_label:'Luton',cargo_type:'packages',weight_kg:100,budget_amount:125,currency:'GBP',exchange_posted_at:'2027-01-01T12:00:00Z',handling_requirements:[],member:{companyId:COMPANY,name:'Fixture Member',memberId:null,phone:null,memberType:'carrier',memberSince:null,postedBy:'Fixture Operator'},myBid:null},
 {id:'66666666-6666-4666-8666-666666666666',company_id:COMPANY,status:'posted',pickup_area:'Synthetic unavailable area',pickup_postcode_area:'ZZ9',pickup_datetime:'2027-01-02T10:00:00Z',delivery_area:'Leeds',delivery_postcode_area:'LS1',delivery_datetime:'2027-01-02T14:00:00Z',pickup_country_code:'GB',delivery_country_code:'GB',vehicle_type:'luton',requested_vehicle_label:'Luton',cargo_type:'packages',weight_kg:80,budget_amount:null,currency:'GBP',exchange_posted_at:'2027-01-01T12:30:00Z',handling_requirements:[],member:{companyId:COMPANY,name:'Fixture Member 2',memberId:null,phone:null,memberType:'carrier',memberSince:null,postedBy:'Fixture Operator'},myBid:null}
];
async function isolate(page:Page,baseURL:string|undefined){
 if(baseURL!==origin||process.env.E2E_VISUAL_FIXTURE!=='true'||process.env.NEXT_PUBLIC_SUPABASE_URL!==provider)throw Error('Local fixture only');
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await mockWorkspace(page,'owner',false,false,{profiles:[{user_id:USER,role:'owner_driver',full_name:'Fixture Owner',status:'active',company_id:COMPANY,is_driver:true}],companies:[{id:COMPANY,name:'Fixture company',company_type:'carrier',status:'active'}],drivers:[{id:driverId,user_id:USER,company_id:COMPANY,driver_type:'owner_driver',app_access:true,can_commercial_bid:true,status:'active',must_change_password:false}],jobs:[job]});
 const writes:string[]=[];
 // A final interception layer denies all workspace mutations, even if a
 // fixture accidentally fetches a real action. Synthetic auth RPC is allowed.
 await page.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(!['GET','HEAD','OPTIONS'].includes(req.method())&&!u.pathname.endsWith('/rpc/active_company_membership_role')){writes.push(req.method()+':'+u.pathname);return r.abort();}return r.fallback();});
 await page.route('**/api/driver/jobs/'+id+'/sheet',r=>r.fulfill({json:{sheet:null}}));
 await page.route('**/api/driver/web/jobs/'+id,r=>r.fulfill({json:{job:{stops},multiDropPartial:false,stopFinalization:{kind:'multi_stop',ready:true,remainingStops:3}}}));
 await page.route('**/api/driver/web/jobs/'+id+'/evidence',r=>r.fulfill({json:{paths:[]}}));
 await page.route('**/api/workspace/jobs/'+id+'/replay',r=>r.fulfill({json:{replay:{jobId:id,status:'loaded',route:{pickup:'Fixture Blackburn',delivery:'Fixture Leeds'},summary:{sampleCount:0,trackedMiles:null,averageSpeedMph:null,maxSpeedMph:null,startedAt:null,endedAt:null},points:[],timeline:[],privacy:'Local fixture only'}}}));
 await page.route('**/api/driver/marketplace/loads',r=>r.fulfill({json:{loads}}));
 const queries:Record<string,number>={};
 await page.route('**/api/location/postcode-area?**',r=>{const q=new URL(r.request().url()).searchParams.get('q')??'';queries[q]=(queries[q]??0)+1;return q==='BB1'?r.fulfill({json:{latitude:53.74,longitude:-2.48}}):q==='LS1'?r.fulfill({json:{latitude:53.8,longitude:-1.55}}):r.fulfill({status:404,json:{error:'Synthetic unresolved outcode'}});});
 return {writes,queries};
}
test.use({serviceWorkers:'block'});
test('actual owner web Job Details has independent structured stop fields in Overview and Route',async({page,baseURL},info)=>{
 test.setTimeout(120000);
 const {writes}=await isolate(page,baseURL);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1440,height:900});
 const response=await page.goto('/visual-fixture/workspace-recovery/owner?screen=original-job-detail',{waitUntil:'domcontentloaded'});expect(response?.status()).toBe(200);
 const detail=page.locator('[data-hercules-owner-driver-job]');await expect(detail).toBeVisible({timeout:60000});
 await expect(detail.getByRole('heading',{name:'Collection & delivery',exact:true})).toBeVisible();
 const facts=detail.locator('[data-hercules-booking-stops]:visible [data-hercules-booking-stop]');
 await expect(facts).toHaveCount(4);
 for(const width of [1920,1440,768,390,320]){
  await page.setViewportSize({width,height:900});
  const metrics=await facts.evaluateAll(cards=>cards.map(c=>({padding:parseFloat(getComputedStyle(c).paddingLeft),width:c.getBoundingClientRect().width,labels:[...c.querySelectorAll('dt')].map(dt=>{const dd=dt.nextElementSibling!,a=dt.getBoundingClientRect(),b=dd.getBoundingClientRect();return {label:dt.textContent,separate:a.right<=b.left+1||a.bottom<=b.top+1,labelTag:dt.tagName,valueTag:dd.tagName};})})));
  expect(metrics.every(c=>c.padding>=10&&c.width>80&&c.labels.every(f=>f.separate&&f.labelTag==='DT'&&f.valueTag==='DD'))).toBe(true);
  const summary=detail.getByText('Agreed rate',{exact:true}).first();expect(await summary.evaluate(e=>getComputedStyle(e.parentElement!).flexDirection)).toBe('column');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:info.outputPath('owner-details-'+width+'.png'),fullPage:false});
 }
 await detail.getByRole('tab',{name:'Route & tracking',exact:true}).click();
 await expect(detail.getByRole('heading',{name:'Route and navigation',exact:true})).toBeVisible();
 await expect(facts).toHaveCount(4);
 await expect(detail.locator('[data-job-panel=route]:visible [data-hercules-booking-stops]').getByText('Synthetic first delivery instructions',{exact:true})).toBeVisible();
 await page.screenshot({path:info.outputPath('owner-route-320.png'),fullPage:false});
 expect(writes).toEqual([]);expect(errors).toEqual([]);
});
for(const screen of ['original-marketplace','original-advanced-radar'])test('real radar component '+screen+' retains map dimensions and prevents geocode retries',async({page,baseURL},info)=>{
 test.setTimeout(120000);
 const {writes,queries}=await isolate(page,baseURL);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1440,height:900});
 const response=await page.goto('/visual-fixture/workspace-recovery/owner?screen='+screen,{waitUntil:'domcontentloaded'});expect(response?.status()).toBe(200);
 if(screen==='original-marketplace'){
  await expect(page.getByRole('heading',{name:'Find Loads',exact:true})).toBeVisible();
  await expect(page.getByText(/Blackburn/).first()).toBeVisible();
  await page.getByRole('button',{name:'Interactive Freight Radar Map',exact:true}).click();
 }
 const map=page.locator('[data-hercules-freight-radar-map]');
 await expect(map).toBeVisible({timeout:60000});
 await expect(page.getByText(/1 public area\(s\) could not be resolved/)).toBeVisible();
 await expect(map.locator('.leaflet-overlay-pane svg .leaflet-interactive').first()).toBeVisible();
 const settled={...queries};
 await page.waitForTimeout(750);
 expect(queries).toEqual(settled);
 expect(Object.keys(queries).sort()).toEqual(['BB1','LS1','ZZ9']);
 expect(Object.values(queries).every(n=>n>=1&&n<=2)).toBe(true);
 for(const width of [1440,390,320]){
  await page.setViewportSize({width,height:900});
  const bounds=await map.boundingBox();expect(bounds?.height).toBeGreaterThanOrEqual(340);
  expect(bounds?.width).toBeGreaterThan(100);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:info.outputPath(screen+'-'+width+'.png')});
 }
 expect(writes).toEqual([]);expect(errors).toEqual([]);
});
