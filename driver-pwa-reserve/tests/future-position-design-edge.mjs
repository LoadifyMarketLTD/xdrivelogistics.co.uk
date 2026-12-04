import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const {chromium}=createRequire('C:/Users/xdriv/.agents/dev-toolkit/package.json')('playwright');
const root=resolve(dirname(fileURLToPath(import.meta.url)),process.env.PWA_SERVE_PUBLIC==='1'?'../../public/driver/reserve-pwa':'../dist');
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
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='https://www.xdrivelogistics.co.uk';
const pickup=new Date(Date.now()+86400000).toISOString();
const loads=[{id:'11111111-1111-4111-8111-111111111111',status:'posted',pickup_area:'Blackburn',pickup_postcode_area:'BB1',delivery_area:'Oldham',delivery_postcode_area:'OL1',pickup_datetime:pickup,delivery_datetime:pickup,requested_vehicle_label:'LWB Van',requested_vehicle_type:'lwb_van',vehicle_type:'lwb_van',cargo_type:'parcels',service_mode:'direct',payment_terms:'30 days',member:{name:'QA Broker',memberId:'QA01'},distance_miles:42,weight_kg:100}];
const resources={resources:{name:'QA Driver',email:'qa@example.test',phone:'',driver:{status:'active',driver_type:'owner_driver',availability_status:'available',future_position:'Leeds'},vehicle:{make:'Mercedes',model:'Sprinter',reg_plate:'QA-123',type:'LWB'},profile:{driver_id:'qa-driver',display_name:'QA Driver'},documents:[{id:'doc1',type:'MOT',is_vehicle_document:true}],alerts:[{id:'alert1',event_type:'load_awarded',created_at:'2026-11-20T10:00:00Z'}],return_journey:{from_postcode:'BB1',to_postcode:'LS1'},partial:[]}};
let browser;
try{
  browser=await chromium.launch({channel:'msedge',headless:true});
  for(const [width,scale] of [[320,1],[320,2],[390,2]]){
    const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const errors=[],writes=[],sensitiveToken='qa-isolated-token';
    await ctx.addInitScript(token=>localStorage.setItem('xdrive-driver-reserve-live-session-v1',JSON.stringify({token,refreshToken:'qa-refresh',expiresAt:Date.now()+3600000})),sensitiveToken);
    await ctx.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin!==origin)return route.abort();
      if(request.method()==='PUT'&&url.pathname.endsWith('/future-position')){
        assert.equal(request.headers().authorization,'Bearer '+sensitiveToken);
        const data=request.postDataJSON();
        assert.equal(data.futurePosition,'Manchester');
        assert.equal(data.notes,'Fixture only');
        assert.ok(Date.parse(data.futureUntil)>Date.parse(data.futureDate));
        writes.push(data);
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({driver:{future_position:data.futurePosition,future_position_date:data.futureDate,future_position_until:data.futureUntil,future_availability_notes:data.notes}})});
      }
if(request.method()!=='GET'&&request.method()!=='HEAD'){writes.push(request.method()+' '+url.pathname);return route.abort();}
      if(url.pathname.startsWith('/api/')){
        let body={};
        if(url.pathname.endsWith('/marketplace/loads'))body={loads};
        else if(url.pathname.endsWith('/profile'))body={driver:{driver_type:resources.resources.driver.driver_type}};
        else if(url.pathname.endsWith('/web/resources')){
          assert.equal(request.headers().authorization,'Bearer '+sensitiveToken,'Requires real token on More resources endpoint');
          body=resources;
        }
        else if(url.pathname.endsWith('/availability-profile')){
          assert.equal(request.headers().authorization,'Bearer '+sensitiveToken);
          body={driver:{availability_status:resources.resources.driver.availability_status}};
        }
        else if(url.pathname.endsWith('/finance/invoices'))body={rows:[{id:'qa-invoice',invoice_number:'QA-123',client_name:'Long Logistics International Company',amount:123456.78,currency:'GBP',status:'sent',payment_status:'paid',due_date:'2026-12-30',job_ref:'QA-JOB'}]};
else if(url.pathname.endsWith('/finance/invoices/qa-invoice'))body={deliveryEvidence:{provider_status:'accepted'},deliveryEvents:[]};
else if(url.pathname.endsWith('/mobile/jobs'))body={jobs:[]};
        else if(url.pathname.endsWith('/mobile/bids'))body={bids:[]};
        else if(url.pathname.endsWith('/booking-offers'))body={offers:[]};
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
      }
      if(request.method()!=='GET'||!url.pathname.startsWith(base))return route.abort();
      const file=resolve(root,decodeURIComponent(url.pathname.slice(base.length)||'index.html'));
      if(!file.startsWith(root+sep))return route.abort();
      try{return route.fulfill({status:200,contentType:mime[extname(file)]||'application/octet-stream',body:await readFile(file)})}catch{return route.fulfill({status:404,body:''})}
    });
    const page=await ctx.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+base+'index.html');
    await page.getByRole('button',{name:'More',exact:true}).waitFor({timeout:20000});
    await page.getByRole('button',{name:'More',exact:true}).click();
    await page.getByRole('button',{name:/My Profile Personal details/}).waitFor();
    assert.equal(await page.locator('.xd-native-more-item').count(),10,'Owner Driver gets 9 operational cards and My Invoices');
    assert.equal(await page.getByRole('button',{name:/Settings & Security Change your account password/}).count(),0);
    assert.equal(await page.getByRole('button',{name:/My Vehicle Assigned vehicle/}).count(),1);
    assert.equal(await page.getByRole('button',{name:/My Documents Driver and vehicle/}).count(),1);
    assert.equal(await page.getByRole('button',{name:/Event Log Operational/}).count(),1);
    assert.equal(await page.getByRole('button',{name:/Return Journeys Publish/}).count(),1);
    assert.equal(await page.getByRole('button',{name:/Availability Manage/}).count(),1);
    assert.equal(await page.getByRole('button',{name:/Who's Nearby/}).count(),1);
    assert.equal(await page.getByRole('button',{name:/Directory Find/}).count(),1);
    assert.equal(await page.getByRole('button',{name:/Future Position Set/}).count(),1);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No horizontal overflow in More');
    await page.getByRole('button',{name:/Future Position Set/}).click();
    await page.addStyleTag({content:'html{font-size:'+16*scale+'px!important}'});
    const area=page.getByLabel('Future available area');
    const start=page.getByLabel('Available from',{exact:true});
    const end=page.getByLabel('Available until (optional)');
    const notes=page.getByLabel('Availability notes (optional)');
    await area.fill('Manchester');
    await start.fill('2027-01-05T09:00');
    await end.fill('2027-01-05T08:00');
    await notes.fill('Fixture only');
    await page.getByRole('button',{name:'Review future position'}).click();
    await page.getByRole('alert').waitFor();
    assert.deepEqual(writes,[]);
    await end.fill('2027-01-05T11:00');
    await page.getByRole('button',{name:'Review future position'}).click();
    await page.getByText('Available until: 2027-01-05 11:00').waitFor();
    await page.getByText('Notes: Fixture only').waitFor();
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    assert.deepEqual(writes,[]);
    await page.getByRole('button',{name:'Review future position'}).click();
    await area.fill('Liverpool');
    assert.equal(await page.getByRole('button',{name:'Confirm and save'}).count(),0);
    await area.fill('Manchester');
    await page.getByRole('button',{name:'Review future position'}).click();
    const confirm=page.getByRole('button',{name:'Confirm and save'});
    assert.equal(await confirm.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(31, 122, 61)');
    assert.equal(await area.evaluate(e=>getComputedStyle(e).fontSize),16*scale+'px');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:'D:/XDrive-Design-System-20261204-1000/phase11/future-position-'+width+'-'+scale+'.png',fullPage:true});
    await confirm.click();
    await page.getByText('Future position saved and confirmed by XDrive.').waitFor();
    assert.equal(writes.length,1);
    assert.deepEqual(errors,[]);
    console.log('FUTURE_POSITION_PASS',width,scale,'one mocked write, zero real writes');
    await ctx.close();
  }
}finally{await browser?.close();await new Promise(done=>server.close(done));}
