import { expect, test, type Page } from '@playwright/test';
import { COMPANY, USER, mockWorkspace } from './helpers/workspaceRecoveryFixtures';
import fs from 'node:fs';
const origin='http://127.0.0.1:3197';
const id='55555555-5555-4555-8555-555555555555';
const now='2027-01-01T12:00:00Z';
const indicator=(label:string,count:number|null,severity:string,note?:string)=>({label,count,severity,note});
const command={environment:'DEVELOPMENT',refreshedAt:now,attentionIndicators:{p0p1Incidents:indicator('P0/P1 incidents',2,'warning'),jobsAtRisk:indicator('Jobs at risk',3,'warning'),blockedAccounts:indicator('Blocked accounts',1,'caution'),financialExposure:indicator('Overdue invoices',4,'warning'),degradedServices:indicator('Degraded services',0,'ok')},actionQueue:{derived:true,total:1,p0:0,p1:1,p2:0,items:[{id:'synthetic-action',type:'job_at_risk',severity:'P1',title:'Synthetic job at risk',description:'Synthetic operational follow up',entityType:'job',entityId:id,entityName:'Fixture Blackburn to Leeds',detectedAt:now,ageMinutes:15,href:'/super-admin/operations/jobs'}]}};
const stats={refreshedAt:now,companiesTotal:12,companiesActive:8,companiesSuspended:1,companiesPending:3,driversTotal:25,jobsTotal:40,jobsOpen:7,jobsDelivered:33,invoicesTotal:18,invoicesUnpaid:5,invoicesAwaitingSettlement:5,compliancePending:2};
const job={id,short_id:'FIXTURE-001',client:'Fixture client',status:'in_transit',pickup:'Blackburn',delivery:'Leeds',eta:null,map:{pickup_lat:53.74,pickup_lng:-2.48,delivery_lat:53.8,delivery_lng:-1.55}};
const ops={capabilities:{fleetOperationalReadiness:true},refreshedAt:now,definitions:{activeJobs:'Verified fixture',driversOnline:'Verified fixture',fleetHealth:'Verified fixture',lateDeliveries:'Verified fixture',revenue:'Verified fixture'},kpis:{activeJobs:7,driversOnline:5,fleetHealth:83,lateDeliveries:1,revenueToday:125,urgentRequests:2,currency:'GBP',mixedCurrency:false},map:{drivers:[{id:'44444444-4444-4444-8444-444444444444',name:'Fixture Driver',status:'online',vehicle:{registration:'TEST 01',label:'Luton'},location:{lat:53.74,lng:-2.48,heading:20,speed_mph:14,recorded_at:now,source:'availability_presence'}}],jobs:[job],routes:[job],driverLocationSources:['availability_presence'],trafficEtaSource:'none',providerCallsTriggered:false}};
async function isolate(page:Page,baseURL:string|undefined,partial=false){
 if(baseURL!==origin||process.env.E2E_VISUAL_FIXTURE!=='true'||process.env.NEXT_PUBLIC_SUPABASE_URL!=='https://placeholder.supabase.co')throw new Error('Loopback fixture only.');
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await mockWorkspace(page,'carrier',false,false,{profiles:[{user_id:USER,full_name:'Fixture owner',role:'owner',status:'active',is_driver:false,company_id:COMPANY,xd_id:'XD-TEST-OWNER'}]});
 const writes:string[]=[];const calls:Record<string,number>={};
 await page.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(!['GET','HEAD','OPTIONS'].includes(q.method())&&!u.pathname.endsWith('/rpc/active_company_membership_role')){writes.push(q.method()+':'+u.pathname);return r.abort();}return r.fallback();});
 for(const [route,data] of Object.entries({'command-centre':command,'stats':stats,'operations-cockpit':ops})){
  await page.route('**/api/super-admin/'+route,r=>{calls[route]=(calls[route]??0)+1;if(partial&&route!=='command-centre')return r.fulfill({status:503,json:{error:'Synthetic source unavailable'}});if(partial)return r.fulfill({json:{...command,partialData:true,unavailableSources:['synthetic'],attentionIndicators:{...command.attentionIndicators,jobsAtRisk:indicator('Jobs at risk',null,'unknown')},actionQueue:{...command.actionQueue,partial:true,total:null,items:[]}}});return r.fulfill({json:data});});
 }
 return {writes,calls};
}
test.use({serviceWorkers:'block'});
test('actual platform owner command centre uses original split geometry and real data actions',async({page,baseURL},info)=>{
 test.setTimeout(120000); const {writes,calls}=await isolate(page,baseURL);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1440,height:950});await page.goto('/visual-fixture/extended-workspace/super-admin?screen=dashboard',{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('heading',{name:'Operations Command Centre',exact:true})).toBeVisible({timeout:60000});
 const metrics=page.locator('[data-contract-surface="command-centre-kpis"]');
 await expect(metrics.getByTestId('kpi-ready')).toHaveCount(8);
 await expect(page.getByText('Synthetic job at risk',{exact:true})).toBeVisible();
 const map=page.getByRole('region',{name:'Live operational map UK and Ireland'});
 await expect(map).toBeVisible();await expect(map.locator('.leaflet-marker-icon').first()).toBeVisible();
 const risk=page.locator('[data-hercules-command-centre-grid="live-and-risk"]'),q=page.locator('[data-hercules-command-centre-grid="queue-and-snapshot"]');
 await expect(risk.getByRole('heading',{name:'Critical attention'})).toBeVisible();await expect(risk.getByText('P0/P1 incidents',{exact:true})).toBeVisible();
 const records=[];
 for(const width of [1920,1440,1024,768,390,360,320]){
  await page.setViewportSize({width,height:950});await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const m=await map.boundingBox(), g=await risk.evaluate(el=>{const a=el.children[0].getBoundingClientRect(),b=el.children[1].getBoundingClientRect();return {left:{x:a.x,y:a.y,w:a.width,h:a.height,bottom:a.bottom},right:{x:b.x,y:b.y,w:b.width,h:b.height}}});
  const qs=await q.evaluate(el=>{const a=el.children[0].getBoundingClientRect(),b=el.children[1].getBoundingClientRect();return {left:{x:a.x,y:a.y,w:a.width,h:a.height,bottom:a.bottom},right:{x:b.x,y:b.y,w:b.width,h:b.height}}});
  expect(m?.height).toBe(380);expect(m?.width).toBeGreaterThan(100);
  if(width>=1280){expect(g.right.x).toBeGreaterThan(g.left.x+g.left.w-1);expect(Math.abs(g.right.y-g.left.y)).toBeLessThanOrEqual(1);expect(qs.right.x).toBeGreaterThan(qs.left.x+qs.left.w-1);}
  else {expect(g.right.y).toBeGreaterThanOrEqual(g.left.bottom);expect(qs.right.y).toBeGreaterThanOrEqual(qs.left.bottom);}
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  records.push({width,map:m,liveAndRisk:g,queueAndSnapshot:qs});
  if(width===1440||width===390)await page.screenshot({path:info.outputPath('platform-command-'+width+'.png'),fullPage:true});
 }
 const before={...calls};await page.getByRole('button',{name:'Refresh',exact:true}).click();await expect(metrics.getByTestId('kpi-ready')).toHaveCount(8);expect(Object.keys(calls).sort()).toEqual(['command-centre','operations-cockpit','stats']);for(const k of Object.keys(before))expect(calls[k]).toBeGreaterThan(before[k]);
 expect(writes).toEqual([]);expect(errors).toEqual([]);fs.writeFileSync(info.outputPath('command-centre-computed-geometry.json'),JSON.stringify({records,calls,writes,errors},null,2));
});
test('actual command centre keeps partial and unavailable sources explicit',async({page,baseURL})=>{
 test.setTimeout(120000);const {writes}=await isolate(page,baseURL,true);
 await page.goto('/visual-fixture/extended-workspace/super-admin?screen=dashboard',{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('heading',{name:'Operations Command Centre',exact:true})).toBeVisible({timeout:60000});
 await expect(page.getByText(/missing sources are never interpreted as zero or healthy/)).toBeVisible();
 await expect(page.getByText(/A platform-wide zero has not been established/)).toBeVisible();
 await expect(page.getByText('Live map unavailable',{exact:true})).toBeVisible();
 await expect(page.locator('[data-contract-surface="command-centre-kpis"]').getByTestId('kpi-unavailable')).toHaveCount(7);
 await expect(page.getByRole('region',{name:'Live operational map UK and Ireland'})).toHaveCount(0);
 expect(writes).toEqual([]);
});
