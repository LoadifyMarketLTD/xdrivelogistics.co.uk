import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const {chromium}=createRequire('C:/Users/xdriv/.agents/dev-toolkit/package.json')('playwright');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../dist'),base='/driver/reserve-pwa/';
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
const server=createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(req.method!=='GET'||!pathname.startsWith(base)){res.writeHead(404).end();return;}
  const file=resolve(root,decodeURIComponent(pathname.slice(base.length)||'index.html'));
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}
  try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file))}
  catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port;
const id='22222222-3333-4444-8555-666666666666';
const gpsTrail=[
 {lat:53.748,lng:-2.482,recorded_at:'2026-11-22T10:00:00Z'},
 {lat:53.749,lng:-2.48,recorded_at:'2026-11-22T10:05:00Z'},
 {lat:53.75,lng:-2.478,recorded_at:'2026-11-22T10:10:00Z'}
];
const bookingData={job_id:id,pickup:{lat:53.75,lon:-2.48},delivery:{lat:53.48,lon:-2.24},gps_trail:gpsTrail,gps_history_kind:'sampled_recorded_positions',sample_limit:750,truncated:false};
const baseJob={id,isTest:true,companyName:'QA Booking Broker',pickupLocation:'QA private road, Blackburn, BB1',deliveryLocation:'QA private road, Manchester, M1',
 reference:'XDL-22222222',paymentTerms:'30 days',agreedRateAmount:150,
 stops:[{id:'s1',sequence:1,type:'collection',status:'pending',address:'QA private road, Blackburn, BB1'},
        {id:'s2',sequence:2,type:'delivery',status:'pending',address:'QA intermediate one',company:'First stop company',timeWindowFrom:'2026-12-04T09:00:00Z',timeWindowTo:'2026-12-04T09:30:00Z'}, {id:'s3',sequence:3,type:'delivery',status:'pending',address:'QA intermediate two'}, {id:'s4',sequence:4,type:'delivery',status:'pending',address:'QA private road, Manchester, M1',timeWindowFrom:'2026-12-04T12:00:00Z',timeWindowTo:'2026-12-04T12:30:00Z'}]};
let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 for(const scenario of ['before_collection','after_collection']){
  const loaded=scenario==='after_collection';
  const job={...baseJob,currentStatus:loaded?'loaded':'on_my_way',stops:baseJob.stops.map((s,i)=>({...s,status:loaded&&i===0?'completed':'pending',completedAt:loaded&&i===0?'2026-11-22T10:10:00Z':undefined}))};
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',
    permissions:['geolocation'],geolocation:{latitude:53.748,longitude:-2.482}});
  await context.addInitScript(()=>localStorage.setItem('xdrive-driver-reserve-live-session-v1',JSON.stringify({token:'qa-booking-history',refreshToken:'qa-refresh',expiresAt:Date.now()+3600000})));
  const errors=[],mutations=[],apiCalls=[];
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(request.method()!=='GET'){mutations.push(url.pathname);return route.abort();}
   if(url.origin!==origin)return route.abort();
   if(url.pathname.startsWith('/api/')){
    let payload={};apiCalls.push(url.pathname);
    if(url.pathname.endsWith('/profile'))payload={driver:{driver_type:'owner_driver'}};
    else if(url.pathname.endsWith('/marketplace/loads'))payload={loads:[]};
    else if(url.pathname.endsWith('/mobile/jobs'))payload={jobs:url.searchParams.get('scope')==='bookings'?[job]:[]};
    else if(url.pathname.endsWith('/mobile/jobs/'+id))payload={job};
    else if(url.pathname.endsWith('/booking-offers'))payload={offers:[]};
    else if(url.pathname.endsWith('/mobile/bids'))payload={bids:[]};
    else if(url.pathname.endsWith('/web/booking-route')){
      assert.equal(request.headers().authorization,'Bearer qa-booking-history','GPS trail requires driver authorization');
      assert.equal(url.searchParams.get('jobId'),id,'GPS trail is constrained to selected booking');
      payload=bookingData;
    }else if(url.pathname.endsWith('/web/public-route')){
      assert.equal(request.headers().authorization,'Bearer qa-booking-history');
      const a=[Number(url.searchParams.get('aLng')),Number(url.searchParams.get('aLat'))];
      const b=[Number(url.searchParams.get('bLng')),Number(url.searchParams.get('bLat'))];
      payload={geometry:{type:'LineString',coordinates:[a,b]},distanceMiles:12.4,durationMinutes:25};
    }
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload)});
   }
   return route.continue();
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+base+'index.html');
  await page.getByRole('button',{name:'Bookings',exact:true}).click();
  await page.getByRole('button',{name:'Allocated',exact:true}).click();
  const card=page.locator('article').filter({hasText:'QA Booking Broker'}).first();
  await card.waitFor({timeout:18000});
  await card.getByRole('button',{name:'View Booking Details'}).click();
  const first=page.locator('section.rv-card').filter({has:page.getByRole('heading',{name:'Additional Stop 1 - Delivery Details',exact:true})});
  const second=page.locator('section.rv-card').filter({has:page.getByRole('heading',{name:'Additional Stop 2 - Delivery Details',exact:true})});
  const final=page.locator('section.rv-card').filter({has:page.getByRole('heading',{name:'Final Delivery Details',exact:true})});
  await first.waitFor();
  assert.match(await first.innerText(),/09:00 - 09:30 GMT \| 4 Dec/);
  assert.match(await second.innerText(),/Not supplied/);
  assert.doesNotMatch(await second.innerText(),/12:00/);
  assert.match(await final.innerText(),/12:00 - 12:30 GMT \| 4 Dec/);
  assert.deepEqual(mutations,[]);
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'D:/XDrive-CX-Fleet-Details-20261204-0003/PWA-stop-details-'+scenario+'.png',fullPage:true});
  console.log('STOP_WINDOWS_PASS '+scenario+' independent timings; missing stays missing; no writes');
  await context.close();
 }
}finally{await browser?.close();await new Promise(resolveClose=>server.close(resolveClose));}
