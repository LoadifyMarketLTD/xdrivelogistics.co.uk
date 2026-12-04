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
const cid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; const ownId='99999999-9999-4999-8999-999999999999'; const incomingId='cccccccc-cccc-4ccc-8ccc-cccccccccccc'; const archivedId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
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
   if(url.origin==='https://jqxlauexhkonixtjvljw.supabase.co'&&url.pathname==='/rest/v1/job_bids'&&req.method()==='GET'){
    const data=url.searchParams.has('job_id')?[{id:incomingId,job_id:ownId,amount:75,status:'submitted',viewed_at:pickup,created_at:pickup},{id:archivedId,job_id:ownId,amount:65,status:'rejected',poster_archived_at:pickup,created_at:pickup}]:[];
    return route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify(data)});
   }
   if(url.origin==='https://jqxlauexhkonixtjvljw.supabase.co'&&req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':'authorization,apikey'}});
   if(url.origin!==origin)return route.abort();
   if(req.method()!=='GET'&&req.method()!=='HEAD'){mutations.push(req.method());return route.abort();}
   if(url.pathname.startsWith('/api/')){
    let body={};
    if(url.pathname.endsWith('/profile'))body={driver:{driver_type:'owner_driver'}};
    else if(url.pathname.endsWith('/marketplace/loads'))body={loads:[...jobs,{...jobs[0],id:qid},{...jobs[0],id:sid}]};
    else if(url.pathname.endsWith('/web/resources'))body={resources:{profile:{company_id:cid}}};
    else if(url.pathname.endsWith('/mobile/config'))body={supabaseUrl:'https://jqxlauexhkonixtjvljw.supabase.co',supabaseAnonKey:'qa-anon-key'};
    else if(url.pathname.endsWith('/workspace/bids/identities'))body={identities:[{bidId:incomingId,displayName:'QA Carrier'},{bidId:archivedId,displayName:'QA Archived Carrier'}]};
    else if(url.pathname.endsWith('/posted-loads'))body={jobs:[{...fixture,id:ownId,company_id:cid,current_status:'posted',status:'posted',customer_reference:'QA-POSTED-001'},{...fixture,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',current_status:'draft',status:'draft'}]};
    else if(url.pathname.endsWith('/mobile/bids'))body={bids:[{id:bid,jobId:qid,amount:70,status:'submitted',createdAt:new Date().toISOString()},{id:'77777777-7777-4777-8777-777777777777',jobId:sid,amount:80,status:'accepted',createdAt:new Date().toISOString()}]};
    else if(url.pathname.endsWith('/jobs/'+did+'/pod'))body={jobId:did,pod:{canonicalStateLabel:'POD complete',receiverName:'QA recipient',deliveryNotes:'Identical note',comments:'Identical note',driverNotes:'Distinct note',documentUris:['https://example.invalid/secret']}};
    else if(url.pathname.endsWith('/jobs/'+did+'/documents'))body={documents:[{id:'fixture-doc',name:'QA proof.pdf',type:'POD',url:'https://jqxlauexhkonixtjvljw.supabase.co/storage/v1/object/sign/job-documents/fixture.pdf?token=fixture'},{id:'fixture-invalid',name:'QA unsafe link.pdf',type:'Document',url:'https://example.invalid/secret'},{id:'fixture-unsigned',name:'QA unsigned.pdf',type:'Document',url:'https://jqxlauexhkonixtjvljw.supabase.co/storage/v1/object/sign/job-documents/fixture.pdf'},{id:'fixture-empty-token',name:'QA empty token.pdf',type:'Document',url:'https://jqxlauexhkonixtjvljw.supabase.co/storage/v1/object/sign/job-documents/fixture.pdf?token='}]};
    else if(url.pathname.endsWith('/mobile/jobs'))body={jobs:url.searchParams.get('scope')==='bookings'?[{...fixture,id:aid,current_status:'on_my_way'}]:[{...fixture,id:did,current_status:'delivered',podArchived:true}]};
    else if(url.pathname.endsWith('/booking-offers'))body={offers:[{id:'offer-qa',job_id:'88888888-8888-4888-8888-888888888888',status:'pending',job:{...fixture,current_status:'posted'},buyer_name:'QA Quote Broker',quoted_amount:80}]};
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
   }
   return route.continue();
  });
  const page=await ctx.newPage();page.on('pageerror',e=>console.log('POD_PAGEERROR',e.message));
  await page.goto(origin+base+'index.html');
  await page.locator('.rv-official-nav').waitFor();
  await page.waitForFunction(()=>document.querySelectorAll('.rv-commercial-list-card').length===1);
  const height=async()=>page.locator('.rv-commercial-list-card').evaluateAll(els=>els.map(e=>Math.round(e.getBoundingClientRect().height*100)/100));
  const master=(await height())[0];
  assert.ok(master<=320,'Compact Loads baseline height'); await page.screenshot({path:'D:/XDrive-Loads-Parity-20261203-2245/PWA-Loads-'+width+'.png'}); const results={Loads:[master]}; const actionHeight=await page.locator('.rv-commercial-list-card .rv-actions button').first().evaluate(e=>e.getBoundingClientRect().height); assert.equal(actionHeight,44); assert.equal(await page.locator(".xd-loads-master-card .rv-actions button").count(),1);
  const loadGeometry=await page.locator('.xd-loads-master-card').evaluate(e=>({gap:e.querySelector('.rv-actions').getBoundingClientRect().top-e.querySelector('.rv-chips').getBoundingClientRect().bottom,overflow:e.scrollWidth>e.clientWidth}));
  assert.ok(loadGeometry.gap<=18,'Marketplace actions must follow content without artificial blank space');assert.equal(loadGeometry.overflow,false);
  const measure=async(name)=>{await page.locator('.rv-commercial-list-card').first().waitFor();results[name]=await height(); for(const h of await page.locator('.rv-commercial-list-card .rv-actions button,.rv-commercial-list-card > button.rv-wide').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().height)))assert.equal(h,['Received','Posted','Allocated','Delivered'].includes(name)?48:44,name+' action height');};
  await page.locator('.rv-official-nav').getByRole('button',{name:'Quotes',exact:true}).click();
  await page.locator('.rv-quote-hub').waitFor();
  assert.equal(await page.locator('.rv-quote-hub-card').count(),3);
  assert.equal(await page.locator('.rv-commercial-list-card').count(),0);
  assert.equal(await page.locator('.rv-official-nav').count(),1);
  const dimensions=await page.locator('.rv-quote-hub-card').evaluateAll(els=>els.map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height})));
  assert.ok(dimensions.every(x=>Math.abs(x.w-x.h)<1&&Math.abs(x.h-dimensions[0].h)<1));
  await page.getByRole('button',{name:'Sent',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Received',exact:true}).count(),0);
  await page.getByText('Quote awarded',{exact:true}).waitFor();
  assert.equal(await page.locator('.rv-official-nav').count(),0);
  await measure('Quotes');
  const terminal=await page.locator('.rv-terminal-quote-card').evaluateAll(els=>els.map(e=>({height:e.getBoundingClientRect().height,gap:e.querySelector('.rv-quote-won,.rv-quote-outcome').getBoundingClientRect().top-e.querySelector('.rv-route').getBoundingClientRect().bottom})));
  assert.ok(terminal.length>0&&terminal.every(e=>e.height<342&&e.gap<=20),'Terminal quote compact, no artificial gap');
  results.Quotes=await page.locator('.rv-commercial-list-card:not(.rv-terminal-quote-card)').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().height));
  await page.screenshot({path:'D:/XDrive-Loads-Parity-20261203-2245/Sent-'+width+'.png'});
  await page.locator('.rv-commercial-list-card').first().click();
  await page.getByRole('heading',{name:'Quote Details',exact:true}).waitFor();
  assert.equal(await page.locator('.rv-official-nav').count(),0);
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'Received',exact:true}).click();
  await page.getByText('Unread Quotes: 0 of 1',{exact:true}).waitFor();
  await measure('ReceivedQuotes');
  assert.equal(await page.locator('.rv-official-nav').count(),0);
  await page.getByRole('button',{name:'View Quotes',exact:true}).click();
  await page.getByRole('heading',{name:'Received Quotes',exact:true}).waitFor();
  await measure('ReceivedBid');
  assert.equal(await page.locator('.rv-official-nav').count(),0);
  await page.getByRole('button',{name:'Quote Details',exact:true}).click();
  await page.getByRole('button',{name:'Award',exact:true}).waitFor();
  assert.equal(await page.locator('.rv-official-nav').count(),0);
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'Archived',exact:true}).click();
  await page.getByText('QA Archived Carrier',{exact:true}).waitFor();
  await measure('ArchivedQuotes');
  await page.getByRole('button',{name:'Quote Details',exact:true}).click();
  await page.getByRole('button',{name:'Restore',exact:true}).waitFor();
  assert.equal(await page.locator('.rv-official-nav').count(),0);
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.locator('.rv-official-nav').getByRole('button',{name:/Bookings/}).click();
  await measure('Received');
  await page.getByRole('button',{name:'Posted',exact:true}).click();
  await page.getByText('Your posted transport',{exact:true}).waitFor();
  assert.equal(await page.locator('.rv-commercial-list-card').count(),1,'Draft never enters Posted Bookings');
  await measure('Posted');
  await page.getByRole('button',{name:'View Booking Details',exact:true}).click();
  await page.getByRole('heading',{name:'Your Ref: XDL-'+ownId.slice(0,8).toUpperCase(),exact:true}).waitFor();
  await page.getByText('Customer reference: QA-POSTED-001',{exact:true}).waitFor();
  assert.equal(await page.locator('.rv-official-nav').count(),0);
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByText('Your posted transport',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Allocated',exact:true}).click();
  await measure('Allocated');
  await page.getByRole('button',{name:'Delivered',exact:true}).click();
  await measure('Delivered');
  await page.getByRole('button',{name:'View Booking Details',exact:true}).first().click();
  await page.getByRole('heading',{name:'Your Ref: XDL-66666666'}).waitFor();
  await page.getByRole('heading',{name:'Pickup Details',exact:true}).waitFor();
  await page.getByRole('heading',{name:'Final Delivery Details',exact:true}).waitFor();
  await page.getByRole('button',{name:'Booking Status History',exact:true}).click();
  await page.getByRole('heading',{name:'Your Ref: XDL-66666666'}).waitFor();
  assert.equal(await page.getByRole('heading',{name:'Pickup Details',exact:true}).count(),0);
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('heading',{name:'Pickup Details',exact:true}).waitFor();
  const docs=page.getByRole('region',{name:'Attachments'});
  await docs.getByRole('link',{name:'QA proof.pdf'}).waitFor();
  assert.equal(await docs.getByRole('link',{name:'QA unsafe link.pdf'}).count(),0);
  await docs.getByText('QA unsafe link.pdf (file unavailable)',{exact:true}).waitFor();
   for(const name of ['QA unsigned.pdf','QA empty token.pdf']){
     assert.equal(await docs.getByRole('link',{name,exact:true}).count(),0);
     await docs.getByText(name+' (file unavailable)',{exact:true}).waitFor();
   }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'View POD & Status',exact:true}).first().click();
  await page.getByRole('button',{name:'View POD evidence',exact:true}).click();
  await page.getByRole('heading',{name:'Proof of Delivery',exact:true}).waitFor({timeout:5000}).catch(async e=>{console.log('POD_DEBUG',await page.locator('body').innerText());throw e});
  await page.getByText('QA recipient',{exact:false}).waitFor();
  assert.equal(await page.getByText('Identical note',{exact:false}).count(),1);
  await page.getByText('Distinct note',{exact:false}).waitFor();
  assert.equal(await page.locator('a[href*="example.invalid"]').count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'D:/XDrive-Loads-Parity-20261203-2245/POD-'+width+'.png',fullPage:true});
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'View POD evidence',exact:true}).waitFor();
  console.log('CARD_GEOMETRY '+width+' '+JSON.stringify(results));
  for(const [name,heights] of Object.entries(results))if(!['Loads','Received','Posted','Allocated','Delivered'].includes(name))for(const h of heights)assert.ok(h>=342,name+' height '+h+' below unchanged commercial minimum');
  assert.deepEqual(mutations,[]);
  await ctx.close();
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}