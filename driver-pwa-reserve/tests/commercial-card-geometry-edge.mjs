import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const {chromium}=createRequire('C:/Users/xdriv/.agents/dev-toolkit/package.json')('playwright');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../dist');
const base='/driver/reserve-pwa/';
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(req.method!=='GET'||!url.pathname.startsWith(base)){res.writeHead(404).end();return;}
  const name=decodeURIComponent(url.pathname.slice(base.length)||'index.html');
  const file=resolve(root,name);
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}
  try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(await readFile(file))}
  catch{res.writeHead(404).end()}
});
await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
const origin='http://127.0.0.1:'+server.address().port;
const pickup=new Date(Date.now()+86400000).toISOString();
const id='11111111-1111-4111-8111-111111111111';
const jobs=[{id,status:'posted',pickup_area:'Blackburn',pickup_postcode_area:'BB1',delivery_area:'Oldham',delivery_postcode_area:'OL1',pickup_datetime:pickup,delivery_datetime:pickup,requested_vehicle_label:'LWB Van',requested_vehicle_type:'lwb_van',vehicle_type:'lwb_van',cargo_type:'parcels',service_mode:'direct',payment_terms:'30 days',member:{name:'QA Quote Broker',memberId:'QA01'},distance_miles:42,weight_kg:100,public_quote_notes:'Contact collection office before arrival'}];
const qid='22222222-2222-4222-8222-222222222222';
const sid='33333333-3333-4333-8333-333333333333';
const bid='44444444-4444-4444-8444-444444444444';
const aid='55555555-5555-4555-8555-555555555555';
const did='66666666-6666-4666-8666-666666666666';
const fixture={pickup_location:'Blackburn BB1',delivery_location:'Manchester M1',pickup_datetime:pickup,delivery_datetime:pickup,vehicle_type:'lwb_van',weight_kg:100,payment_terms:'30 days',distance_miles:42,client_name:'QA Quote Broker',created_at:new Date().toISOString()};
let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 for(const width of [390,420]){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const mutations=[];
  await ctx.addInitScript(()=>localStorage.setItem('xdrive-driver-reserve-live-session-v1',JSON.stringify({token:'qa-isolated-token',refreshToken:'qa-refresh',expiresAt:Date.now()+3600000})));
  await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin)return route.abort();
   if(req.method()!=='GET'&&req.method()!=='HEAD'){mutations.push(req.method());return route.abort();}
   if(url.pathname.startsWith('/api/')){
    let body={};
    if(url.pathname.endsWith('/profile'))body={driver:{driver_type:'owner_driver'}};
    else if(url.pathname.endsWith('/marketplace/loads'))body={loads:[...jobs,{...jobs[0],id:qid},{...jobs[0],id:sid}]};
    else if(url.pathname.endsWith('/posted-loads'))body={jobs:[{...fixture,id:'99999999-9999-4999-8999-999999999999',current_status:'posted',status:'posted',customer_reference:'QA-POSTED-001'},{...fixture,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',current_status:'draft',status:'draft'}]};
    else if(url.pathname.endsWith('/mobile/bids'))body={bids:[{id:bid,jobId:qid,amount:70,status:'submitted',createdAt:new Date().toISOString()},{id:'77777777-7777-4777-8777-777777777777',jobId:sid,amount:80,status:'accepted',createdAt:new Date().toISOString()}]};
    else if(url.pathname.endsWith('/mobile/jobs'))body={jobs:url.searchParams.get('scope')==='bookings'?[{...fixture,id:aid,current_status:'on_my_way'}]:[{...fixture,id:did,current_status:'delivered',podArchived:true}]};
    else if(url.pathname.endsWith('/booking-offers'))body={offers:[{id:'offer-qa',job_id:'88888888-8888-4888-8888-888888888888',status:'pending',job:{...fixture,current_status:'posted'},buyer_name:'QA Quote Broker',quoted_amount:80}]};
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
   }
   return route.continue();
  });
  const page=await ctx.newPage();
  await page.goto(origin+base+'index.html');
  await page.locator('.rv-official-nav').waitFor();
  await page.waitForFunction(()=>document.querySelectorAll('.rv-commercial-list-card').length===1);
  const height=async()=>page.locator('.rv-commercial-list-card').evaluateAll(els=>els.map(e=>Math.round(e.getBoundingClientRect().height*100)/100));
  const master=(await height())[0];
  const results={Loads:[master]};
  const measure=async(name)=>{await page.locator('.rv-commercial-list-card').first().waitFor();results[name]=await height();};
  await page.locator('.rv-official-nav').getByRole('button',{name:'Quotes',exact:true}).click();
  await page.getByRole('button',{name:/Sent Quotes/}).click();
  await page.getByText('Quote awarded',{exact:true}).waitFor();
  assert.equal(await page.locator('.rv-official-nav').count(),0);
  await measure('Quotes');
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.locator('.rv-official-nav').getByRole('button',{name:/Bookings/}).click();
  await measure('Received');
  await page.getByRole('button',{name:'Posted',exact:true}).click();
  await page.getByText('Your posted transport',{exact:true}).waitFor();
  assert.equal(await page.locator('.rv-commercial-list-card').count(),1,'Draft never enters Posted Bookings');
  await measure('Posted');
  await page.getByRole('button',{name:'View Booking Details',exact:true}).click();
  await page.getByRole('heading',{name:'Posted Booking Details',exact:true}).waitFor();
  await page.getByText('Customer reference: QA-POSTED-001',{exact:true}).waitFor();
  assert.equal(await page.locator('.rv-official-nav').count(),0);
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByText('Your posted transport',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Allocated',exact:true}).click();
  await measure('Allocated');
  await page.getByRole('button',{name:'Delivered',exact:true}).click();
  await measure('Delivered');
  console.log('CARD_GEOMETRY '+width+' '+JSON.stringify(results));
  for(const [name,heights] of Object.entries(results))for(const h of heights)assert.ok(Math.abs(h-master)<=1,name+' height '+h+' != Loads '+master);
  assert.deepEqual(mutations,[]);
  await ctx.close();
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}