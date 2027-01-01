import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

test.use({actionTimeout:30000,navigationTimeout:120000,trace:'off',video:'off',screenshot:'off'});
const roles = [
  ['customer','E2E_CUSTOMER','/customer/diary','customer'],
  ['broker','E2E_BROKER','/broker/diary','broker'],
  ['carrier','E2E_CARRIER_ADMIN','/admin/diary','company_admin'],
  ['fleet-manager','E2E_FLEET_MANAGER','/admin/diary','fleet_manager'],
  ['dispatcher','E2E_DISPATCHER','/admin/diary','dispatcher'],
  ['owner-driver','E2E_OWNER_DRIVER','/driver/history','owner_driver'],
  ['company-driver','E2E_COMPANY_DRIVER','/driver/history','driver'],
] as const;
const shell='[data-hercules-original-sidebar-shell="true"]';
const scope='[data-hercules-workspace-content="true"]';
const cardsSelector='article[data-hercules-diary-booking]';

function approvedOrigin(baseURL:string|undefined){
  if(process.env.XDRIVE_E2E_APPROVED_SYNTHETIC_ROLE_ACCOUNTS!=='1'||!baseURL)throw new Error('Explicit approval of isolated synthetic role accounts and loopback test baseURL is required');
  const base=new URL(baseURL);
  if(!['127.0.0.1','localhost','[::1]'].includes(base.hostname)||!['http:','https:'].includes(base.protocol)||base.username||base.password)throw new Error('Only an approved loopback test origin is permitted');
  return base.origin;
}
async function capture(page:Page,file:string){
  await page.screenshot({path:file,fullPage:true,mask:[page.locator('[data-hercules-workspace-identity]'),page.getByLabel('Account menu'),page.locator('input[type=password],input[type=email]')]});
}

for(const [role,prefix,route,expectedRole] of roles)test(role+' authenticated Original Diary readability',async({page,baseURL})=>{
  test.setTimeout(240000);
  const origin=approvedOrigin(baseURL);
  const email=process.env[prefix+'_EMAIL'],password=process.env[prefix+'_PASSWORD'];
  if(!email||!password)throw new Error(role+': approved synthetic credentials required');
  const output=process.env.DIARY_E2E_OUTPUT;
  if(output)fs.mkdirSync(output,{recursive:true});
  const result:Record<string,unknown>={role,route,status:'running',screens:[]};
  const apiErrors:Array<{area:string;status:number}>=[];
  page.on('response',response=>{
    const pathname=new URL(response.url()).pathname;
    const area=['/api/','/rest/','/auth/'].find(prefix=>pathname.startsWith(prefix));
    if(area&&response.status()>=400)apiErrors.push({area,status:response.status()});
  });
  let stage='login';
  try{
    await page.setViewportSize({width:1680,height:1000});
    await page.goto(new URL('/login',origin).href,{waitUntil:'domcontentloaded'});
    await page.locator('#email').waitFor({timeout:30000});
    expect(new URL(page.url()).origin).toBe(origin);
    await page.waitForFunction(()=>{const form=document.querySelector('form');return form&&Object.keys(form).some(key=>key.startsWith('__reactProps$'));},undefined,{timeout:30000});
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await page.locator('button[type=submit]').first().click();
    await page.waitForFunction(()=>!location.pathname.startsWith('/login'),undefined,{timeout:90000});
    expect(new URL(page.url()).origin).toBe(origin);
    stage='diary-route';
    await page.goto(new URL(route,origin).href,{waitUntil:'domcontentloaded'});
    await expect(page.locator(shell)).toHaveCount(1,{timeout:45000});
    await expect(page.locator(shell)).toHaveAttribute('data-workspace-role',expectedRole);
    expect(new URL(page.url()).pathname).toBe(route);
    await expect(page.locator('#password')).toHaveCount(0);
    const board=page.locator(scope);
    await expect(board).toBeVisible();
    const listButton=board.getByRole('button',{name:/^List(?: view)?$/i});
    if(await listButton.count())await listButton.first().click();
    const cards=board.locator(cardsSelector);
    const emptyText=role==='broker'?'No diary records':'No bookings in this view';
    await expect(cards.first().or(board.getByText(emptyText,{exact:true}))).toBeVisible({timeout:45000});
    await expect(board.getByText('Diary unavailable',{exact:true})).toHaveCount(0);
    const cardCount=await cards.count();
    result.cardCount=cardCount;
    result.coverage=cardCount?'synthetic-authenticated-booking-card':'authenticated-empty-state-only';
    const expandAll=board.getByRole('button',{name:'Expand All Entries',exact:true});
    const collapseAll=board.getByRole('button',{name:'Collapse All Entries',exact:true});
    if(!cardCount){
      await expect(board.getByText(emptyText,{exact:true})).toBeVisible();
      await expect(expandAll).toBeDisabled();
    }

    stage='measure';
    for(const width of [1680,1024,390]){
      await page.setViewportSize({width,height:1000});
      await page.evaluate(()=>document.fonts.ready);
      const measurement=await page.evaluate(()=>{
        const scope=document.querySelector('[data-hercules-workspace-content="true"]');
        const card=scope?.querySelector('article[data-hercules-diary-booking]');
        const rect=(el:Element|null|undefined)=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,width:r.width,height:r.height};};
        const visible=(el:Element)=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
        const fonts=(root:Element|null|undefined,selector:string)=>Array.from(root?.querySelectorAll(selector)??[]).filter(visible).map(el=>parseFloat(getComputedStyle(el).fontSize));
        return {
          width:innerWidth,card:rect(card),columns:Array.from(card?.querySelectorAll('.grid > div')??[]).map(rect),
          overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),
          fonts:{address:fonts(card,'.grid p.font-medium'),dates:fonts(card,'.grid p.text-sm'),metadata:fonts(card,'.flex-wrap.text-sm > span'),actions:fonts(card,'.border-t button'),filters:fonts(scope,'input:not([type=radio]):not([type=checkbox]),select'),heading:fonts(scope,'h1')}
        };
      });
      (result.screens as unknown[]).push(measurement);
      expect(measurement.overflow).toBeLessThanOrEqual(1);
      if(measurement.card){
        expect(measurement.card.x).toBeGreaterThanOrEqual(-1);
        expect(measurement.card.x+measurement.card.width).toBeLessThanOrEqual(width+1);
        expect(measurement.fonts.address.length).toBeGreaterThanOrEqual(2);
        expect(measurement.fonts.dates.length).toBeGreaterThanOrEqual(2);
        expect(measurement.fonts.actions.length).toBeGreaterThan(0);
      }
      for(const [kind,sizes] of Object.entries(measurement.fonts))for(const size of sizes)expect(size,kind+' original reading size').toBeGreaterThanOrEqual(kind==='heading'?20:kind==='actions'||kind==='filters'?12:14);
      if(output)await capture(page,path.join(output,role+'-'+width+'.png'));
    }

    stage='expand';
    await page.setViewportSize({width:1680,height:1000});
    if(cardCount){
      const card=cards.first();
      await card.getByRole('button',{name:'Expand booking',exact:true}).click();
      await expect(card.getByRole('button',{name:'Collapse booking',exact:true})).toHaveAttribute('aria-expanded','true');
      await expect(card.getByText(/Loading (?:job sheet|Order confirmation)/i)).toHaveCount(0,{timeout:30000});
      const expandedFonts=await card.locator('dl dt,dl dd').evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length>0).map(n=>parseFloat(getComputedStyle(n).fontSize)));
      result.expandedFonts=expandedFonts;
      for(const size of expandedFonts)expect(size).toBeGreaterThanOrEqual(14);
      if(output)await capture(page,path.join(output,role+'-expanded.png'));
      await card.getByRole('button',{name:'Collapse booking',exact:true}).click();
      await expect(card.getByRole('button',{name:'Expand booking',exact:true})).toHaveAttribute('aria-expanded','false');
      await expandAll.click();
      await expect(cards.getByRole('button',{name:'Collapse booking',exact:true})).toHaveCount(cardCount);
      for(const button of await cards.getByRole('button',{name:'Collapse booking',exact:true}).all())await expect(button).toHaveAttribute('aria-expanded','true');
      await collapseAll.click();
      await expect(cards.getByRole('button',{name:'Expand booking',exact:true})).toHaveCount(cardCount);
      for(const button of await cards.getByRole('button',{name:'Expand booking',exact:true}).all())await expect(button).toHaveAttribute('aria-expanded','false');
      result.individualAndGlobalExpansion=true;
    }
    result.status='passed';
  }catch{
    result.status='failed';result.stage=stage;
    throw new Error(role+': isolated Diary verification failed at '+stage+'; inspect sanitized measurements');
  }finally{
    await page.evaluate(()=>document.querySelectorAll<HTMLInputElement>('#email,#password').forEach(input=>{input.value='';})).catch(()=>null);
    result.apiErrors=apiErrors;
    if(output)fs.writeFileSync(path.join(output,role+'.json'),JSON.stringify(result,null,2));
  }
});
