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
 for(const [width,scale] of [[320,1],[320,2],[390,2]]){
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
  await page.locator('.rv-official-nav').waitFor();await page.addStyleTag({content:'html{font-size:'+16*scale+'px!important}'});
  await page.waitForFunction(()=>document.querySelectorAll('.rv-commercial-list-card').length===1);
  const height=async()=>page.locator('.rv-commercial-list-card').evaluateAll(els=>els.map(e=>Math.round(e.getBoundingClientRect().height*100)/100));
  const master=(await height())[0];
  console.log('CARD_HEIGHT',width,master); await page.screenshot({path:'D:/XDrive-Design-System-20261204-1000/phase8/loads-'+width+'-'+scale+'.png'}); const results={Loads:[master]}; const actionHeight=await page.locator('.rv-commercial-list-card .rv-actions button').first().evaluate(e=>e.getBoundingClientRect().height); assert.equal(actionHeight,44*scale); assert.ok(await page.locator(".xd-loads-master-card .rv-actions button").first().evaluate(e=>parseFloat(getComputedStyle(e).borderTopLeftRadius)>=e.getBoundingClientRect().height/2)); assert.ok(await page.locator(".xd-load-register button").first().evaluate(e=>parseFloat(getComputedStyle(e).borderTopLeftRadius)>=e.getBoundingClientRect().height/2)); console.log("PILL_HEIGHT_PASS",width,actionHeight); assert.equal(await page.locator(".xd-loads-master-card .rv-actions button").count(),1);
    const loaded=await page.evaluate(async()=>{for(const w of [400,500,600,700])await document.fonts.load(w+' 16px Inter','XDrive £ ȘȚ');await document.fonts.ready;return [...document.fonts].filter(f=>f.family==='Inter'&&f.status==='loaded').map(f=>f.weight)});
  assert.ok([400,500,600,700].every(w=>loaded.includes(String(w))),JSON.stringify(loaded));
  const typ=await page.locator('.xd-loads-master-card .rv-actions button').first().evaluate(e=>{const c=getComputedStyle(e);return {family:c.fontFamily,size:c.fontSize,weight:c.fontWeight,lineHeight:c.lineHeight,height:e.getBoundingClientRect().height}});
  assert.ok(typ.family.includes('Inter'),JSON.stringify(typ));assert.equal(typ.size,16*scale+'px');assert.equal(typ.weight,'600');assert.equal(typ.height,44*scale);console.log('TYPOGRAPHY_PASS',width,JSON.stringify(typ),loaded);
  const noOverflow=async(name)=>{const m=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(m.scroll<=m.width+1,name+JSON.stringify(m));};await noOverflow("Loads");const colours=async l=>l.evaluate(e=>{const c=getComputedStyle(e);return [c.backgroundColor,c.color]});
  assert.deepEqual(await colours(page.getByRole('button',{name:'Quote Now',exact:true}).first()),['rgb(245, 163, 0)','rgb(10, 35, 79)']);
  assert.equal(await page.getByRole('button',{name:/Post Load/}).count(),0);
  const navHeight=await page.locator('.rv-official-nav').evaluate(e=>e.getBoundingClientRect().height);
  assert.ok(navHeight>=56&&navHeight<=64,'Navigation height '+navHeight);
  assert.equal(await page.locator('html').getAttribute('data-xd-native-safe-area'),null);
  await page.evaluate(()=>document.documentElement.style.setProperty('--xd-platform-bottom-inset','48px'));
  const standaloneHeight=await page.locator('.rv-official-nav').evaluate(e=>e.getBoundingClientRect().height);
  assert.ok(Math.abs(standaloneHeight-navHeight-48)<1,'Standalone inset '+standaloneHeight);
  await page.evaluate(()=>document.documentElement.dataset.xdNativeSafeArea='true');
  const nativeHeight=await page.locator('.rv-official-nav').evaluate(e=>e.getBoundingClientRect().height);
  assert.ok(Math.abs(nativeHeight-navHeight)<1,'Native inset '+nativeHeight);
  await page.evaluate(()=>{delete document.documentElement.dataset.xdNativeSafeArea;document.documentElement.style.removeProperty('--xd-platform-bottom-inset');});
  console.log('SAFE_AREA_PASS',width,scale,navHeight,standaloneHeight,nativeHeight);
  await page.locator('.rv-official-nav').getByRole('button',{name:'More',exact:true}).click();
  await page.getByRole('button',{name:'Post Load',exact:true}).click();
  await page.locator('.xd-post-load').waitFor();
  const post=page.locator('.xd-post-load');
  const publish=post.getByRole('button',{name:'Publish Load',exact:true});
  const draft=post.getByRole('button',{name:'Save Draft',exact:true});
  assert.deepEqual(await colours(publish),['rgb(14, 63, 169)','rgb(255, 255, 255)']);
  assert.deepEqual(await colours(draft),['rgb(255, 255, 255)','rgb(10, 35, 79)']);
  const size=await post.locator('input[name=pickupTown]').evaluate(e=>getComputedStyle(e).fontSize);
  assert.equal(size,16*scale+'px');
  await post.locator('input[name=pickupTown]').fill('Blackburn');
  const pickupMode=post.locator('select[name=pickupMode]');
  await pickupMode.selectOption('Between');
  assert.equal(await post.locator('input[name=pickupEndDateTime]').count(),1);
  await pickupMode.selectOption('ASAP');
  assert.equal(await post.locator('input[name=pickupEndDateTime]').count(),0);
  assert.equal(await post.locator('input[name=pickupDateTime]').count(),1);
  await post.locator('select[name=deliveryMode]').selectOption('ASAP');
  assert.equal(await post.locator('input[name=deliveryDateTime]').count(),0);
  await post.locator('select[name=deliveryMode]').selectOption('On Time');
  assert.equal(await post.locator('input[name=deliveryDateTime]').count(),1);
  await post.locator('select[name=palletType]').selectOption('Euro');
  await post.locator('select[name=palletStackable]').selectOption('no');
  assert.equal(await post.locator('select[name=palletType]').inputValue(),'Euro');
  assert.equal(await post.locator('select[name=palletStackable]').inputValue(),'no');
  assert.equal(await post.locator('select[name=palletType]').locator('..').locator('.xd-picker-value').innerText(),'Euro');
  await post.getByRole('button',{name:'Add stop',exact:true}).click();
  await post.locator('input[name=stopAddress0]').fill('Fixture stop');
  await post.locator('select[name=stopType0]').selectOption('delivery');
  assert.equal(await post.locator('select[name=stop0Mode] option').allTextContents().then(x=>x.includes('Before')),false);
  await post.locator('select[name=stop0Mode]').selectOption('Between');
  assert.equal(await post.locator('input[name=stop0EndDateTime]').count(),1);
  await post.locator('select[name=stop0Mode]').selectOption('ASAP');
  assert.equal(await post.locator('input[name=stop0DateTime]').count(),0);
  assert.equal(await post.locator('input[name=stopAddress0]').inputValue(),'Fixture stop');
  await post.getByRole('button',{name:'Remove last stop',exact:true}).click();
  assert.equal(await post.locator('input[name=stopAddress0]').count(),0);
  await noOverflow('Post Load');
  await post.locator('select').filter({has:page.locator('option[value=external_subcontractor]')}).selectOption('external_subcontractor');
  await post.locator('input[name=externalContact]').fill('QA contact');
  await noOverflow('External Direct Booking');
  await page.screenshot({path:'D:/XDrive-Design-System-20261204-1000/phase8/post-load-'+width+'-'+scale+'.png',fullPage:true});
  assert.deepEqual(mutations,[]);
  console.log('POST_LOAD_REFLOW_PASS',width,scale,'no writes');
  await ctx.close();
 }
}finally{await browser?.close();server.close();}
